const test = require("node:test");
const assert = require("node:assert/strict");
const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");
const { Client } = require("pg");
const { randomBytes } = require("node:crypto");
const jwt = require("jsonwebtoken");

test("PostgreSQL tenant routing, notices, and online settlement", async (t) => {
  assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES, "YES");
  assert.ok(process.env.DATABASE_URL);
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = randomBytes(32).toString("hex");

  const prisma = require("../../services/db/prisma");
  const app = require("../../server");
  const gateway = require("../../utils/razorpay");
  const { settleOrder } = require("../../modules/finance/services/onlineSettlement");
  const id = () => randomBytes(12).toString("hex");
  const server = app.listen(0, "127.0.0.1");
  t.after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  });
  await new Promise((resolve, reject) => {
    server.once("listening", resolve);
    server.once("error", reject);
  });

  async function college() {
    const tenantId = id();
    const slug = `integration-${tenantId}`;
    await prisma.tenant.create({ data: { id: tenantId, name: slug, slug, customDomain: `${slug}.example.test`, status: "active" } });
    const admin = await prisma.user.create({ data: { id: id(), tenantId, role: "admin", name: "Admin", email: "admin@example.test", password: "fixture" } });
    const learner = await prisma.user.create({ data: { id: id(), tenantId, role: "student", name: "Student", email: "student@example.test", password: "fixture" } });
    const department = await prisma.department.create({ data: { id: id(), tenantId, name: "Computer Science", code: "CSE" } });
    const branch = await prisma.branch.create({ data: { id: id(), tenantId, departmentId: department.id, name: "Computer Science", code: "CSE" } });
    const student = await prisma.student.create({ data: { id: id(), tenantId, userId: learner.id, branchId: branch.id, rollNumber: "CSE001", year: 1, semester: 1 } });
    return { tenantId, slug, admin, learner, student, branch };
  }

  const a = await college();
  const b = await college();
  const base = `http://127.0.0.1:${server.address().port}/api/notices`;
  function api(path, { slug, host, user, method = "GET", body } = {}) {
    const headers = {};
    if (slug) headers["X-Tenant"] = slug;
    if (host) headers["X-Tenant-Host"] = host;
    if (user) headers.Authorization = `Bearer ${jwt.sign({ id: user.id, tid: user.tenantId, scope:"college", ver:user.tokenVersion ?? 0 }, process.env.JWT_SECRET)}`;
    if (body) headers["Content-Type"] = "application/json";
    return fetch(base + path, { headers, method, body: JSON.stringify(body) });
  }

  const posted = await api("", { slug: a.slug, user: a.admin, method: "POST", body: { title: "College A", description: "Announcement" } });
  assert.equal(posted.status, 201);
  const notice = (await posted.json()).data;
  assert.equal(notice.createdBy._id, a.admin.id);
  assert.equal(notice.createdBy.password, undefined);
  const feed = await api("/public", { host: `${a.slug}.example.test` });
  assert.deepEqual((await feed.json()).data.map((row) => row._id), [notice._id]);
  assert.deepEqual((await (await api("/public", { slug: b.slug })).json()).data, []);
  assert.equal((await api(`/${notice._id}`, { slug: b.slug, user: b.admin })).status, 404);
  assert.equal((await api("", { slug: b.slug, user: a.admin })).status, 403);

  const invalid = await api("", { slug: a.slug, user: a.admin, method: "POST",
    body: { title: "Invalid", description: "Foreign branch", targetScope: "branch", branch: b.branch.id } });
  assert.equal(invalid.status, 400);
  const targeted = await api("", { slug: a.slug, user: a.admin, method: "POST",
    body: { title: "Other year", description: "Targeted announcement", targetScope: "year", branch: a.branch.id, year: 2 } });
  assert.equal(targeted.status, 201);
  const targetId = (await targeted.json()).data._id;
  const list = await api("", { slug: a.slug, user: a.learner });
  assert.deepEqual((await list.json()).data.map((row) => row._id), [notice._id]);
  assert.equal((await api(`/${targetId}`, { slug: a.slug, user: a.learner })).status, 404);

  const ownNotice = `/${notice._id}`;
  const edit = await api(ownNotice, { slug: a.slug, user: a.admin, method: "PUT", body: { title: "Updated", tenantId: b.tenantId } });
  assert.equal(edit.status, 200);
  assert.equal((await edit.json()).data.tenantId, a.tenantId);
  assert.equal((await api(ownNotice, { slug: a.slug, user: a.admin, method: "DELETE" })).status, 200);
  await prisma.tenant.update({ where: { id: b.tenantId }, data: { status: "suspended" } });
  assert.equal((await api("/public", { slug: b.slug })).status, 403);

  const archive = new Client({ connectionString: process.env.DATABASE_URL });
  await archive.connect();
  try {
    const sql = (name) => readFile(resolve(__dirname, "../../../database/postgres", name), "utf8");
    await archive.query(await sql("002_historical_import_archive.sql"));
    const archivedId = id();
    await archive.query(
      "INSERT INTO historical_import_records (source_model, source_id, tenant_id, payload) VALUES ('Notice', $1, $2, $3)",
      [archivedId, a.tenantId, { title: "Imported", description: "Legacy announcement", createdBy: a.admin.id }]
    );
    const backfill = await sql("003_backfill_notices.sql");
    await archive.query(backfill);
    await archive.query(backfill);
    const imported = await prisma.notice.findMany({ where: { tenantId: a.tenantId, id: archivedId } });
    assert.equal(imported.length, 1);
    assert.equal(imported[0].title, "Imported");
  } finally {
    await archive.end();
  }

  const { tenantId, student } = a;
  const account = await prisma.studentFeeAccount.create({
    data: { id: id(), tenantId, studentId: student.id, academicYear: "2026-27", totalAmount: 100 },
  });
  const head = await prisma.feeAccountHead.create({
    data: { id: id(), tenantId, accountId: account.id, category: "tuition", label: "Tuition", amount: 100 },
  });
  const order = await prisma.onlineOrder.create({
    data: { id: id(), tenantId, studentId: student.id, accountId: account.id, headId: head.id,
      headLabel: head.label, amount: 60, paidById: a.learner.id, razorpayOrderId: `order_${id()}` },
  });
  const paymentId = `pay_${id()}`;
  t.mock.method(gateway, "callWith", async (_credentials, method) => {
    assert.equal(method, "GET");
    return { id: paymentId, order_id: order.razorpayOrderId, amount: 6000, status: "captured", method: "upi" };
  });
  const results = await Promise.all(Array.from({ length: 3 }, () => settleOrder(tenantId, {}, order, paymentId)));
  assert.equal(results.filter((row) => row.status === "paid").length, 1, JSON.stringify(results));
  const payments = await prisma.payment.findMany({ where: { tenantId, accountId: account.id } });
  assert.equal(payments.length, 1);
  assert.equal(Number(payments[0].amount), 60);
  assert.equal(Number((await prisma.studentFeeAccount.findUnique({ where: { id: account.id } })).paidAmount), 60);
  const updated = await prisma.onlineOrder.findUnique({ where: { id: order.id } });
  assert.equal(updated.status, "paid");
  assert.equal(updated.paymentRefId, payments[0].id);
  const path = `http://127.0.0.1:${server.address().port}/api/fees/payments/${payments[0].id}/receipt`;
  const receipt = (user, slug) => fetch(path, { headers: {
    "X-Tenant": slug, Authorization: `Bearer ${jwt.sign({ id: user.id, tid: user.tenantId, scope:"college", ver:user.tokenVersion ?? 0 }, process.env.JWT_SECRET)}`,
  } });
  const pdf = await receipt(a.learner, a.slug);
  assert.equal(pdf.status, 200);
  assert.equal(pdf.headers.get("content-type"), "application/pdf");
  assert.match(Buffer.from(await pdf.arrayBuffer()).subarray(0, 10).toString(), /^%PDF-/);
  await prisma.tenant.update({ where: { id: b.tenantId }, data: { status: "active" } });
  assert.equal((await receipt(b.admin, b.slug)).status, 404);
});
