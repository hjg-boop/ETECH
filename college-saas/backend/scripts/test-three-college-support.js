const assert = require("node:assert/strict");
const { randomBytes } = require("node:crypto");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

if (process.env.CONFIRM_DISPOSABLE_POSTGRES !== "YES" || !process.env.DATABASE_URL) {
  throw new Error("Run only against a disposable PostgreSQL database with CONFIRM_DISPOSABLE_POSTGRES=YES");
}
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = randomBytes(32).toString("hex");
process.env.PLATFORM_JWT_SECRET = randomBytes(32).toString("hex");
const prisma = require("../services/db/prisma");
const app = require("../server");
const id = () => randomBytes(12).toString("hex");

async function main() {
  const suffix = id();
  const password = "support-pilot-password";
  const hash = await bcrypt.hash(password, 10);
  const colleges = [];
  for (let i = 1; i <= 3; i += 1) {
    const tenantId = id();
    const slug = `support-pilot-${i}-${suffix}`;
    const tenant = await prisma.tenant.create({ data: { id: tenantId, name: `Support Pilot College ${i}`, slug, status: "active" } });
    const admin = await prisma.user.create({ data: { id: id(), tenantId, role: "admin", name: `College ${i} Admin`, email: `admin${i}-${suffix}@example.test`, password: hash } });
    const student = await prisma.user.create({ data: { id: id(), tenantId, role: "student", name: `Student ${i}`, email: `student${i}-${suffix}@example.test`, password: hash } });
    const department = await prisma.department.create({ data: { id: id(), tenantId, name: "Computer Science", code: "CSE" } });
    const branch = await prisma.branch.create({ data: { id: id(), tenantId, departmentId: department.id, name: "Computer Science", code: "CSE" } });
    const studentRecord = await prisma.student.create({ data: { id: id(), tenantId, userId: student.id, branchId: branch.id, rollNumber: `CSE00${i}`, year: 1, semester: 1 } });
    colleges.push({ tenant, admin, student, studentRecord, token: jwt.sign({ id: admin.id, tid: tenantId, scope:"college",ver:admin.tokenVersion }, process.env.JWT_SECRET), studentToken: jwt.sign({ id: student.id, tid: tenantId, scope:"college",ver:student.tokenVersion }, process.env.JWT_SECRET) });
  }
  const operator = await prisma.platformAdmin.create({ data: { id: id(), name: "Support Operator", email: `operator-${suffix}@example.test`, password: hash } });
  const server = app.listen(0, "127.0.0.1");
  await new Promise((resolve, reject) => { server.once("listening", resolve); server.once("error", reject); });
  const base = `http://127.0.0.1:${server.address().port}/api`;
  async function request(path, { college, token, method = "GET", body } = {}) {
    const res = await fetch(base + path, { method, headers: {
      ...(college ? { "X-Tenant": college.tenant.slug } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body ? { "Content-Type": "application/json" } : {}),
    }, ...(body ? { body: JSON.stringify(body) } : {}) });
    return { status: res.status, data: await res.json() };
  }
  try {
    const tickets = [];
    for (let i = 0; i < colleges.length; i += 1) {
      const college = colleges[i];
      const created = await request("/college-support", { college, token: college.token, method: "POST", body: {
        subject: `Pilot request ${i + 1}`, category: "technical", body: `College ${i + 1} private support request body`,
      } });
      assert.equal(created.status, 201, JSON.stringify(created.data));
      tickets.push(created.data.data);
      const own = await request("/college-support", { college, token: college.token });
      assert.equal(own.data.data.length, 1, `college ${i + 1} must see only its own ticket`);
      assert.equal(own.data.data[0].tenantId, college.tenant.id);
    }
    const foreignView = await request(`/college-support/${tickets[1].id}`, { college: colleges[0], token: colleges[0].token });
    assert.equal(foreignView.status, 404, "one college cannot view another college's support conversation");
    const foreignReply = await request(`/college-support/${tickets[1].id}/messages`, { college: colleges[0], token: colleges[0].token, method: "POST", body: { body: "foreign reply" } });
    assert.equal(foreignReply.status, 404, "one college cannot reply to another college's ticket");
    const studentAccess = await request("/college-support", { college: colleges[0], token: colleges[0].studentToken });
    assert.equal(studentAccess.status, 403, "support center is restricted to college admins");

    const login = await request("/platform/login", { method: "POST", body: { email: operator.email, password } });
    assert.equal(login.status, 200);
    const challenge = login.data.data.challenge;
    const setup = await request("/platform/mfa/setup", { method: "POST", body: { challenge } });
    assert.equal(setup.status, 200);
    const totp = require("../utils/totp");
    const code = totp.code(setup.data.data.secret, Math.floor(Date.now() / 30000));
    const verified = await request("/platform/mfa/verify", { method: "POST", body: { challenge, code } });
    assert.equal(verified.status, 200);
    const platformToken = verified.data.data.token;
    const demo = await request("/demo-requests", { method: "POST", body: { collegeName: "New Polytechnic", contactName: "Asha Rao", email: `enquiry-${suffix}@example.test`, phone: "+919000000001", interest: "demo", message: "Please show attendance and exam workflows." } });
    assert.equal(demo.status, 201, "a public demo request can be sent without selecting a tenant");
    const leadId = demo.data.data.id;
    const leadQueue = await request("/platform/leads?stage=new", { token: platformToken });
    assert.equal(leadQueue.data.data.items.some((lead) => lead.id === leadId), true);
    const leadUpdate = await request(`/platform/leads/${leadId}`, { token: platformToken, method: "PATCH", body: { stage: "demo_scheduled", internalNotes: "Call confirmed", nextFollowUpAt: new Date(Date.now() + 86400000).toISOString() } });
    assert.equal(leadUpdate.status, 200);
    assert.equal(leadUpdate.data.data.stage, "demo_scheduled");
    assert.equal((await request("/platform/leads?stage=demo_scheduled", { token: platformToken })).data.data.items.some((lead) => lead.id === leadId), true);
    assert.equal((await request(`/platform/leads/${leadId}`, { token: platformToken, method: "PATCH", body: { stage: "invalid" } })).status, 400);
    const queue = await request("/platform/support?status=open&limit=100", { token: platformToken });
    assert.equal(queue.status, 200);
    assert.ok(tickets.every(t => queue.data.data.items.some(row => row.id === t.id)), "platform support queue contains the pilot tickets");
    const response = await request(`/platform/support/${tickets[0].id}/messages`, { token: platformToken, method: "POST", body: { body: "We reviewed the request and have a safe fix for your college." } });
    assert.equal(response.status, 201);
    const visibleReply = await request(`/college-support/${tickets[0].id}`, { college: colleges[0], token: colleges[0].token });
    assert.equal(visibleReply.data.data.messages.at(-1).authorType, "platform");
    assert.equal((await prisma.notification.count({ where: { tenantId: colleges[0].tenant.id, userId: colleges[0].admin.id, type: "support" } })), 1);
    assert.equal((await prisma.notification.count({ where: { tenantId: colleges[1].tenant.id, type: "support" } })), 0, "support reply notification stays within its tenant");

    const resolve = await request(`/college-support/${tickets[0].id}`, { college: colleges[0], token: colleges[0].token, method: "PATCH", body: { action: "resolve" } });
    assert.equal(resolve.status, 200);
    const closedReply = await request(`/college-support/${tickets[0].id}/messages`, { college: colleges[0], token: colleges[0].token, method: "POST", body: { body: "This is too short" } });
    assert.equal(closedReply.status, 409, "resolved tickets require reopening before reply");
    const reopen = await request(`/platform/support/${tickets[0].id}`, { token: platformToken, method: "PATCH", body: { action: "reopen" } });
    assert.equal(reopen.status, 200);
    assert.equal(await prisma.platformAudit.count({ where: { tenantId: colleges[0].tenant.id, action: { startsWith: "support:" } } }), 2);

    const policy = await request("/library/fine-policy", { college: colleges[0], token: colleges[0].token, method: "PUT", body: { enabled: true, perDayPaise: 500, graceDays: 1, maxFinePaise: 1000 } });
    assert.equal(policy.status, 200);
    assert.equal((await request("/library/fine-policy", { college: colleges[1], token: colleges[1].token })).data.data.enabled, false, "library fines are configured per tenant");
    const book = await request("/library/books", { college: colleges[0], token: colleges[0].token, method: "POST", body: { title: "Pilot Library Book", totalCopies: 1 } });
    assert.equal(book.status, 201);
    const dueDate = new Date(Date.now() - 10 * 86400000).toISOString().slice(0, 10);
    const issue = await request("/library/issues", { college: colleges[0], token: colleges[0].token, method: "POST", body: { bookId: book.data.data._id, studentId: colleges[0].studentRecord.id, dueDate } });
    assert.equal(issue.status, 201);
    const returned = await request(`/library/issues/${issue.data.data._id}/return`, { college: colleges[0], token: colleges[0].token, method: "PUT", body: {} });
    assert.equal(returned.status, 200);
    assert.equal(returned.data.data.finePaise, 1000, "late return automatically computes and caps fine in paise");
    assert.match(returned.data.data.fineReason, /Automatic overdue fine/);
    const foreignLoans = await request("/library/issues", { college: colleges[1], token: colleges[1].token });
    assert.equal(foreignLoans.data.data.length, 0, "library loans remain isolated between colleges");
    console.log("Three-college pilot passed: support ticket isolation, admin authorization, replies, scoped notifications, resolve/reopen, audit, public demo request intake, sales-stage/follow-up management, tenant-specific library-fine policies, automatic capped fine calculation, and loan isolation.");
  } finally {
    await new Promise((resolve) => server.close(resolve));
    await prisma.$disconnect();
  }
}

main().catch(async (error) => { console.error(error); await prisma.$disconnect(); process.exitCode = 1; });
