const test = require("node:test");
const assert = require("node:assert/strict");
const { randomBytes, createHmac } = require("node:crypto");
const bcrypt = require("bcryptjs");
const XLSX = require("xlsx");
const { Client } = require("pg");
const { readFile } = require("node:fs/promises");
const { resolve } = require("node:path");

test("PostgreSQL signup, auth, billing, admissions, hostel, library, transport and mid-results", async (t) => {
  assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES, "YES");
  assert.ok(process.env.DATABASE_URL);
  Object.assign(process.env, {
    NODE_ENV: "test", PLATFORM_JWT_SECRET: randomBytes(32).toString("hex"), JWT_SECRET: randomBytes(32).toString("hex"), RAZORPAY_WEBHOOK_SECRET: randomBytes(32).toString("hex"), EMAIL_PROVIDER: "console",
  });
  const prisma = require("../../services/db/prisma");
  let resetUrl;
  const messaging = require("../../services/messaging");
  const deliver = messaging.sendEmail;
  t.mock.method(messaging,"sendEmail",async message => {
    if (message.event === "password-reset") resetUrl = message.text.match(/https?:\/\/[^\s]+/)[0];
    return deliver(message);
  });
  const app = require("../../server");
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
  const root = `http://127.0.0.1:${server.address().port}/api`;
  const password = "long-fixture-password";
  const email = "admin@example.test";
  const loginBody = { identifier: email, password };

  async function request(path, { tenant, token, method = "GET", body, headers } = {}) {
    const multipart = body instanceof FormData;
    const response = await fetch(root + path, {
      method,
      body: multipart ? body : body === undefined ? undefined : JSON.stringify(body),
      headers: {
        ...(body !== undefined && !multipart ? { "Content-Type": "application/json" } : {}),
        ...(tenant ? { "X-Tenant": tenant } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers,
      },
    });
    const contentType = response.headers.get("content-type") || "";
    return { status: response.status, data: contentType.includes("application/json") ? await response.json() : Buffer.from(await response.arrayBuffer()) };
  }

  async function ok(path, options, status = 200) {
    const result = await request(path, options);
    assert.equal(result.status, status, `${path}: ${JSON.stringify(result.data)}`);
    // Complete first-login password changes for synthetic staff fixtures.
    if (path === "/auth/login" && result.data.data?.user?.mustChangePassword) {
      const session = result.data.data;
      const changed = await request("/auth/change-password", { tenant: options.tenant, token: session.token, method: "PUT",
        body: { currentPassword: options.body.password, newPassword: options.body.password } });
      assert.equal(changed.status, 200);
      const renewed = await request(path, options);
      assert.equal(renewed.status, 200);
      return renewed.data.data;
    }
    return result.data.data;
  }

  assert.equal((await request("/ready")).status, 200);

  const signup = (slug) => ({ collegeName: "Test Engineering College", slug, adminName: "Test Admin", email, password, acceptTerms: true });
  const tenant = `campus-${id().slice(0, 12)}`;
  const other = `campus-${id().slice(0, 12)}`;
  const signups = await Promise.all([tenant, tenant].map(() => request("/tenants/signup", { method: "POST", body: signup(tenant) })));
  assert.deepEqual(signups.map((r) => r.status).sort(), [201, 409]);
  const linkToken = (url) => new URL(url).pathname.split("/").at(-1);
  const verify = linkToken(signups.find((r) => r.status === 201).data.data.devVerifyUrl);
  await ok("/tenants/signup", { method: "POST", body: signup(other) }, 201);
  const a = await prisma.tenant.findUnique({ where: { slug: tenant } });
  const b = await prisma.tenant.findUnique({ where: { slug: other } });
  t.after(async () => {
    const { rm } = require("node:fs/promises");
    const { UPLOAD_DIR } = require("../../services/fileStorage");
    await rm(resolve(UPLOAD_DIR, a.id), { force: true, recursive: true });
  });
  assert.equal(await prisma.user.count({ where: { tenantId: a.id, role: "admin" } }), 1);
  assert.equal((await ok("/tenants/current", { tenant })).name, signup(tenant).collegeName);
  const login = await ok("/auth/login", { tenant, method: "POST", body: loginBody });
  const auth = { tenant, token: login.token };
  assert.equal((await ok("/auth/me", auth)).user.emailVerified, false);
  assert.equal((await request("/auth/verify-email", { tenant: other, method: "POST", body: { token: verify } })).status, 400);
  await ok("/auth/verify-email", { tenant, method: "POST", body: { token: verify } });
  assert.equal((await ok("/auth/me", auth)).user.emailVerified, true);
  await ok("/auth/forgot-password", { tenant, method: "POST", body: { email } });
  const reset = linkToken(resetUrl);
  const resetBody = { method: "POST", body: { password: "new-fixture-password" } };
  assert.equal((await request(`/auth/reset-password/${reset}`, { tenant: other, ...resetBody })).status, 400);
  const resets = await Promise.all(Array.from({ length: 2 }, () => request(`/auth/reset-password/${reset}`, { tenant, ...resetBody })));
  assert.deepEqual(resets.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await request("/auth/me", auth)).status, 401, "reset revokes old sessions");
  const resetAuth = { tenant, token: (await ok("/auth/login", { tenant, method: "POST", body: { identifier: email, password: "new-fixture-password" } })).token };
  await ok("/auth/change-password", { ...resetAuth, method: "PUT", body: { currentPassword: "new-fixture-password", newPassword: password } });
  auth.token = (await ok("/auth/login", { tenant, method: "POST", body: loginBody })).token;
  assert.equal((await ok("/settings", auth)).collegeName, signup(tenant).collegeName);
  await ok("/settings", { ...auth, method: "PUT", body: { address: "Main Campus" } });
  assert.equal((await ok("/tenants/current", { tenant })).address, "Main Campus");
  assert.equal((await ok("/tenants/current", { tenant: other })).address, "");
  assert.equal((await ok("/tenants/usage", auth)).usage.students, 0);
  const enquiryBody = { name: "Prospective Student", phone: "9000000000", message: "CSE admission" };
  const enquiry = () => ok("/enquiries", { tenant, method: "POST", body: enquiryBody }, 201);
  await Promise.all([enquiry(), enquiry()]);
  assert.equal((await ok("/enquiries?q=Prospective", auth)).total, 1);
  const [application] = (await ok("/enquiries", auth)).items;
  const otherAuth = { tenant: other, token: (await ok("/auth/login", { tenant: other, method: "POST", body: loginBody })).token };
  assert.equal((await ok("/enquiries", otherAuth)).total, 0);
  assert.equal((await request(`/enquiries/${application._id}`, { ...otherAuth, method: "PATCH", body: { status: "admitted" } })).status, 404);
  await ok(`/enquiries/${application._id}`, { ...auth, method: "PATCH", body: { status: "contacted", notes: "=Test" } });
  const csv = await request("/enquiries/export", auth);
  assert.match(csv.data.toString("utf8"), /'=Test/);
  assert.equal((await ok("/enquiries?status=contacted", auth)).total, 1);


  const operator = await prisma.platformAdmin.create({ data: {
    id: id(), name: "Operator", email: `ops-${id()}@example.test`, password: await bcrypt.hash(password, 10),
  } });
  const platform = await ok("/platform/login", { method: "POST", body: { email: operator.email, password } });
  const setup = await ok("/platform/mfa/setup", { method: "POST", body: { challenge: platform.challenge } });
  const code = require("../../utils/totp").code(setup.secret, Math.floor(Date.now() / 30000));
  platform.token = (await ok("/platform/mfa/verify", { method: "POST", body: { challenge: platform.challenge, code } })).token;
  assert.ok((await ok("/platform/stats", { token: platform.token })).total >= 2);
  await ok(`/platform/tenants/${a.id}/payments`, { token: platform.token, method: "POST", body: { plan: "growth", months: 1, amount: 7999 } });
  assert.equal((await ok("/platform/tenants", { token: platform.token })).tenants.some((row) => row._id === a.id), true);
  assert.match((await ok(`/platform/tenants/${a.id}/impersonate`, { token: platform.token, method: "POST" })).url, /#token=/);

  const subscription = `sub_${id()}`;
  await prisma.tenant.update({ where: { id: a.id }, data: { razorpaySubscriptionId: subscription } });
  const eventId = `event_${id()}`;
  const body = { event: "subscription.charged", payload: { subscription: { entity: {
    id: subscription, current_end: Math.floor(Date.now() / 1000) + 86400, notes: { tenantId: a.id, plan: "growth" },
  } } } };
  const signature = createHmac("sha256", process.env.RAZORPAY_WEBHOOK_SECRET).update(JSON.stringify(body)).digest("hex");
  const hook = { method: "POST", body, headers: { "X-Razorpay-Signature": signature, "X-Razorpay-Event-Id": eventId } };
  const hooks = await Promise.all(Array.from({ length: 2 }, () => request("/billing/webhook", hook)));
  assert.deepEqual(hooks.map((r) => r.data.message).sort(), ["Duplicate", "OK"]);
  assert.equal(await prisma.billingEvent.count({ where: { eventId: require("node:crypto").createHash("sha256").update(JSON.stringify(body)).digest("hex"), tenantId: a.id } }), 1);

  async function createClass(tenantId) {
    const hash = await bcrypt.hash(password, 10);
    const department = await prisma.department.create({ data: { id: id(), tenantId, name: "CSE", code: "CSE" } });
    const branch = await prisma.branch.create({ data: { id: id(), tenantId, departmentId: department.id, name: "CSE", code: "CSE" } });
    const subject = await prisma.subject.create({ data: { id: id(), tenantId, departmentId: department.id,
      branchId: branch.id, year: 1, semester: 1, subjectName: "Data Structures", subjectCode: "DS", credits: 3 } });
    const students = [];
    for (const suffix of [1, 2]) {
      const user = await prisma.user.create({ data: { id: id(), tenantId, role: "student", name: `Student ${suffix}`, email: `s${suffix}@example.test`, password: hash } });
      students.push(await prisma.student.create({ data: { id: id(), tenantId, userId: user.id, rollNumber: `CSE00${suffix}`, branchId: branch.id, year: 1, semester: 1 } }));
    }
    const teacher = await prisma.user.create({ data: { id: id(), tenantId, role: "faculty", name: "Faculty", email: "teacher@example.test", password: hash } });
    const faculty = await prisma.faculty.create({ data: { id: id(), tenantId, userId: teacher.id, departmentId: department.id, employeeId: "T1" } });
    await prisma.facultyAssignment.create({ data: { id: id(), tenantId, facultyId: faculty.id,
      departmentId: department.id, branchId: branch.id, subjectId: subject.id, year: 1, semester: 1, section: "A" } });
    return { branch, subject, students };
  }
  const classroom = await createClass(a.id);
  const foreign = await createClass(b.id);
  const student = classroom.students[0];
  await prisma.student.update({ where: { id: student.id }, data: { parentPhone: "9876543210" } });
  const generated = await ok("/parents/generate", { ...auth, method: "POST", body: {} });
  assert.equal(generated.created.length, 1);
  assert.equal((await ok("/parents/generate", { ...auth, method: "POST", body: {} })).created.length, 0);
  const parent = generated.created[0];
  const parentLogin = await ok("/auth/login", {
    tenant, method: "POST", body: { identifier: parent.phone, password: parent.password },
  });
  const parentAuth = { tenant, token: parentLogin.token };
  assert.deepEqual((await ok("/parent/children", parentAuth)).map((row) => row._id), [student.id]);
  assert.equal((await request(`/parent/children/${classroom.students[1].id}/overview`, parentAuth)).status, 403);
  assert.equal((await request(`/parent/children/${foreign.students[0].id}/overview`, parentAuth)).status, 403);
  const year = await ok("/academic-years", { ...auth, method: "POST", body: { label: "2027-28" } }, 201);
  await ok(`/academic-years/${year._id}/set-current`, { ...auth, method: "PUT" });
  assert.equal((await ok("/dashboard/admin-stats", auth)).fees.academicYear, "2027-28");
  const yearFeeAccount = await prisma.studentFeeAccount.create({ data: {
    id: id(), tenantId: a.id, studentId: student.id, academicYear: "2027-28",
  } });
  await ok("/fee-heads", { ...auth, method: "POST", body: {
    name: "Academic year bus fee", academicYear: "2027-28", category: "transport", defaultAmount: 50,
  } }, 201);
  await ok(`/fees/accounts/${yearFeeAccount.id}/services`, { ...auth, method: "PUT", body: { transport: true } });
  assert.equal((await prisma.student.findUnique({ where: { id: student.id } })).usesCollegeBus, true);
  await ok(`/fees/accounts/${yearFeeAccount.id}/services`, { ...auth, method: "PUT", body: { transport: false } });
  assert.equal((await prisma.student.findUnique({ where: { id: student.id } })).usesCollegeBus, false);
  assert.equal((await ok("/insights", auth)).students.total, 2);
  const department = await prisma.department.findFirst({ where: { tenantId: a.id } });
  const hod = await ok("/users/hods", { ...auth, method: "POST",
    body: { name: "Test HOD", email: "hod@example.test", password, department: department.id },
  }, 201);
  assert.equal(hod.password, undefined);
  const hodLogin = (await request("/auth/login", { tenant, method: "POST", body: { identifier: hod.email, password } })).data.data;
  assert.equal((await request("/dashboard/hod-stats", { tenant, token: hodLogin.token })).status, 403);
  await ok("/auth/change-password", { tenant, token: hodLogin.token, method: "PUT", body: { currentPassword: password, newPassword: "new-hod-fixture-password" } });
  const activeHod = await ok("/auth/login", { tenant, method: "POST", body: { identifier: hod.email, password: "new-hod-fixture-password" } });
  assert.equal((await ok("/dashboard/hod-stats", { tenant, token: activeHod.token })).totalStudents, 2);
  assert.ok((await ok("/activity-logs", auth)).total > 0);
  const studentToken = (await ok("/auth/login", { tenant, method: "POST", body: { identifier: student.rollNumber, password } })).token;
  const studentAuth = { tenant, token: studentToken };

  const hostel = await ok("/hostel", { ...auth, method: "POST", body: { name: "Hostel A", type: "Boys" } }, 201);
  const withRoom = await ok(`/hostel/${hostel._id}/rooms`, { ...auth, method: "POST", body: { roomNumber: "A101", capacity: 1 } }, 201);
  const allocate = `/hostel/${hostel._id}/rooms/${withRoom.rooms[0]._id}/allocate`;
  assert.equal((await request(allocate, { ...auth, method: "POST", body: { studentId: foreign.students[0].id } })).status, 404);
  const allocation = await Promise.all(classroom.students.map(({ id: studentId }) => request(allocate, { ...auth, method: "POST", body: { studentId } })));
  assert.deepEqual(allocation.map((r) => r.status).sort(), [200, 400]);
  assert.equal(await prisma.hostelOccupancy.count({ where: { tenantId: a.id } }), 1);

  const book = await ok("/library/books", { ...auth, method: "POST", body: { title: "Data Structures", totalCopies: 1 } }, 201);
  const issueResults = await Promise.all(classroom.students.map(({ id: studentId }) =>
    request("/library/issues", { ...auth, method: "POST", body: { bookId: book._id, studentId } })));
  assert.deepEqual(issueResults.map((r) => r.status).sort(), [201, 400]);
  const issue = issueResults.find((r) => r.status === 201).data.data;
  const returns = await Promise.all(Array.from({ length: 2 }, () => request(`/library/issues/${issue._id}/return`, { ...auth, method: "PUT" })));
  assert.deepEqual(returns.map((r) => r.status).sort(), [200, 400]);
  assert.equal((await ok("/library/books?search=Data", auth))[0].availableCopies, 1);

  const bus = await ok("/transport/buses", { ...auth, method: "POST", body: { busNumber: "B1", routeName: "Campus" } }, 201);
  const link = await ok(`/transport/buses/${bus._id}/driver-link`, { ...auth, method: "POST" });
  const driver = { tenant, headers: { "X-Driver-Key": linkToken(link.url) } };
  assert.equal((await request("/transport/driver/me", { ...driver, tenant: other })).status, 401);
  await ok("/transport/driver/start", { ...driver, method: "POST" });
  await ok("/transport/driver/ping", { ...driver, method: "POST", body: { lat: 17, lng: 80 } });
  await ok("/transport/allocate", { ...auth, method: "POST", body: { bus: bus._id, student: student.id } }, 201);
  assert.equal((await ok("/transport/mine/location", studentAuth)).location.lat, 17);
  assert.equal((await ok(`/parent/children/${student.id}/bus`, parentAuth)).location.lat, 17);
  // Allocating the bus now synchronizes the current fee head.
  assert.equal((await ok(`/parent/children/${student.id}/fees`, parentAuth)).due, 50);
  assert.equal((await ok(`/parent/children/${student.id}/attendance`, parentAuth)).overall, 0);
  await ok(`/transport/buses/${bus._id}/driver-link`, { ...auth, method: "POST" });
  assert.equal((await request("/transport/driver/me", driver)).status, 401);

  const teacher = await ok("/auth/login", { tenant, method: "POST", body: { identifier: "teacher@example.test", password } });
  const documentForm = new FormData();
  documentForm.append("file", new Blob(["%PDF-1.4"], { type: "application/pdf" }), "course-notes.pdf");
  for (const [key, value] of Object.entries({ title: "CSE course notes", category: "Notes",
    subject: classroom.subject.id, branch: classroom.branch.id, year: "1", semester: "1" })) documentForm.append(key, value);
  const document = await ok("/documents", { ...auth, method: "POST", body: documentForm }, 201);
  assert.equal((await ok("/documents?search=course", studentAuth))[0]._id, document._id);
  assert.deepEqual(await ok("/documents", otherAuth), []);
  const download = await ok(`/documents/${document._id}/download`, studentAuth);
  assert.match(download.fileUrl, /[?&]sig=/);
  assert.equal((await request(`/documents/${document._id}/download`, otherAuth)).status, 404);
  const signed = new URL(download.fileUrl, `http://127.0.0.1:${server.address().port}`);
  const localOrigin = `http://127.0.0.1:${server.address().port}`;
  assert.equal((await fetch(localOrigin + signed.pathname)).status, 403);
  const signedFile = await fetch(localOrigin + signed.pathname + signed.search);
  assert.equal(signedFile.status, 200);
  assert.equal(await signedFile.text(), "%PDF-1.4");
  await ok(`/documents/${document._id}`, { ...auth, method: "DELETE" });
  assert.equal((await request(`/documents/${document._id}`, studentAuth)).status, 404);

  const teacherAuth = { tenant, token: teacher.token };
  const faculty = await prisma.faculty.findFirstOrThrow({ where: { tenantId: a.id } });
  await t.test("delegates staff workspaces with tenant and subscription isolation", async () => {
    const roles = {
      hostel_warden: "/hostel",
      librarian: "/library/issues",
      transport_manager: "/transport/buses",
      admission_officer: "/enquiries",
      website_manager: "/settings/site",
    };
    const assignment = (userId, workspace, enabled, actor = auth) =>
      request(`/staff-access/staff/${userId}/${workspace}`, { ...actor, method: "PUT", body: { enabled } });
    const foreignFaculty = await prisma.faculty.findFirstOrThrow({ where: { tenantId: b.id } });
    const otherTeacher = await ok("/auth/login", { tenant: other, method: "POST", body: { identifier: "teacher@example.test", password } });
    const otherStaff = { tenant: other, token: otherTeacher.token };

    assert.deepEqual(await ok("/staff-access/mine", teacherAuth), []);
    assert.equal((await request("/staff-access/mine", studentAuth)).status, 403);
    assert.equal((await request("/staff-access/staff", teacherAuth)).status, 403);
    assert.equal((await ok("/staff-access/staff?search=teacher", auth)).staff[0].id, faculty.userId);
    assert.equal((await assignment(faculty.userId, "librarian", true, teacherAuth)).status, 403);
    assert.equal((await assignment(foreignFaculty.userId, "librarian", true)).status, 404);
    assert.equal((await assignment(student.userId, "librarian", true)).status, 404);
    assert.equal((await assignment(faculty.userId, "admin", true)).status, 400);
    const supportToken = require("../../utils/generateToken")((await prisma.user.findFirstOrThrow({ where: { tenantId: a.id, role: "admin" } })).id, "admin", a.id, { imp: operator.email, version:(await prisma.user.findFirstOrThrow({ where: { tenantId: a.id, role: "admin" } })).tokenVersion });
    assert.equal((await assignment(faculty.userId, "librarian", true, { ...auth, token: supportToken })).status, 403);
    for (const [role, endpoint] of Object.entries(roles)) {
      assert.equal((await request(endpoint, teacherAuth)).status, 403);
      assert.equal((await assignment(faculty.userId, role, true)).status, 200);
      assert.equal((await request(endpoint, teacherAuth)).status, 200);
      assert.equal((await request(endpoint, otherStaff)).status, 403);
    }
    assert.equal((await assignment(faculty.userId, "librarian", true)).status, 200);
    assert.deepEqual((await ok("/staff-access/mine", teacherAuth)).sort(), Object.keys(roles).sort());
    assert.equal(await prisma.auditLog.count({ where: { tenantId: a.id, module: "staff_access" } }), 5);
    assert.equal((await request("/tenants/export", teacherAuth)).status, 403);
    assert.equal((await request("/settings", { ...teacherAuth, method: "PUT", body: { currentAcademicYear: "unauthorized" } })).status, 403);

    const matches = await ok("/library/students?search=CSE001", teacherAuth);
    assert.deepEqual(matches, [{ id: student.id, _id: student.id, rollNumber: student.rollNumber,
      user: { id: student.userId, _id: student.userId, name: "Student 1" } }]);
    assert.equal((await request("/library/students?search=CSE001", { ...teacherAuth, tenant: other })).status, 403);
    assert.equal((await request("/library/books", { ...studentAuth, method: "POST", body: { title: "Unauthorized", totalCopies: 1 } })).status, 403);

    const delegatedBook = await ok("/library/books", { ...teacherAuth, method: "POST", body: { title: "Delegated catalog entry", totalCopies: 1 } }, 201);
    await ok(`/library/books/${delegatedBook._id}`, { ...teacherAuth, method: "DELETE" });
    await ok(`/enquiries/${application._id}`, { ...teacherAuth, method: "PATCH", body: { status: "contacted", notes: "Follow-up from Admissions" } });
    await ok("/settings/site", { ...teacherAuth, method: "PUT", body: { tagline: "Open day" } });

    await prisma.tenant.update({ where: { id: a.id }, data: { plan: "starter" } });
    assert.equal((await request(roles.librarian, teacherAuth)).status, 402);
    await prisma.tenant.update({ where: { id: a.id }, data: { plan: "growth" } });
    assert.equal((await assignment(faculty.userId, "librarian", false)).status, 200);
    assert.equal((await request(roles.librarian, teacherAuth)).status, 403);
    assert.equal((await request(roles.hostel_warden, teacherAuth)).status, 200);
    assert.equal(await prisma.auditLog.count({ where: { tenantId: a.id, module: "staff_access" } }), 6);
  });
  const draft = { facultyId: faculty.id, month: "2027-05", basic: "30000", allowances: "4000.25", deductions: "1500.10" };
  assert.equal((await request("/payroll/draft", { ...teacherAuth, method: "PUT", body: draft })).status, 403);
  await ok(`/staff-access/staff/${faculty.userId}/hr_manager`, { ...auth, method: "PUT", body: { enabled: true } });
  assert.deepEqual((await ok("/payroll/faculty-options", teacherAuth)).map(({ id }) => id), [faculty.id]);
  const payslip = await ok("/payroll/draft", { ...teacherAuth, method: "PUT", body: draft });
  assert.equal(payslip.netPay, "32500.15");
  assert.equal((await ok("/payroll/draft", { ...auth, method: "PUT", body: draft })).id, payslip.id);
  assert.equal((await ok("/payroll/drafts?month=2027-05", teacherAuth))[0].id, payslip.id);
  assert.deepEqual(await ok("/payroll/mine", teacherAuth), []);
  assert.equal((await request("/payroll?month=2027-05", studentAuth)).status, 403);
  assert.equal((await request("/payroll?month=2027-05", teacherAuth)).status, 403);
  const path = `/payroll/${payslip.id}`;
  assert.equal((await request(`${path}/publish`, { ...teacherAuth, method: "POST" })).status, 403);
  assert.equal((await request(`${path}/payment`, { ...teacherAuth, method: "POST" })).status, 403);
  await ok(`${path}/publish`, { ...auth, method: "POST" });
  assert.deepEqual(await ok("/payroll/drafts?month=2027-05", teacherAuth), []);
  assert.equal((await request(`${path}/pdf`, otherAuth)).status, 404);
  const foreignTeacher = await ok("/auth/login", { tenant: other, method: "POST", body: { identifier: "teacher@example.test", password } });
  assert.equal((await request(`${path}/pdf`, { tenant: other, token: foreignTeacher.token })).status, 404);
  assert.equal((await request("/payroll/draft", { ...auth, method: "PUT", body: draft })).status, 409);
  const payment = { reference: "TEST-UTR-2027", confirmed: true, confirmedAmount: "32500.15" };
  assert.equal((await request(`${path}/payment`, { ...auth, method: "POST", body: { ...payment, confirmedAmount: "1" } })).status, 409);
  await ok(`${path}/payment`, { ...auth, method: "POST", body: payment });
  assert.equal((await request(`${path}/payment`, { ...auth, method: "POST", body: payment })).status, 409);
  assert.equal((await ok("/payroll/mine", teacherAuth))[0].paymentReference, payment.reference);
  const slip = await request(`${path}/pdf`, teacherAuth);
  assert.equal(slip.status, 200);
  assert.match(slip.data.subarray(0, 10).toString(), /^%PDF-/);

  await t.test("leadership permissions isolate reports and payroll review", async () => {
    const reviewer = await ok("/users/accountants", { ...auth, method: "POST",
      body: { name: "Leadership Reviewer", email: "leadership@example.test", password } }, 201);
    const leadership = { tenant, token: (await ok("/auth/login", {
      tenant, method: "POST", body: { identifier: reviewer.email, password },
    })).token };
    const staffPath = (id, workspace) => `/staff-access/staff/${id}/${workspace}`;
    const toggle = (enabled = true) => ({ method: "PUT", body: { enabled } });
    const principal = staffPath(reviewer._id, "principal");
    const vice = staffPath(reviewer._id, "vice_principal");
    const grant = (base, permission, enabled = true) =>
      ok(`${base}/permissions/${permission}`, { ...auth, ...toggle(enabled) });

    assert.equal((await request("/leadership/principal", leadership)).status, 403);
    await ok(principal, { ...auth, ...toggle() });
    await ok(vice, { ...auth, ...toggle() });
    assert.deepEqual(await ok("/leadership/vice_principal", leadership), { permissions: [] });
    assert.equal((await request(`${vice}/permissions/fees`, { ...otherAuth, ...toggle() })).status, 404);
    assert.equal((await request(`${vice}/permissions/fees`, { ...leadership, ...toggle() })).status, 403);

    for (const permission of ["academics", "attendance", "workload", "fees", "calendar"]) await grant(principal, permission);
    await grant(vice, "payroll_review");

    const date = new Date(new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Kolkata", dateStyle: "short",
    }).format(new Date()) + "T00:00:00.000Z");
    for (const [idForCollege, sample, present] of [[a.id, classroom, true], [b.id, foreign, false]]) {
      const teacherProfile = await prisma.faculty.findFirstOrThrow({ where: { tenantId: idForCollege } });
      await prisma.mark.create({ data: { id: id(), tenantId: idForCollege, studentId: sample.students[0].id,
        subjectId: sample.subject.id, semester: 1, total: present ? 30 : 50, maxMarks: 50 } });
      await prisma.attendanceSession.create({ data: { id: id(), tenantId: idForCollege, subjectId: sample.subject.id,
        branchId: sample.branch.id, year: 1, semester: 1, date, markedById: teacherProfile.userId,
        records: [{ student: sample.students[0].id, status: present ? "present" : "absent" }] } });
    }
    const reports = await ok("/leadership/principal", leadership);
    assert.equal(reports.academics.length, 1);
    assert.equal(reports.academics[0].students, 2);
    assert.equal(reports.academics[0].averagePercent, 60);
    assert.equal(reports.attendance.departments[0].present, 1);
    assert.equal(reports.attendance.departments[0].absent, 0);
    assert.equal(reports.workload[0].allocations, 1);
    assert.equal(reports.fees.academicYear, "2027-28");
    assert.equal(reports.calendar.years[0].label, "2027-28");
    assert.deepEqual(await ok("/leadership/vice_principal", leadership), { permissions: ["payroll_review"] });
    await grant(principal, "fees", false);
    assert.equal((await ok("/leadership/principal", leadership)).fees, undefined);
    assert.equal((await request("/leadership/principal", { ...leadership, tenant: other })).status, 403);
    assert.equal((await request("/payroll/review/principal?month=2027-06", leadership)).status, 403);

    const teacherLeadership = staffPath(faculty.userId, "vice_principal");
    await ok(teacherLeadership, { ...auth, ...toggle() });
    await grant(teacherLeadership, "payroll_review");
    const draftFields = { ...draft, month: "2027-06" };
    const reviewDraft = await ok("/payroll/draft", { ...teacherAuth, method: "PUT", body: draftFields });
    const rowPath = `/payroll/${reviewDraft.id}`;
    const reviewPath = "/payroll/review/vice_principal";
    const reviewQueue = `${reviewPath}?month=2027-06`;
    const first = await ok(`${rowPath}/submit-review`, { ...teacherAuth, method: "POST" });
    assert.equal((await request(`${rowPath}/publish`, { ...auth, method: "POST" })).status, 409);
    assert.equal((await request("/payroll/draft", { ...teacherAuth, method: "PUT", body: draftFields })).status, 409);
    assert.deepEqual(await ok(reviewQueue, teacherAuth), []);
    assert.equal((await ok(reviewQueue, leadership))[0].id, reviewDraft.id);
    const decide = (actor, requestId, decision, note) =>
      request(`${reviewPath}/${reviewDraft.id}`, { ...actor, method: "POST", body: { requestId, decision, note } });
    assert.equal((await decide(teacherAuth, first.reviewRequestId, "approved")).status, 409);
    assert.equal((await decide(leadership, first.reviewRequestId, "changes_requested")).status, 400);
    assert.equal((await decide(leadership, first.reviewRequestId, "changes_requested", "Check allowances")).status, 200);
    assert.equal((await request(`${rowPath}/publish`, { ...auth, method: "POST" })).status, 409);
    await ok("/payroll/draft", { ...teacherAuth, method: "PUT", body: { ...draftFields, allowances: "2000" } });
    const second = await ok(`${rowPath}/submit-review`, { ...teacherAuth, method: "POST" });
    assert.equal((await decide(leadership, first.reviewRequestId, "approved")).status, 409);
    assert.equal((await decide(leadership, second.reviewRequestId, "approved")).status, 200);
    assert.equal((await decide(leadership, second.reviewRequestId, "approved")).status, 409);
    assert.equal((await request(`${rowPath}/publish`, { ...leadership, method: "POST" })).status, 403);
    await ok(`${rowPath}/publish`, { ...auth, method: "POST" });
    assert.deepEqual(await ok(reviewQueue, leadership), []);
    assert.equal((await ok("/payroll/mine", teacherAuth))[0].reviewNote, undefined);

    await ok(vice, { ...auth, ...toggle(false) });
    assert.equal((await request(reviewQueue, leadership)).status, 403);
    assert.equal((await request("/leadership/vice_principal", leadership)).status, 403);
  });

  const classroomInfo = { subject: classroom.subject.id, branch: classroom.branch.id, year: 1, semester: 1 };
  const assignment = await ok("/assignments", { ...teacherAuth, method: "POST", body: { ...classroomInfo, title: "First assignment", section: "A" } }, 201);
  assert.equal((await ok("/assignments/mine", studentAuth))[0]._id, assignment._id);
  const submissionForm = new FormData();
  submissionForm.append("file", new Blob(["%PDF-1.4"], { type: "application/pdf" }), "submission.pdf");
  const submission = await ok(`/assignments/${assignment._id}/submit`, { ...studentAuth, method: "POST", body: submissionForm }, 201);
  await ok(`/assignments/submissions/${submission._id}`, { ...teacherAuth, method: "PUT", body: { grade: 20, feedback: "Checked" } });
  assert.equal((await ok("/assignments/mine", studentAuth))[0].mySubmission.grade, 20);
  const online = await ok("/online-exams", { ...teacherAuth, method: "POST", body: {
    ...classroomInfo, title: "Test exam", startTime: new Date(Date.now() - 60000), endTime: new Date(Date.now() + 60000),
    questions: [{ text: "One plus one", type: "mcq", options: ["Two", "Three"], correctOption: 0 }],
  } }, 201);
  const [availableExam] = await ok("/online-exams/available", studentAuth);
  assert.equal(availableExam.questions[0].correctOption, undefined);
  const score = await ok(`/online-exams/${online._id}/submit`, { ...studentAuth, method: "POST",
    body: { answers: [{ question: availableExam.questions[0]._id, selectedOption: 0 }] },
  }, 201);
  assert.equal(score.score, 1);
  assert.equal((await ok(`/online-exams/${online._id}/analytics`, teacherAuth)).questionStats[0].correctCount, 1);

  const certificate = await ok("/certificates", { ...auth, method: "POST", body: { studentId: student.id, type: "Bonafide" } }, 201);
  assert.equal((await ok(`/certificates/verify/${certificate.verificationCode}`, { tenant })).valid, true);
  assert.equal((await ok(`/certificates/verify/${certificate.verificationCode}`, { tenant: other })).valid, false);
  assert.match((await request("/id-card/mine/pdf", studentAuth)).data.subarray(0, 10).toString(), /^%PDF-/);
  await prisma.exam.create({ data: { id: id(), tenantId: a.id, name: "Mid 1", examType: "Mid 1",
    subjectId: classroom.subject.id, branchId: classroom.branch.id, year: 1, semester: 1, date: new Date("2027-05-10") } });
  assert.match((await request("/academic-docs/hall-ticket?name=Mid%201", studentAuth)).data.subarray(0, 10).toString(), /^%PDF-/);

  const query = "?semester=1&examType=Mid%201";
  const classBody = { branch: classroom.branch.id, year: 1, semester: 1, section: "A", examType: "Mid 1" };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["RollNumber", "DS"], [student.rollNumber, 25]]), "Marks");
  const upload = new FormData();
  upload.append("file", new Blob([XLSX.write(workbook, { type: "buffer", bookType: "xlsx" })], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "marks.xlsx");
  for (const [key, value] of Object.entries({ semester: "1", examType: "Mid 1", maxMarks: "30" })) upload.append(key, value);
  assert.equal((await ok("/mid-results/upload", { tenant, token: teacher.token, method: "POST", body: upload })).saved, 1);
  assert.deepEqual((await ok(`/mid-results/memo/mine${query}`, studentAuth)).rows, []);
  assert.equal((await request("/mid-results/publish", { tenant, token: teacher.token, method: "POST", body: classBody })).status, 403);
  const publish = () => ok("/mid-results/publish", { ...auth, method: "POST", body: classBody });
  const publications = await Promise.all([publish(), publish()]);
  assert.equal(publications.reduce((count, row) => count + row.changed, 0), 1);
  assert.equal((await ok(`/mid-results/memo/mine${query}`, studentAuth)).rows[0].marks, 25);
  assert.equal((await ok("/notifications", studentAuth)).unreadCount, 1);
  const editBody = { semester: 1, examType: "Mid 1", maxMarks: 30, entries: [{ student: student.id, subject: classroom.subject.id, marks: 24 }] };
  assert.equal((await ok("/mid-results", { ...auth, method: "PUT", body: editBody })).saved, 1);
  assert.equal((await ok(`/mid-results/memo/mine${query}`, studentAuth)).rows[0].marks, 24);
  assert.equal((await ok("/mid-results/publish", { ...auth, method: "POST", body: { ...classBody, publish: false } })).changed, 1);
  assert.deepEqual((await ok(`/mid-results/memo/mine${query}`, studentAuth)).rows, []);
  editBody.entries[0].marks = null;
  assert.equal((await ok("/mid-results", { ...auth, method: "PUT", body: editBody })).saved, 1);
  assert.equal(await prisma.midResult.count({ where: { tenantId: a.id, studentId: student.id } }), 0);

  await t.test("campus operations and leadership decisions respect roles and tenant boundaries", async () => {
    const action = (method, body) => ({ method, body });
    const staff = await ok("/users/staff", { ...auth, ...action("POST", { name: "Campus Operations", email: "campus-ops@example.test", password }) }, 201);
    const reviewer = await ok("/users/staff", { ...auth, ...action("POST", { name: "Principal Reviewer", email: "principal-review@example.test", password }) }, 201);
    const loginStaff = async (record) => ({ tenant, token: (await ok("/auth/login", { tenant,
      ...action("POST", { identifier: record.email, password }) })).token });
    const worker = await loginStaff(staff);
    const leader = await loginStaff(reviewer);
    const grant = (person, workspace) => ok(`/staff-access/staff/${person._id}/${workspace}`,
      { ...auth, ...action("PUT", { enabled: true }) });
    const allow = (person, permission) => ok(`/staff-access/staff/${person._id}/principal/permissions/${permission}`,
      { ...auth, ...action("PUT", { enabled: true }) });

    const base = "/campus-operations";
    const extended = "/extended-operations";
    assert.equal((await ok("/auth/me", worker)).user.role, "staff");
    assert.equal((await request("/search?q=students", worker)).status, 403);
    assert.equal((await request(`${base}/visitors`, worker)).status, 403);
    assert.equal((await request("/exam-cell-results/classes", worker)).status, 403);
    for (const workspace of ["examination_cell", "receptionist", "placement_officer", "maintenance_support"]) {
      await grant(staff, workspace);
    }
    await grant(reviewer, "principal");
    for (const permission of ["result_review", "leave_review", "grievances"]) await allow(reviewer, permission);

    const visit = await ok(`${base}/visitors`, { ...worker, ...action("POST", { name: "Sample Visitor", host: "Admissions", purpose: "Campus tour" }) }, 201);
    const visitPath = `${base}/visitors/${visit.id}`;
    const pass = `${extended}/visitors/${visit.id}/pass`;
    assert.match((await request(pass, worker)).data.subarray(0, 10).toString(), /^%PDF-/);
    assert.equal((await request(pass, otherAuth)).status, 404);
    assert.equal((await request(pass, studentAuth)).status, 403);
    assert.equal((await request(visitPath, { ...otherAuth, ...action("PATCH", { action: "check_in" }) })).status, 409);
    assert.equal((await request(visitPath, { ...worker, ...action("PATCH", { action: "check_out" }) })).status, 409);
    await ok(visitPath, { ...worker, ...action("PATCH", { action: "check_in" }) });
    await ok(visitPath, { ...worker, ...action("PATCH", { action: "check_out" }) });
    assert.ok((await ok(`${base}/visitors`, worker)).items[0].checkedOutAt);
    assert.equal((await request(pass, worker)).status, 409);
    assert.equal((await ok(`${base}/visitors`, otherAuth)).items.length, 0);
    const lookup = await ok(`${base}/visitor-students?search=CSE001`, worker);
    assert.deepEqual(Object.keys(lookup[0]).sort(), ["_id", "id", "rollNumber", "user"]);

    const company = await ok(`${base}/companies`, { ...worker, ...action("POST", { name: "Example Recruiter" }) }, 201);
    const drive = await ok(`${base}/drives`, { ...worker, ...action("POST", { companyId: company.id,
      title: "Engineering Intern", details: "Campus placement", kind: "internship", minYear: 1, deadline: "2099-05-22" }) }, 201);
    assert.equal((await ok(`${base}/opportunities`, studentAuth)).items[0].id, drive.id);
    const apply = `${base}/opportunities/${drive.id}/apply`;
    const application = await ok(apply, { ...studentAuth, ...action("POST") }, 201);
    assert.equal((await ok(apply, { ...studentAuth, ...action("POST") }, 201)).id, application.id);
    const applicationPath = `${base}/applications/${application.id}`;
    const documentsPath = `${extended}/applications/${application.id}`;
    const pdfBytes = "%PDF-1.4\nDemo test file";
    const pdfForm = () => {
      const form = new FormData();
      form.append("file", new Blob([pdfBytes], { type: "application/pdf" }), "test.pdf");
      return form;
    };
    await ok(`${documentsPath}/resume`, { ...studentAuth, ...action("PUT", pdfForm()) });
    assert.equal((await request(`${documentsPath}/resume`, worker)).data.toString(), pdfBytes);
    assert.equal((await request(`${documentsPath}/resume`, otherAuth)).status, 404);
    assert.equal((await request(`${documentsPath}/offer`, { ...worker, ...action("PUT", pdfForm()) })).status, 409);
    const applicantList = await ok(`${base}/drives/${drive.id}/applications`, worker);
    assert.ok(applicantList.items[0].resumeUploadedAt);
    assert.equal(applicantList.items[0].resume, undefined);
    await ok(applicationPath, { ...worker, ...action("PATCH", { action: "interview", interviewAt: "2099-05-25T10:00:00+05:30" }) });
    await ok(applicationPath, { ...worker, ...action("PATCH", { action: "select" }) });
    await ok(`${documentsPath}/offer`, { ...worker, ...action("PUT", pdfForm()) });
    assert.equal((await request(`${documentsPath}/offer`, studentAuth)).data.toString(), pdfBytes);
    const offer = (await ok(`${base}/opportunities`, studentAuth)).items[0].applications[0];
    const accept = { ...studentAuth, ...action("PATCH", { decision: "accepted", version: offer.offerUploadedAt }) };
    await ok(`${documentsPath}/offer`, accept);
    assert.equal((await request(`${documentsPath}/offer`, accept)).status, 409);
    await ok(`${base}/drives/${drive.id}/close`, { ...worker, ...action("PATCH") });
    assert.equal((await ok(`${base}/opportunities`, studentAuth)).items[0].applications[0].state, "selected");
    assert.equal((await request(apply, { ...studentAuth, ...action("POST") })).status, 404);

    const createRequest = (actor, kind, extra) => ok(`${base}/requests`, { ...actor, ...action("POST",
      { kind, title: `Test ${kind}`, details: "Test workflow", ...extra }) }, 201);
    const leave = await createRequest(worker, "leave", { startDate: "2099-05-23", endDate: "2099-05-24" });
    const grievance = await createRequest(studentAuth, "grievance");
    const ticket = await createRequest(worker, "maintenance");
    assert.equal((await ok(`${base}/requests/mine`, worker)).items.some((row) => row.id === grievance.id), false);
    const leaveQueue = `${base}/leadership/principal/leave`;
    const grievanceQueue = `${base}/leadership/principal/grievance`;
    assert.equal((await request(grievanceQueue, worker)).status, 403);
    assert.equal((await ok(leaveQueue, leader)).items[0].id, leave.id);
    assert.equal((await ok(grievanceQueue, leader)).items[0].id, grievance.id);
    await ok(`${leaveQueue}/${leave.id}`, { ...leader, ...action("PATCH", { state: "approved" }) });
    await ok(`${grievanceQueue}/${grievance.id}`, { ...leader, ...action("PATCH", { state: "resolved", response: "Resolved by leadership" }) });
    await ok(`${base}/maintenance/${ticket.id}`, { ...worker, ...action("PATCH", { action: "prioritize", priority: "urgent" }) });
    await ok(`${base}/maintenance/${ticket.id}`, { ...worker, ...action("PATCH", { action: "claim" }) });
    await ok(`${base}/maintenance/${ticket.id}`, { ...worker, ...action("PATCH", { action: "resolve", response: "Repair completed" }) });
    assert.equal((await ok(`${base}/requests/mine`, worker)).items.find((row) => row.id === ticket.id).state, "resolved");

    assert.equal((await ok("/exam-cell-exams/branches", worker))[0]._id, classroom.branch.id);
    assert.equal((await ok(`/exam-cell-exams/subjects?branch=${classroom.branch.id}`, worker))[0]._id, classroom.subject.id);
    const bookExam = (name) => ok("/exam-cell-exams", { ...worker, ...action("POST", {
      ...classroomInfo, name, examType: "Mid 2", date: "2099-05-25", time: "10:00",
    }) }, 201);
    const exam = await bookExam("Operations test exam");
    const nextExam = await bookExam("Overlapping test exam");
    const seating = `${extended}/exam/${exam.id}`;
    const seat = { studentId: student.id, room: "A1", seat: 1 };
    await ok(`${seating}/seats`, { ...worker, ...action("POST", seat) }, 201);
    assert.equal((await request(`${seating}/seats`, { ...worker, ...action("POST", { ...seat, studentId: classroom.students[1].id }) })).status, 409);
    assert.equal((await request(`${extended}/exam/${nextExam.id}/seats`, { ...worker, ...action("POST", seat) })).status, 409);
    assert.equal((await ok(`${extended}/my-exams`, studentAuth)).items[0].seat, 1);
    const invigilator = { userId: reviewer._id, room: "A1" };
    await ok(`${seating}/invigilators`, { ...worker, ...action("POST", invigilator) }, 201);
    assert.equal((await request(`${extended}/exam/${nextExam.id}/invigilators`, { ...worker, ...action("POST", invigilator) })).status, 409);
    assert.equal((await ok(`${extended}/my-exams`, leader)).items[0].exam.name, exam.name);
    assert.equal((await request(seating, otherAuth)).status, 404);
    assert.equal((await request(`/exam-cell-exams/${exam.id}`, { ...worker, ...action("PUT", { time: "11:00" }) })).status, 409);
    assert.equal((await ok("/exam-cell-results/classes", worker)).length, 1);
    const marks = { ...editBody, examType: "Mid 2", entries: [{ ...editBody.entries[0], marks: 21 }] };
    const results = { ...classBody, examType: "Mid 2" };
    const publishPath = "/exam-cell-results/publish";
    const reviewQueue = "/result-reviews/principal";
    await ok("/exam-cell-results", { ...worker, ...action("PUT", marks) });
    assert.equal((await request(publishPath, { ...worker, ...action("POST", results) })).status, 409);
    const submitted = await ok("/result-reviews/submit", { ...worker, ...action("POST", results) });
    assert.equal((await request("/mid-results/publish", { ...auth, ...action("POST", results) })).status, 409);
    assert.deepEqual((await ok("/mid-results/memo/mine?semester=1&examType=Mid%202", studentAuth)).rows, []);
    const reviewPath = `${reviewQueue}/${submitted.id}`;
    const first = await ok(reviewPath, leader);
    assert.equal(first.marks[0].marks, 21);
    await ok(reviewPath, { ...leader, ...action("PATCH", { decision: "changes_requested", note: "Confirm score", version: first.version }) });
    marks.entries[0].marks = 24;
    await ok("/exam-cell-results", { ...worker, ...action("PUT", marks) });
    await ok("/result-reviews/submit", { ...worker, ...action("POST", results) });
    const revised = await ok(reviewPath, leader);
    assert.equal(revised.marks[0].marks, 24);
    assert.equal((await request(reviewPath, { ...leader, ...action("PATCH", { decision: "approved", version: first.version }) })).status, 409);
    await ok(reviewPath, { ...leader, ...action("PATCH", { decision: "approved", version: revised.version }) });
    marks.entries[0].marks = 25;
    await ok("/exam-cell-results", { ...worker, ...action("PUT", marks) });
    assert.equal((await request(publishPath, { ...worker, ...action("POST", results) })).status, 409);
    await ok("/result-reviews/submit", { ...worker, ...action("POST", results) });
    const latest = await ok(reviewPath, leader);
    await ok(reviewPath, { ...leader, ...action("PATCH", { decision: "approved", version: latest.version }) });
    await ok(publishPath, { ...worker, ...action("POST", results) });
    assert.equal((await ok("/mid-results/memo/mine?semester=1&examType=Mid%202", studentAuth)).rows[0].marks, 25);
    marks.entries[0].marks = 26;
    await ok("/mid-results", { ...auth, ...action("PUT", marks) });
    assert.deepEqual((await ok("/mid-results/memo/mine?semester=1&examType=Mid%202", studentAuth)).rows, []);

    const semester = { ...classBody, examType: "Semester" };
    const semesterMarks = { ...classroomInfo, student: student.id, examMarks: 85, maxMarks: 100 };
    await ok("/marks", { ...teacherAuth, ...action("POST", semesterMarks) }, 201);
    assert.deepEqual(await ok("/marks/result/mine", studentAuth), []);
    assert.equal((await request("/result-reviews/publish-semester", { ...worker, ...action("POST", semester) })).status, 409);
    const semesterReview = await ok("/result-reviews/submit", { ...worker, ...action("POST", semester) });
    const semesterReviewPath = `${reviewQueue}/${semesterReview.id}`;
    const sheet = await ok(semesterReviewPath, leader);
    assert.equal(sheet.marks[0].marks, 85);
    await ok(semesterReviewPath, { ...leader, ...action("PATCH", { decision: "approved", version: sheet.version }) });
    await ok("/result-reviews/publish-semester", { ...worker, ...action("POST", semester) });
    assert.equal((await ok("/marks/result/mine", studentAuth))[0].subjects[0].total, 85);
    await ok("/marks", { ...teacherAuth, ...action("POST", { ...semesterMarks, examMarks: 86 }) }, 201);
    assert.equal((await ok("/marks/result/mine", studentAuth))[0].subjects[0].total,85);

    const attendance = `${extended}/attendance/mine`;
    await ok(attendance, { ...worker, ...action("POST", { action: "check_in" }) });
    assert.equal((await request(attendance, { ...worker, ...action("POST", { action: "check_in" }) })).status, 409);
    await ok(attendance, { ...worker, ...action("POST", { action: "check_out" }) });
    assert.ok((await ok(attendance, worker)).items[0].checkedOutAt);
    assert.equal((await ok(attendance, leader)).items.length, 0);
    assert.equal((await request(`${extended}/attendance`, worker)).status, 403);
    assert.equal((await ok(`${extended}/attendance`, auth)).items[0].user.name, staff.name);

    const staffDraft = await ok("/payroll/draft", { ...auth, ...action("PUT", {
      staffUserId: staff._id, month: "2099-05", basic: "20000", allowances: "500", deductions: "100",
    }) });
    assert.deepEqual(await ok("/payroll/mine", worker), []);
    assert.equal((await request(`/payroll/${staffDraft.id}/pdf`, worker)).status, 404);
    await ok(`/payroll/${staffDraft.id}/submit-review`, { ...auth, ...action("POST") });
    await allow(reviewer, "payroll_review");
    const payrollReview = "/payroll/review/principal";
    const pending = (await ok(`${payrollReview}?month=2099-05`, leader))[0];
    await ok(`${payrollReview}/${staffDraft.id}`, { ...leader, ...action("POST", { decision: "approved", requestId: pending.reviewRequestId }) });
    await ok(`/payroll/${staffDraft.id}/publish`, { ...auth, ...action("POST") });
    assert.equal((await ok("/payroll/mine", worker))[0].netPay, "20400");
    assert.deepEqual(await ok("/payroll/mine", leader), []);
    assert.match((await request(`/payroll/${staffDraft.id}/pdf`, worker)).data.subarray(0, 10).toString(), /^%PDF-/);
    assert.equal((await request(`/payroll/${staffDraft.id}/pdf`, otherAuth)).status, 404);

    const asset = await ok(`${extended}/assets`, { ...worker, ...action("POST", { code: "LAP-1", name: "Demo laptop", location: "Store" }) }, 201);
    const assetPath = `${extended}/assets/${asset.id}`;
    await ok(assetPath, { ...worker, ...action("PATCH", { action: "assign", holderId: reviewer._id }) });
    assert.equal((await request(assetPath, { ...otherAuth, ...action("PATCH", { action: "return", location: "Wrong campus" }) })).status, 404);
    await ok(assetPath, { ...worker, ...action("PATCH", { action: "return", location: "IT Office" }) });
    await ok(assetPath, { ...worker, ...action("PATCH", { action: "condition", condition: "under_repair", note: "Battery replacement" }) });
    assert.equal((await request(assetPath, { ...worker, ...action("PATCH", { action: "assign", holderId: reviewer._id }) })).status, 409);
    assert.deepEqual((await ok(`${assetPath}/history`, worker)).items.map((row) => row.action), ["condition", "return", "assign", "registered"]);

    const advanced = "/advanced-campus";
    const enrollment = `${advanced}/exams/${exam.id}`;
    assert.equal((await request(`${enrollment}/register`, { ...studentAuth, ...action("POST") })).status, 409);
    await ok(`${enrollment}/registration`, { ...worker, ...action("PUT", { deadline: "2099-05-24" }) });
    const registration = await ok(`${enrollment}/register`, { ...studentAuth, ...action("POST") }, 201);
    assert.equal((await ok(`${enrollment}/register`, { ...studentAuth, ...action("POST") }, 201)).id, registration.id);
    assert.equal((await ok(`${enrollment}/registrations`, otherAuth)).items.length, 0);
    assert.equal((await ok(`${advanced}/registrations/mine`, studentAuth)).items[0].registrations[0].id, registration.id);

    const currentDraft = await ok("/result-reviews/submit", { ...worker, ...action("POST", semester) });
    const currentPath = `${reviewQueue}/${currentDraft.id}`;
    const currentSheet = await ok(currentPath, leader);
    await ok(currentPath, { ...leader, ...action("PATCH", { decision: "approved", version: currentSheet.version }) });
    await ok("/result-reviews/publish-semester", { ...worker, ...action("POST", semester) });
    const available = (await ok(`${advanced}/revaluations/mine`, studentAuth)).items[0];
    const valuation = await ok(`${advanced}/revaluations/${available.id}`, { ...studentAuth, ...action("POST", { reason: "Please verify the exam score" }) }, 201);
    const reviewValuation = `${advanced}/revaluations/${valuation.id}`;
    assert.equal((await request(reviewValuation, { ...otherAuth, ...action("PATCH", { decision: "unchanged", note: "No change" }) })).status, 404);
    await ok(reviewValuation, { ...worker, ...action("PATCH", { decision: "revised", examMarks: 88, note: "Adjusted after checking paper" }) });
    assert.equal((await ok("/marks/result/mine", studentAuth))[0].subjects[0].total,86);
    assert.equal((await ok(`${advanced}/revaluations/mine`, studentAuth)).items[0].total, null);

    const training = await ok(`${advanced}/training`, { ...worker, ...action("POST", {
      title: "Interview practice", details: "Practice assessment", location: "Lab 1", startsAt: "2099-05-28T10:00:00+05:30", capacity: 1,
    }) }, 201);
    const join = `${advanced}/training/${training.id}/enroll`;
    const joined = await ok(join, { ...studentAuth, ...action("POST") }, 201);
    const secondStudent = { tenant, token: (await ok("/auth/login", { tenant, ...action("POST",
      { identifier: classroom.students[1].rollNumber, password }) })).token };
    assert.equal((await request(join, { ...secondStudent, ...action("POST") })).status, 409);
    await prisma.placementTraining.update({ where: { id: training.id }, data: { startsAt: new Date(Date.now() - 1000) } });
    await ok(`${advanced}/training/${training.id}/roster/${joined.id}`, { ...worker, ...action("PATCH", { attended: true }) });
    assert.equal((await ok(`${advanced}/training/mine`, studentAuth)).items[0].enrollments[0].attended, true);
    assert.equal((await ok(`${advanced}/placement-analytics`, worker))[0].acceptedOffers, 1);

    const plan = await ok(`${advanced}/maintenance-plans`, { ...worker, ...action("POST", {
      assetId: asset.id, due: "2099-05-25", everyDays: 30, instructions: "Inspect power adapter",
    }) }, 201);
    await ok(`${advanced}/maintenance-plans/${plan.id}/complete`, { ...worker, ...action("POST", { note: "Adapter inspected" }) });
    assert.equal((await ok(`${advanced}/maintenance-plans`, worker)).items[0].due.slice(0, 10), "2099-06-24");
    assert.equal((await ok(`${assetPath}/history`, worker)).items[0].action, "maintenance");

    await ok(`${advanced}/shifts`, { ...auth, ...action("PUT", { userId: staff._id, day: "2099-05-26", startTime: "09:00", endTime: "17:00" }) });
    assert.equal((await ok(`${advanced}/shifts/mine`, worker)).items[0].startTime, "09:00");
    assert.equal((await ok(`${advanced}/shifts/mine`, leader)).items.length, 0);
    await ok(`/payroll/staff-structure/${staff._id}`, { ...auth, ...action("PUT", { basic: "25000", allowances: "1000", deductions: "550" }) });
    const calculated = await ok("/payroll/draft", { ...auth, ...action("PUT", { staffUserId: staff._id, month: "2099-06", useStructure: true }) });
    assert.equal(calculated.netPay, "25450");
    assert.equal(calculated.publishedAt, null);

    const rolePath = "/college-roles";
    const profileRole = { name: "Operations review", workspaces: [
      { workspace: "vice_principal", permissions: ["leave_review"] },
    ] };
    assert.equal((await request(rolePath, { ...worker, ...action("POST", profileRole) })).status, 403);
    const customRole = await ok(rolePath, { ...auth, ...action("POST", profileRole) }, 201);
    const membership = `${rolePath}/${customRole.id}/members/${staff._id}`;
    assert.equal((await request(membership, { ...otherAuth, ...action("PUT", { enabled: true }) })).status, 404);
    await ok(membership, { ...auth, ...action("PUT", { enabled: true }) });
    assert.ok((await ok("/staff-access/mine", worker)).includes("vice_principal"));
    assert.deepEqual((await ok("/leadership/vice_principal", worker)).permissions, ["leave_review"]);
    assert.equal((await request(`${base}/leadership/vice_principal/grievance`, worker)).status, 403);
    await ok(`${rolePath}/${customRole.id}`, { ...auth, ...action("PUT", {
      ...profileRole, workspaces: [{ workspace: "vice_principal", permissions: ["grievances"] }],
    }) });
    assert.deepEqual((await ok("/leadership/vice_principal", worker)).permissions, ["grievances"]);
    await ok(membership, { ...auth, ...action("PUT", { enabled: false }) });
    assert.equal((await request("/leadership/vice_principal", worker)).status, 403);
    assert.equal((await request(`${base}/maintenance`, worker)).status, 200);

    const gov = "/college-governance";
    const departmentId = classroom.branch.departmentId;
    const leaderScopes = ["recruitment", "appraisals", "meetings_tasks", "budgets", "accreditation"];
    for (const permission of leaderScopes) await allow(reviewer, permission);
    const createRecord = (kind, input) => ok(`${gov}/admin/${kind}`, { ...auth, ...action("POST", {
      title: `Test ${kind}`, details: "Verified by campus integration", ...input,
    }) }, 201);
    const decideRecord = (kind, id, state, extra) => ok(`${gov}/principal/${kind}/${id}`,
      { ...leader, ...action("PATCH", { state, note: "Reviewed by leadership", ...extra }) });
    const recruitment = await createRecord("recruitment", { departmentId, openings: 2 });
    assert.equal((await request(`${gov}/admin/recruitment/${recruitment.id}`,
      { ...auth, ...action("PATCH", { state: "approved", note: "Self approval" }) })).status, 403);
    await decideRecord("recruitment", recruitment.id, "approved");
    assert.equal((await ok(`${gov}/admin/recruitment`, otherAuth)).items.length, 0);

    const appraisal = await createRecord("appraisal", { departmentId, ownerId: faculty.userId, score: 4, period: "2027-28" });
    assert.equal((await ok(`${gov}/mine`, teacherAuth)).items.length, 0);
    await decideRecord("appraisal", appraisal.id, "returned");
    await ok(`${gov}/admin/appraisal/${appraisal.id}/resubmit`, { ...auth, ...action("PUT", {
      details: "Revised appraisal", score: 5, period: "2027-28",
    }) });
    await decideRecord("appraisal", appraisal.id, "approved");
    assert.equal((await ok(`${gov}/mine`, teacherAuth)).items[0].payload.score, 5);

    const evidenceInput = {
      title: "Peer-reviewed research paper", details: "Published with department affiliation",
      activity: "publication", date: "2027-05-20", reference: "Journal volume 2",
    };
    const developmentPath = `${gov}/mine/development`;
    assert.equal((await request(developmentPath, { ...worker, ...action("POST", evidenceInput) })).status, 403);
    const developmentRecord = await ok(developmentPath, { ...teacherAuth, ...action("POST", evidenceInput) }, 201);
    assert.equal(developmentRecord.departmentId, departmentId);
    assert.equal((await ok(`${gov}/admin/faculty_development`, otherAuth)).items.length, 0);
    await decideRecord("faculty_development", developmentRecord.id, "returned");
    await ok(`${developmentPath}/${developmentRecord.id}`, { ...teacherAuth, ...action("PUT", {
      ...evidenceInput, reference: "Journal volume 2, pages 18–25",
    }) });
    await decideRecord("faculty_development", developmentRecord.id, "verified");
    assert.equal((await ok(`${gov}/mine`, teacherAuth)).items.find(({ id }) => id === developmentRecord.id).state, "verified");

    const meeting = await createRecord("meeting", { attendeeIds: [staff._id, reviewer._id], startsAt: "2099-05-26T10:00:00+05:30", room: "A1" });
    const rsvp = `${gov}/mine/${meeting.id}/rsvp`;
    assert.equal((await request(rsvp, { ...teacherAuth, ...action("PUT", { response: "accepted" }) })).status, 404);
    await ok(rsvp, { ...worker, ...action("PUT", { response: "accepted" }) });
    await ok(rsvp, { ...leader, ...action("PUT", { response: "declined" }) });
    assert.equal((await ok(`${gov}/mine`, worker)).items.find((row) => row.id === meeting.id).attendees[0].response, "accepted");
    assert.deepEqual((await ok(`${gov}/admin/meeting`, auth)).items[0].attendees.map((row) => row.response).sort(), ["accepted", "declined"]);
    const task = await createRecord("task", { ownerId: staff._id, due: "2099-05-29" });
    assert.ok((await ok(`${gov}/mine`, worker)).items.some((row) => row.id === meeting.id));
    await ok(`${gov}/mine/${task.id}/complete`, { ...worker, ...action("POST", { note: "Assigned task complete" }) });

    const budget = await createRecord("budget", { departmentId, academicYear: "2027-28", amount: "5000.25" });
    await decideRecord("budget", budget.id, "approved");
    await decideRecord("budget", budget.id, "closed", { spent: "4000.10" });
    const totals = (await ok(`${gov}/principal/budget/report`, leader))[0];
    assert.equal(Number(totals.allocated), 5000.25);
    assert.equal(Number(totals.spent), 4000.10);

    const evidence = await createRecord("accreditation", { departmentId, framework: "Institutional review",
      criterion: "Faculty resources", reference: "Annual report page 12" });
    await decideRecord("accreditation", evidence.id, "verified");
    const accreditation = (await ok(`${gov}/principal/accreditation/report`, leader))[0];
    assert.equal(accreditation.verified, 1);
    assert.equal(accreditation.pending, 0);
    assert.equal(accreditation.verifiedPercent, 100);
    assert.deepEqual(await ok(`${gov}/principal/accreditation/report?from=2099-01-01`, leader), []);
    const expiring = await createRecord("accreditation", { departmentId, framework: "Institutional review", criterion: "Faculty resources",
      reference: "Licence", expiresOn: new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date()),
    });
    const expired = await createRecord("accreditation", { departmentId, framework: "Institutional review", criterion: "Faculty resources",
      reference: "Historical approval", expiresOn: "2001-01-01",
    });
    for (const id of [expiring.id, expired.id]) await decideRecord("accreditation", id, "verified");
    const [expiryReport] = await ok(`${gov}/principal/accreditation/report`, leader);
    assert.equal(expiryReport.expired, 1);
    assert.equal(expiryReport.expiringSoon, 1);

    const targetInput = { departmentId, framework: "Institutional review", criterion: "Faculty resources", targetCount: 4 };
    await createRecord("accreditation_target", targetInput);
    assert.equal((await request(`${gov}/admin/accreditation_target`, { ...auth, ...action("POST", {
      title: "Duplicate target", details: "Duplicate target fixture", ...targetInput,
    }) })).status, 409);
    const [coverage] = await ok(`${gov}/principal/accreditation/report`, leader);
    assert.equal(coverage.targetCount, 4);
    assert.equal(coverage.targetCoverage, 50);
    assert.deepEqual(await ok(`${gov}/admin/accreditation/report`, otherAuth), []);
    const scoreInput = { departmentId, framework: "Synthetic framework", rubricVersion: "2026.1",
      cycle: "2026–27", criterion: "Criteria A", possible: "20", awarded: "16.5", reference: "Reviewed evidence record" };
    const score = await createRecord("accreditation_score", scoreInput);
    const scoreReport = `${gov}/principal/accreditation_score/report`;
    assert.equal((await ok(scoreReport, leader))[0].percentage, null);
    assert.equal((await request(`${gov}/admin/accreditation_score/${score.id}`, { ...auth,
      ...action("PATCH", { state: "approved", note: "Self approval" }),
    })).status, 403);
    await decideRecord("accreditation_score", score.id, "approved");
    const [scores] = await ok(scoreReport, leader);
    assert.equal(scores.approvedCriteria, 1);
    assert.equal(scores.percentage, 82.5);
    assert.deepEqual(await ok(`${gov}/admin/accreditation_score/report`, otherAuth), []);
    const { sendCampusReminders } = require("../../modules/operations/services/campusReminders");
    await Promise.all([sendCampusReminders(), sendCampusReminders()]);
    assert.equal((await ok("/notifications?type=accreditation", auth)).unreadCount, 1);
    assert.equal((await ok("/notifications?type=accreditation", otherAuth)).unreadCount, 0);

    const job = await ok(`${base}/drives`, { ...worker, ...action("POST", { companyId: company.id,
      title: "Engineering Associate", details: "Full-time position", kind: "job", minYear: 1, deadline: "2099-05-22",
    }) }, 201);
    const jobApplication = await ok(`${base}/opportunities/${job.id}/apply`, { ...studentAuth, ...action("POST") }, 201);
    await ok(`${base}/applications/${jobApplication.id}`, { ...worker, ...action("PATCH", { action: "select" }) });
    const packagedOffer = pdfForm();
    packagedOffer.append("annualPackage", "480000");
    const jobOffer = `${extended}/applications/${jobApplication.id}/offer`;
    await ok(jobOffer, { ...worker, ...action("PUT", packagedOffer) });
    const studentJob = (await ok(`${base}/opportunities`, studentAuth)).items.find((row) => row.id === job.id).applications[0];
    await ok(jobOffer, { ...studentAuth, ...action("PATCH", { decision: "accepted", version: studentJob.offerUploadedAt }) });
    const analytics = (await ok(`${advanced}/placement-analytics`, worker))[0];
    assert.equal(analytics.acceptedJobCount, 1);
    assert.equal(analytics.reportedPackages, 1);
    assert.equal(Number(analytics.averagePackage), 480000);
    assert.equal(Number(analytics.highestPackage), 480000);
    assert.equal((await ok(`${advanced}/placement-analytics?from=2099-01-01`, worker))[0].acceptedJobCount, 0);
    assert.equal((await request(`${advanced}/placement-analytics?from=2099-01-02&through=2099-01-01`, worker)).status, 400);

    const shiftDays = ["2024-01-08", "2024-01-09", "2024-01-10"];
    await prisma.staffShift.createMany({ data: shiftDays.map((date) => ({
      id: id(), tenantId: a.id, userId: staff._id, day: new Date(date), startTime: "09:00", endTime: "17:00",
    })) });
    await prisma.staffAttendance.create({ data: { id: id(), tenantId: a.id, userId: staff._id, day: new Date(shiftDays[0]),
      checkedInAt: new Date("2024-01-08T03:30:00Z"), checkedOutAt: new Date("2024-01-08T11:30:00Z") } });
    await prisma.campusCase.create({ data: { id: id(), tenantId: a.id, requesterId: staff._id, kind: "leave", state: "approved",
      title: "Paid leave fixture", details: "For monthly proration", startDate: new Date(shiftDays[1]), endDate: new Date(shiftDays[1]) } });
    const calendarPath = `${base}/leave-calendar?month=2024-01`;
    assert.equal((await request(calendarPath, studentAuth)).status, 403);
    assert.equal((await ok(calendarPath, otherAuth)).items.length, 0);
    const january = (await ok(`${base}/leadership/principal/leave/calendar?month=2024-01`, leader)).items;
    assert.equal(january.length, 1);
    assert.equal(january[0].requester.name, staff.name);
    assert.equal(january[0].details, undefined);
    assert.equal((await ok(`${base}/leave-calendar?month=2024-02`, auth)).items.length, 0);
    const salary = { staffUserId: staff._id, month: "2024-01", useStructure: true, useAttendance: true, creditApprovedLeave: true,
      statutoryDeductions: [{ label: "Reviewed deduction", amount: "100.25", reference: "HR-APR-01" }] };
    const correction = `${extended}/attendance/correction`;
    const updatePunch = { userId: staff._id, date: shiftDays[0], checkedInAt: "2024-01-08T09:05:00+05:30",
      checkedOutAt: "2024-01-08T17:00:00+05:30", reason: "Matched attendance register" };
    assert.equal((await request(correction, { ...worker, ...action("PUT", updatePunch) })).status, 403);
    const corrected = await ok(correction, { ...auth, ...action("PUT", updatePunch) });
    assert.equal(corrected.checkedInAt, "2024-01-08T03:35:00.000Z");
    const rulePath = `/payroll/staff-structure/${staff._id}/statutory-rules`;
    const rule = { label: "Configured deduction", reference: "HR-RULE-01", fromMonth: "2024-01", throughMonth: "2024-03",
      type: "basic_percent", value: "1", ceiling: "50.00" };
    assert.equal((await request(rulePath, { ...worker, ...action("PUT", { rules: [rule] }) })).status, 403);
    assert.equal((await request(rulePath, { ...auth, ...action("PUT", { rules: [rule, rule] }) })).status, 400);
    await ok(rulePath, { ...auth, ...action("PUT", { rules: [rule, { ...rule, fromMonth: "2024-04", throughMonth: null }] }) });
    assert.equal((await request("/payroll/draft", { ...auth, ...action("PUT", {
      ...salary, useStatutoryRules: true, statutoryDeductions: [{ label: rule.label, amount: "1", reference: "DUPLICATE" }],
    }) })).status, 400);
    const finalDraft = await ok("/payroll/draft", { ...auth, ...action("PUT", { ...salary, useStatutoryRules: true }) });
    assert.deepEqual(finalDraft.calculation.attendance, { scheduledDays: 3, attendedDays: 1, creditedLeaveDays: 1, paidDays: 2 });
    assert.equal(finalDraft.netPay, "16633.09");
    await ok(`/payroll/${finalDraft.id}/publish`, { ...auth, ...action("POST") });
    const mine = (await ok("/payroll/mine", worker)).find((row) => row.id === finalDraft.id);
    assert.deepEqual(mine.calculation.statutory, [
      { label: "Reviewed deduction", amount: "100.25" }, { label: "Configured deduction", amount: "50.00" },
    ]);
    assert.equal((await request("/payroll/draft", { ...auth, ...action("PUT", { ...salary, month: "2099-05" }) })).status, 409);

    const filingRoute = "/payroll-filings";
    const filingBody = { scheme: "epf", period: "2024-01", dueOn: "2024-02-10", deductionLabels: [rule.label] };
    assert.equal((await request(filingRoute, { ...studentAuth, ...action("POST", filingBody) })).status, 403);
    assert.equal((await request(filingRoute, { ...otherAuth, ...action("POST", filingBody) })).status, 409);
    assert.equal((await request(filingRoute, { ...auth, ...action("POST", {
      ...filingBody, deductionLabels: [rule.label, "Unknown label"],
    }) })).status, 409);
    const filing = await ok(filingRoute, { ...auth, ...action("POST", filingBody) });
    const filingRegister = (await ok(filingRoute, auth)).items.find((entry) => entry.id === filing.id);
    assert.equal(filingRegister.snapshot, undefined);
    const reportPath = `${filingRoute}/${filing.id}/reconciliation.csv`;
    assert.match((await request(reportPath, auth)).data.toString(), /Configured deduction","50.00/);
    assert.equal((await request(reportPath, otherAuth)).status, 404);
    const ecrTemplatePath = `${filingRoute}/${filing.id}/ecr-template.xlsx`;
    assert.equal((await request(ecrTemplatePath, otherAuth)).status, 404);
    const templateResponse = await request(ecrTemplatePath, auth);
    assert.equal(templateResponse.status, 200);
    const ecrBook = XLSX.read(templateResponse.data);
    const ecrSheet = ecrBook.Sheets[ecrBook.SheetNames[0]];
    XLSX.utils.sheet_add_aoa(ecrSheet, [["100000000001", "Synthetic Employee", 1000, 900, 800, 700, 50, 60, 40, 0, 0]], { origin: "B2" });
    const ecrUpload = (version) => {
      const form = new FormData();
      form.append("version", version);
      form.append("file", new Blob([XLSX.write(ecrBook, { type: "buffer", bookType: "xlsx" })],
        { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" }), "ecr.xlsx");
      return form;
    };
    const ecrPath = `${filingRoute}/${filing.id}/ecr-file`;
    assert.equal((await request(ecrPath, { ...auth, ...action("POST", ecrUpload("stale")) })).status, 409);
    const ecr = await request(ecrPath, { ...auth, ...action("POST", ecrUpload(filingRegister.preparedAt)) });
    assert.equal(ecr.status, 200);
    assert.equal(ecr.data.toString(), "100000000001#~#Synthetic Employee#~#1000#~#900#~#800#~#700#~#50#~#60#~#40#~#0#~#0\r\n");
    XLSX.utils.sheet_add_aoa(ecrSheet, [[32]], { origin: "K2" });
    assert.equal((await request(ecrPath, { ...auth, ...action("POST", ecrUpload(filingRegister.preparedAt)) })).status, 400);
    const acceptancePath = `${filingRoute}/${filing.id}/acceptance`;
    const acceptance = { reference: "Synthetic acknowledgement", acceptedOn: "2024-02-08", version: filingRegister.preparedAt };
    assert.equal((await request(acceptancePath, { ...auth, ...action("PATCH", { ...acceptance, version: "stale" }) })).status, 409);
    await ok(acceptancePath, { ...auth, ...action("PATCH", acceptance) });
    assert.equal((await request(filingRoute, { ...auth, ...action("POST", filingBody) })).status, 409);

    const policyEndpoint = `${base}/leave-policies`;
    const requestDate = new Date(Date.now() + 30 * 86400000).toISOString().slice(0, 10);
    const requestThrough = new Date(Date.now() + 31 * 86400000).toISOString().slice(0, 10);
    const policyYear = Number(requestDate.slice(0, 4));
    const values = { code: "EARNED", name: "Earned leave", allowance: 8, carryLimit: 2.5,
      paid: true, unlimited: false, excludeWeekends: false };
    const previous = await ok(policyEndpoint, { ...auth, ...action("PUT", { ...values, year: policyYear - 1 }) });
    await prisma.campusCase.create({ data: { id: id(), tenantId: a.id, requesterId: staff._id, kind: "leave", state: "approved",
      title: "Prior year leave", details: "Carry test", startDate: new Date(`${policyYear - 1}-03-01`), endDate: new Date(`${policyYear - 1}-03-06`),
      leavePolicyId: previous.id, leaveUnits: 12,
    } });
    const current = await ok(policyEndpoint, { ...auth, ...action("PUT", { ...values, year: policyYear, allowance: 1 }) });
    const myBalance = async () => (await ok(`${base}/leave-balances/mine?year=${policyYear}`, worker))[0];
    assert.equal((await myBalance()).carried, 4);
    assert.equal((await myBalance()).available, 6);
    const applyLeave = (input) => ({ ...worker, ...action("POST", {
      kind: "leave", title: "Scheduled leave", details: "Annual leave workflow", startDate: requestDate, endDate: requestDate,
      leavePolicyId: current.id, ...input,
    }) });
    assert.equal((await request(`${base}/requests`, applyLeave({ leavePolicyId: undefined }))).status, 400);
    assert.equal((await request(policyEndpoint, { ...worker, ...action("PUT", { ...values, year: policyYear }) })).status, 403);
    const half = await ok(`${base}/requests`, applyLeave({ halfDay: true }), 201);
    assert.equal(half.leaveUnits, 1);
    assert.equal((await myBalance()).reserved, 1);
    await ok(`${leaveQueue}/${half.id}`, { ...leader, ...action("PATCH", { state: "approved" }) });
    assert.equal((await myBalance()).approved, 1);
    assert.equal((await request(policyEndpoint, { ...auth, ...action("PUT", { ...values, year: policyYear }) })).status, 409);
    await ok(`${base}/requests/${half.id}/withdraw`, { ...worker, ...action("POST") });
    assert.equal((await myBalance()).available, 6);
    if (requestDate.slice(0, 4) === requestThrough.slice(0, 4)) {
      assert.equal((await request(`${base}/requests`, applyLeave({ halfDay: true, endDate: requestThrough }))).status, 400);
    }

    const routedPolicy = await ok(policyEndpoint, { ...auth, ...action("PUT", {
      ...values, code: "DEPT", year: policyYear, approvalRoute: "hod_then_principal",
    }) });
    const routed = await ok(`${base}/requests`, { ...teacherAuth, ...action("POST", {
      kind: "leave", title: "Department leave", details: "Department endorsement fixture", startDate: requestDate,
      endDate: requestDate, leavePolicyId: routedPolicy.id,
    }) }, 201);
    const hodAuth = { tenant, token: activeHod.token };
    const hodQueue = `${base}/leadership/hod/leave`;
    assert.equal((await request(hodQueue, teacherAuth)).status, 403);
    assert.ok((await ok(hodQueue, hodAuth)).items.some(({ id }) => id === routed.id));
    assert.equal((await request(`${leaveQueue}/${routed.id}`, { ...leader, ...action("PATCH", { state: "approved" }) })).status, 409);
    await ok(`${hodQueue}/${routed.id}`, { ...hodAuth, ...action("PATCH", { state: "endorsed" }) });
    await ok(`${leaveQueue}/${routed.id}`, { ...leader, ...action("PATCH", { state: "approved" }) });
    assert.equal((await ok("/notifications?type=leave", teacherAuth)).unreadCount, 2);

    const overtimePath = `/payroll/overtime/${staff._id}`;
    const payMonth = "2024-02";
    await prisma.staffShift.createMany({ data: ["2024-02-07", "2024-02-08"].map((day) => ({
      id: id(), tenantId: a.id, userId: staff._id, day: new Date(day), startTime: "09:00", endTime: "17:00",
    })) });
    await prisma.staffAttendance.create({ data: { id: id(), tenantId: a.id, userId: staff._id, day: new Date("2024-02-07"),
      checkedInAt: new Date("2024-02-07T03:30:00Z"), checkedOutAt: new Date("2024-02-07T07:30:00Z"),
    } });
    const approved = { month: payMonth, approvedMinutes: 90, hourlyAmount: "100.00", reference: "OT-2024-02" };
    assert.equal((await request(overtimePath, { ...worker, ...action("PUT", approved) })).status, 403);
    assert.equal((await request(overtimePath, { ...auth, ...action("PUT", { ...approved, hourlyAmount: "0" }) })).status, 400);
    await ok(overtimePath, { ...auth, ...action("PUT", approved) });
    const hoursDraft = await ok("/payroll/draft", { ...auth, ...action("PUT", {
      staffUserId: staff._id, month: payMonth, useStructure: true, useAttendance: true,
      useOvertime: true, halfDayPercent: 50, fullDayPercent: 90,
    }) });
    assert.equal(hoursDraft.calculation.attendance.paidDays, 0.5);
    assert.equal(hoursDraft.calculation.overtime.amount, "150.00");
    assert.equal(hoursDraft.netPay, "6100");

    const reqJob = await createRecord("recruitment", { departmentId, openings: 1 });
    const registerPath = `/hiring/requisitions/${reqJob.id}/candidates`;
    const entrant = { name: "Test Hire", email: "test-hire@example.test", notes: "Application recorded by HR" };
    assert.equal((await request(registerPath, { ...auth, ...action("POST", entrant) })).status, 404);
    await decideRecord("recruitment", reqJob.id, "approved");
    const applicationLink = `/hiring/requisitions/${reqJob.id}/application-link`;
    const { token: applicationToken } = await ok(applicationLink, { ...auth, ...action("PUT", { enabled: true }) });
    const invite = { requisitionId: reqJob.id, token: applicationToken };
    const preview = await ok("/hiring/public/preview", { tenant, ...action("POST", invite) });
    assert.equal(preview.title, reqJob.title);
    assert.equal(preview.payload, undefined);
    const outside = { ...invite, name: "Applicant", email: "applicant@example.test", notes: "External applicant" };
    assert.equal((await request("/hiring/public/apply", { tenant: other, ...action("POST", outside) })).status, 404);
    await ok("/hiring/public/apply", { tenant, ...action("POST", outside) }, 202);
    await ok("/hiring/public/apply", { tenant, ...action("POST", outside) }, 202);
    assert.equal((await ok(registerPath, auth)).items.filter(({ email }) => email === outside.email).length, 1);
    await ok(applicationLink, { ...auth, ...action("PUT", { enabled: false }) });
    assert.equal((await request("/hiring/public/preview", { tenant, ...action("POST", invite) })).status, 404);
    const hired = await ok(registerPath, { ...auth, ...action("POST", entrant) }, 201);
    const secondHire = await ok(registerPath, { ...auth, ...action("POST", { ...entrant, email: "second-hire@example.test" }) }, 201);
    assert.equal((await request(registerPath, { ...auth, ...action("POST", entrant) })).status, 409);
    assert.equal((await ok(registerPath, otherAuth)).items.length, 0);
    const hirePath = `/hiring/candidates/${hired.id}`;
    const interview = { action: "interview", date: "2099-05-25T10:00:00+05:30", location: "Main office" };
    const offerInput = { action: "offer", date: "2099-05-28", salary: "42000.50", note: "Interview passed", terms: "Report to HR" };
    await ok(hirePath, { ...auth, ...action("PATCH", interview) });
    await ok(hirePath, { ...auth, ...action("PATCH", offerInput) });
    const alternate = `/hiring/candidates/${secondHire.id}`;
    await ok(alternate, { ...auth, ...action("PATCH", interview) });
    assert.equal((await request(alternate, { ...auth, ...action("PATCH", offerInput) })).status, 409);
    assert.match((await request(`${hirePath}/offer.pdf`, auth)).data.subarray(0, 10).toString(), /^%PDF-/);
    assert.equal((await request(`${hirePath}/offer.pdf`, otherAuth)).status, 404);
    await ok(hirePath, { ...auth, ...action("PATCH", { action: "accept", note: "Acceptance verified" }) });
    assert.equal(await ok(`${hirePath}/employee`, auth), null);
    const account = await ok("/users/staff", { ...auth, ...action("POST", { name: entrant.name, email: entrant.email, password }) }, 201);
    assert.equal((await ok(`${hirePath}/employee`, auth)).id, account._id);
    assert.equal((await request(`${hirePath}/hire`, { ...auth, ...action("POST", { employeeId: staff._id }) })).status, 404);
    await ok(`${hirePath}/hire`, { ...auth, ...action("POST", { employeeId: account._id }) });
    const newSession = { tenant, token: (await ok("/auth/login", { tenant, ...action("POST", { identifier: entrant.email, password }) })).token };
    assert.equal((await ok("/hiring/mine", newSession)).complete, false);
    assert.equal((await request(`${hirePath}/appointment.pdf`, worker)).status, 404);
    assert.match((await request(`${hirePath}/appointment.pdf`, newSession)).data.subarray(0, 10).toString(), /^%PDF-/);
    for (const key of ["identityVerified", "appointmentSigned", "orientationCompleted"]) {
      await ok(`${hirePath}/onboarding`, { ...auth, ...action("PATCH", { key, note: "Confirmed by HR" }) });
    }
    assert.equal((await ok("/hiring/mine", newSession)).complete, true);

    const exits = "/employment-exits";
    const todayIst = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date());
    {
    const terms = "/employment-terms";
    const employmentDate = (days) => new Date(Date.parse(todayIst) + days * 86400000).toISOString().slice(0, 10);
    const prepare = (input, session = auth) => ({ ...session, ...action("POST", {
      userId: account._id, reference: "Staging HR record", notes: "Internal notes for reviewers", ...input,
    }) });
    const appointment = { kind: "initial", startsOn: employmentDate(-30), endsOn: employmentDate(20), probationUntil: todayIst };
    assert.equal((await request(terms, prepare(appointment, otherAuth))).status, 404);
    assert.equal((await request(terms, prepare(appointment, newSession))).status, 403);
    const submitted = await Promise.all([request(terms, prepare(appointment)), request(terms, prepare(appointment))]);
    assert.deepEqual(submitted.map(({ status }) => status).sort(), [201, 409]);
    const initial = submitted.find(({ status }) => status === 201).data.data;
    const review = (id, decision = "approved", workspace = "principal", session = leader) => request(
      `${terms}/review/${workspace}/${id}`, { ...session, ...action("PATCH", { decision, note: "Independently checked" }) });
    assert.equal((await review(initial.id)).status, 403);
    await allow(reviewer, "employment_terms");
    assert.equal((await review(initial.id, "approved", "admin", otherAuth)).status, 404);
    assert.equal((await review(initial.id, "approved", "admin", auth)).status, 403);
    assert.equal((await ok(`${terms}/mine`, newSession)).items.length, 0);
    assert.equal((await review(initial.id)).status, 200);
    assert.equal((await review(initial.id)).status, 409);
    const mine = (await ok(`${terms}/mine`, newSession)).items;
    assert.equal(mine[0].id, initial.id);
    assert.equal(mine[0].notes, undefined);
    assert.equal((await ok(`${terms}/mine`, worker)).items.length, 0);
    assert.equal((await ok("/notifications", newSession)).unreadCount, 1);
    assert.deepEqual((await ok(`${terms}/due`, auth)).items.map(({ kind }) => kind), ["probation", "contract"]);
    assert.equal((await ok(`${terms}/due`, otherAuth)).items.length, 0);
    const renewal = { kind: "renewal", previousId: initial.id, startsOn: employmentDate(21), endsOn: employmentDate(120) };
    assert.equal((await request(terms, prepare(renewal))).status, 409);
    const probation = { kind: "probation", previousId: initial.id };
    assert.equal((await request(terms, prepare({ ...probation, outcome: "extended", probationUntil: employmentDate(21) }))).status, 400);
    const extension = await ok(terms, prepare({ ...probation, outcome: "extended", probationUntil: employmentDate(7) }), 201);
    assert.equal((await review(extension.id)).status, 200);
    assert.equal((await ok(`${terms}/due`, auth)).items[0].due.slice(0, 10), employmentDate(7));
    const confirmation = await ok(terms, prepare({ ...probation, outcome: "confirmed" }), 201);
    assert.equal((await review(confirmation.id)).status, 200);
    assert.equal((await request(terms, prepare({ ...renewal, startsOn: employmentDate(20) }))).status, 400);
    const firstRenewal = await ok(terms, prepare(renewal), 201);
    assert.equal((await review(firstRenewal.id, "returned")).status, 200);
    const finalRenewal = await ok(terms, prepare(renewal), 201);
    assert.equal((await review(finalRenewal.id)).status, 200);
    assert.equal((await ok(`${terms}/mine`, newSession)).items.length, 4);
    assert.equal((await ok(`${terms}/due`, auth)).items.length, 0);
    assert.equal((await request(terms, prepare(renewal))).status, 409);
    }
    const resignation = { lastWorkingDay: todayIst, reason: "Employee-requested exit" };
    const oldExit = await ok(`${exits}/mine`, { ...worker, ...action("POST", resignation) }, 201);
    await ok(`${exits}/mine/${oldExit.id}/withdraw`, { ...worker, ...action("POST") });
    const exit = await ok(`${exits}/mine`, { ...worker, ...action("POST", resignation) }, 201);
    assert.equal((await request(`${exits}/mine`, { ...worker, ...action("POST", resignation) })).status, 409);
    const clearance = `${exits}/${exit.id}/clearance`;
    assert.equal((await request(clearance, { ...otherAuth, ...action("PATCH", { action: "accept", note: "Foreign decision" }) })).status, 404);
    await ok(clearance, { ...auth, ...action("PATCH", { action: "accept", note: "Accepted resignation" }) });
    const exitAsset = await ok(`${extended}/assets`, { ...auth, ...action("POST", { code: "EXIT-1", name: "Exit laptop", location: "Store" }) }, 201);
    await ok(`${extended}/assets/${exitAsset.id}`, { ...auth, ...action("PATCH", { action: "assign", holderId: staff._id }) });
    assert.equal((await request(clearance, { ...auth, ...action("PATCH", { action: "clear", note: "Assets checked" }) })).status, 409);
    await ok(`${extended}/assets/${exitAsset.id}`, { ...auth, ...action("PATCH", { action: "return", location: "IT Office" }) });
    await ok(clearance, { ...auth, ...action("PATCH", { action: "clear", note: "Assets returned" }) });
    const settlement = `${exits}/${exit.id}/settlement`;
    const draftExit = { components: { outstandingSalary: "12000.25", leaveEncashment: "300.25", noticeDeduction: "100.10" }, note: "Reviewed expense records" };
    await ok(settlement, { ...auth, ...action("PUT", { ...draftExit,
      gratuity: { wages: "26000.00", years: "5", cap: "70000", reference: "Reviewed monthly-rated basis" },
    }) });
    await allow(reviewer, "settlements");
    const approvalPath = `${exits}/review/principal`;
    const draft = (await ok(approvalPath, leader)).items.find((row) => row.id === exit.id);
    assert.equal(draft.net, "82200.4");
    assert.equal(draft.components.gratuityBasis.amount, "70000.00");
    const decision = { decision: "approved", version: draft.version, note: "Independently verified" };
    assert.equal((await request(`${exits}/review/admin/${exit.id}`, { ...auth, ...action("PATCH", decision) })).status, 403);
    await ok(settlement, { ...auth, ...action("PUT", draftExit) });
    assert.equal((await request(`${approvalPath}/${exit.id}`, { ...leader, ...action("PATCH", decision) })).status, 409);
    const updated = (await ok(approvalPath, leader)).items.find((row) => row.id === exit.id);
    await ok(`${approvalPath}/${exit.id}`, { ...leader, ...action("PATCH", { ...decision, version: updated.version }) });
    const close = `${exits}/${exit.id}/close`;
    assert.equal((await request(close, { ...auth, ...action("POST", { confirmed: true, amount: "1", paymentReference: "wrong" }) })).status, 409);
    await ok(close, { ...auth, ...action("POST", { confirmed: true, amount: "12200.40", paymentReference: "UTR-EXIT" }) });
    const statement = `${exits}/${exit.id}/statement.pdf`;
    assert.match((await request(statement, worker)).data.subarray(0, 10).toString(), /^%PDF-/);
    assert.equal((await request(statement, otherAuth)).status, 404);
    await ok(`${exits}/${exit.id}/deactivate`, { ...auth, ...action("POST", { confirmed: true }) });
    assert.equal((await request(`${base}/maintenance`, worker)).status, 401);
  });

  await t.test("staff bulk import previews privately and enforces tenant and plan boundaries", async () => {
    const path = "/staff-access/staff";
    const template = await request(`${path}/template/xlsx`, auth);
    assert.equal(template.status, 200);
    assert.equal(XLSX.read(template.data, { type: "buffer" }).SheetNames[0], "Staff");
    const templateCsv = await request(`${path}/template/csv`, auth);
    const headers = templateCsv.data.toString("utf8").trim();
    const input = () => {
      const form = new FormData();
      form.append("file", new Blob([
        headers + "\nBulk Faculty,bulk-faculty@example.test,bulk-staff-password,faculty," +
        department.code + ",BF-120,,Lecturer\nBulk Staff,bulk-office@example.test,bulk-staff-password,staff,,,,\n" +
        "Duplicate,bulk-office@example.test,bulk-staff-password,staff,,,,\nUnauthorized,bulk-unauthorized@example.test,bulk-staff-password,admin,,,,\n",
      ], { type: "text/csv" }), "staff.csv");
      return { method: "POST", body: form };
    };
    const preview = await ok(`${path}/bulk/preview`, { ...auth, ...input() });
    assert.equal(preview.valid, 2);
    assert.doesNotMatch(JSON.stringify(preview), /bulk-staff-password/);
    assert.equal(await prisma.user.count({ where: { tenantId: a.id, email: "bulk-office@example.test" } }), 0);
    assert.equal((await request(`${path}/bulk/import`, { ...studentAuth, ...input() })).status, 403);
    const imported = await ok(`${path}/bulk/import`, { ...auth, ...input() });
    assert.equal(imported.imported, 2);
    assert.equal((await ok(`${path}/bulk/import`, { ...auth, ...input() })).imported, 0);
    assert.equal((await ok(`${path}/bulk/preview`, { ...otherAuth, ...input() })).valid, 2);
    const importedFaculty = await prisma.faculty.findFirstOrThrow({ where: { tenantId: a.id, employeeId: "BF-120" }, include: { user: true } });
    assert.equal(importedFaculty.designation, "Lecturer");
    assert.equal(importedFaculty.departmentId, department.id);
    assert.notEqual(importedFaculty.user.password, "bulk-staff-password");
    assert.equal(await bcrypt.compare("bulk-staff-password", importedFaculty.user.password), false);
    assert.ok(importedFaculty.user.resetTokenHash, "import creates an invitation");
    const facultyCount = await prisma.faculty.count({ where: { tenantId: a.id } });
    const current = await prisma.tenant.findUnique({ where: { id: a.id }, select: { limitOverrides: true } });
    try {
      await prisma.tenant.update({ where: { id: a.id }, data: { limitOverrides: { ...current.limitOverrides, faculty: facultyCount } } });
      const form = new FormData();
      form.append("file", new Blob([headers + "\nOver Limit,over-limit@example.test,bulk-staff-password,faculty," + department.code + ",OVER-1,,\n"],
        { type: "text/csv" }), "staff.csv");
      const capped = await ok(`${path}/bulk/import`, { ...auth, method: "POST", body: form });
      assert.equal(capped.imported, 0);
      assert.match(capped.rows[0].error, /faculty limit/);
    } finally {
      await prisma.tenant.update({ where: { id: a.id }, data: { limitOverrides: current.limitOverrides || {} } });
    }
  });

  await t.test("library renewals are audited, stale-safe, tenant scoped, and visible to borrowers", async () => {
    const future = (days) => new Date(Date.now() + days * 86400000).toISOString().slice(0, 10);
    const loan = await ok("/library/issues", { ...auth, method: "POST", body: {
      bookId: book._id, studentId: student.id, dueDate: future(4),
    } }, 201);
    const path = `/library/issues/${loan._id}`;
    const renewal = { method: "PUT", body: { expectedDueDate: future(4), dueDate: future(9), reason: "Coursework extension" } };
    assert.equal((await request(`${path}/renew`, { ...studentAuth, ...renewal })).status, 403);
    assert.equal((await request(`${path}/renew`, { ...otherAuth, ...renewal })).status, 404);
    const attempts = await Promise.all([request(`${path}/renew`, { ...auth, ...renewal }), request(`${path}/renew`, { ...auth, ...renewal })]);
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
    assert.equal((await ok("/library/issues/mine", studentAuth)).find(({ _id }) => _id === loan._id).dueDate.slice(0, 10), future(9));
    assert.equal(await prisma.auditLog.count({ where: { tenantId: a.id, entityId: loan._id, action: { startsWith: "Renewed loan" } } }), 1);
    assert.equal((await ok("/library/books", auth)).find(({ _id }) => _id === book._id).availableCopies, 0);
    const report = await request("/library/issues/export?status=issued", auth);
    assert.match(report.data.toString("utf8"), /Data Structures/);
    assert.doesNotMatch((await request("/library/issues/export?status=issued", otherAuth)).data.toString("utf8"), /Data Structures/);
    await ok(`${path}/return`, { ...auth, method: "PUT" });
    assert.equal((await request(`${path}/renew`, { ...auth, ...renewal })).status, 409);
  });

  await t.test("teaching records use assigned classes and independent departmental review", async () => {
    const path = "/teaching-records";
    const teacherAuth = { tenant, token: (await ok("/auth/login", { tenant, method: "POST",
      body: { identifier: "teacher@example.test", password } })).token };
    const hodAuth = { tenant, token: activeHod.token };
    const [assignment] = await ok("/faculty-assignments/mine", teacherAuth);
    const [foreignAssignment] = await prisma.facultyAssignment.findMany({ where: { tenantId: b.id } });
    const body = { kind: "lesson_plan", assignmentId: assignment._id, title: "Sorting algorithms", details: "Compare insertion sort and merge sort.", date: "2026-01-12" };
    const post = (payload) => ({ ...teacherAuth, method: "POST", body: payload });
    assert.equal((await request(path, post({ ...body, assignmentId: foreignAssignment.id }))).status, 404);
    assert.equal((await request(path, { ...studentAuth, method: "POST", body })).status, 403);
    const created = await ok(path, post(body), 201);
    assert.equal((await ok(path, otherAuth)).items.length, 0);
    assert.equal((await ok(path, hodAuth)).items[0].id, created.id);
    const review = `${path}/${created.id}/review`;
    const expectedUpdatedAt = created.updatedAt;
    const change = (identity, payload) => ({ ...identity, method: "PATCH", body: payload });
    const approve = { expectedUpdatedAt, decision: "approved" };
    assert.equal((await request(review, change(teacherAuth, approve))).status, 403);
    assert.equal((await request(review, change(otherAuth, approve))).status, 404);
    assert.equal((await request(review, change(hodAuth, { expectedUpdatedAt, decision: "returned" }))).status, 400);
    await ok(review, change(hodAuth, { expectedUpdatedAt, decision: "returned", note: "Include learning objectives." }));
    const returned = (await ok(`${path}?state=returned`, teacherAuth)).items[0];
    assert.equal(returned.decisionNote, "Include learning objectives.");
    await ok(`${path}/${created.id}/resubmit`, change(teacherAuth, {
      expectedUpdatedAt: returned.updatedAt, date: body.date, title: body.title, details: "Students will compare runtime on three inputs.",
    }));
    const submitted = (await ok(`${path}?state=submitted`, hodAuth)).items[0];
    assert.equal((await request(review, change(hodAuth, approve))).status, 409);
    await ok(review, change(hodAuth, { ...approve, expectedUpdatedAt: submitted.updatedAt }));
    assert.equal((await ok(`${path}?state=approved`, teacherAuth)).items[0].id, created.id);
    assert.equal(await prisma.notification.count({ where: { tenantId: a.id, userId: created.ownerId, link: "/faculty/teaching-records" } }), 2);
    await ok(path, post({ ...body, kind: "teaching_diary", title: "Covered sorting" }), 201);
    assert.equal((await request(path, post({ ...body, kind: "syllabus_progress", percentage: 101 }))).status, 400);
    await ok(path, post({ ...body, kind: "syllabus_progress", percentage: 65 }), 201);
    assert.equal((await ok(`${path}?kind=syllabus_progress`, hodAuth)).items[0].payload.percentage, 65);
  });

  const archive = new Client({ connectionString: process.env.DATABASE_URL });
  await archive.connect();
  try {
    const file = (name) => readFile(resolve(__dirname, "../../../database/postgres", name), "utf8");
    await archive.query(await file("002_historical_import_archive.sql"));
    const importedHostel = id();
    const importedRoom = id();
    const importedResult = id();
    const importedOperator = id();
    const importedEvent = `event_${id()}`;
    const archivedAccount = id();
    const archivedHead = id();
    const archivedPayment = id();
    const historicalCollege = id();
    const historicalUser = id();
    const fixtures = [
      ["Tenant", historicalCollege, null, { name: "Historical college", slug: `historical-${historicalCollege}` }],
      ["User", historicalUser, historicalCollege, {
        name: "Historical admin", email: "admin@example.test", role: "admin", password: operator.password,
      }],
      ["Hostel", importedHostel, b.id, { name: "Archived Hostel", type: "Girls", rooms: [
        { _id: importedRoom, roomNumber: "LA1", capacity: 2, occupants: [foreign.students[0].id] },
      ] }],
      ["MidResult", importedResult, b.id, { student: foreign.students[0].id, subject: foreign.subject.id,
        semester: 1, examType: "Mid 1", maxMarks: 30, marks: 20, grade: "B" }],
      ["PlatformAdmin", importedOperator, null, { name: "Archived Operator",
        email: `legacy-${importedOperator}@example.test`, password: operator.password }],
      ["BillingEvent", id(), null, { eventId: importedEvent, type: "subscription.charged" }],
      ["StudentFeeAccount", archivedAccount, b.id, { student: foreign.students[0].id, academicYear: "2025-26",
        totalAmount: 200, paidAmount: 50, heads: [{ _id: archivedHead, category: "college", label: "Tuition", amount: 200, paid: 50 }] }],
      ["Payment", archivedPayment, b.id, { student: foreign.students[0].id, account: archivedAccount,
        headId: archivedHead, category: "college", feeHeadLabel: "Tuition", amount: 50, balanceAfter: 150,
        receiptNumber: `LEGACY-${archivedPayment}`, academicYear: "2025-26", collectedBy: (await prisma.user.findFirst({ where: { tenantId: b.id, role: "admin" }, select: { id: true } })).id }],
    ];
    for (const fixture of fixtures) {
      await archive.query("INSERT INTO historical_import_records (source_model, source_id, tenant_id, payload) VALUES ($1, $2, $3, $4)", fixture);
    }
    const core = await file("002a_backfill_core.sql");
    await archive.query(core);
    await archive.query(core);
    const historical = await prisma.user.findUnique({ where: { id: historicalUser } });
    assert.equal(historical.tenantId, historicalCollege);
    assert.equal(historical.password, operator.password);
    const backfill = await file("004_backfill_campus_and_control_plane.sql");
    await archive.query(backfill);
    await archive.query(backfill);
    const backfillPhase16 = await file("005_backfill_documents_years_activity.sql");
    await archive.query(backfillPhase16);
    await archive.query(backfillPhase16);
    const finalBackfill = await file("006_backfill_teaching_fees_assessments.sql");
    await archive.query(finalBackfill);
    await archive.query(finalBackfill);
    assert.equal(await prisma.hostelOccupancy.count({ where: { tenantId: b.id, roomId: importedRoom } }), 1);
    assert.equal((await prisma.midResult.findUnique({ where: { id: importedResult } })).status, "published");
    assert.equal((await prisma.platformAdmin.findUnique({ where: { id: importedOperator } })).password, operator.password);
    assert.equal((await prisma.billingEvent.findUnique({ where: { eventId: importedEvent } })).tenantId, null);
    const payment = await prisma.payment.findUnique({ where: { id: archivedPayment } });
    assert.equal(payment.headId, archivedHead);
    await archive.query(await file("007_reconcile_cutover.sql"));
    assert.equal(Number(payment.amount), 50);
    assert.equal(Number((await prisma.studentFeeAccount.findUnique({ where: { id: archivedAccount } })).paidAmount), 50);
  } finally {
    await archive.end();
  }

  await t.test("library bulk import previews rows without writes and revalidates existing catalog entries", async () => {
    const route = "/library/books/bulk";
    const csv = "BookTitle,Author,ISBN,Category,ShelfLocation,TotalCopies\r\nBulk Library Fixture,Writer,9780000000001,Engineering,Shelf A,3\r\nInvalid Copies,,,,,0\r\n";
    const upload = (text = csv, name = "books.csv", type = "text/csv") => {
      const form = new FormData();
      form.append("file", new Blob([text], { type }), name);
      return form;
    };
    const template = await request("/library/books/template/xlsx", auth);
    assert.equal(template.status, 200);
    assert.equal((await request(`${route}/preview`, { ...studentAuth, method: "POST", body: upload() })).status, 403);
    const review = await ok(`${route}/preview`, { ...auth, method: "POST", body: upload() });
    assert.equal(review.valid, 1);
    assert.equal(review.rows[1].line, 3);
    assert.ok(review.rows[1].error);
    assert.equal((await ok("/library/books?search=Bulk+Library+Fixture", auth)).length, 0);
    const result = await ok(`${route}/import`, { ...auth, method: "POST", body: upload() });
    assert.equal(result.imported, 1);
    const [book] = await ok("/library/books?search=Bulk+Library+Fixture", auth);
    assert.equal(book.availableCopies, 3);
    assert.equal((await ok(`${route}/import`, { ...auth, method: "POST", body: upload() })).imported, 0);
    assert.equal((await ok("/library/books?search=Bulk+Library+Fixture", otherAuth)).length, 0);
    const wb = XLSX.read(template.data);
    XLSX.utils.sheet_add_aoa(wb.Sheets[wb.SheetNames[0]], [["Excel library fixture", "Author", "", "", "", 2]], {origin: "A2"});
    const excel = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
    const excelMime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
    assert.equal((await ok(`${route}/import`, { ...auth, method: "POST", body: upload(excel, "books.xlsx", excelMime) })).imported, 1);
  });

  await t.test("staff directory filters and timetable conflicts remain tenant and department scoped", async () => {
    const directory = await ok("/staff-access/staff?type=teaching&status=active&search=T1", auth);
    assert.ok(directory.staff.some((employee) => employee.id === faculty.userId && employee.faculty.employeeId === "T1"));
    assert.ok(directory.staff.every((employee) => ["hod", "faculty"].includes(employee.role)));
    assert.ok((await ok("/staff-access/staff?type=non_teaching", auth)).staff.every((employee) => ["staff", "accountant"].includes(employee.role)));
    assert.equal((await request("/staff-access/staff?type=invalid", auth)).status, 400);

    const endpoint = "/timetable";
    const hodSession = { tenant, token: activeHod.token };
    const lesson = { branch: classroom.branch.id, year: 1, semester: 1, section: "A", day: "Saturday",
      periodNumber: 1, startTime: "09:00", endTime: "09:50", subject: classroom.subject.id, faculty: faculty.id, room: "Lab 21" };
    const save = (values, session = auth) => request(endpoint, { ...session, method: "POST", body: { ...lesson, ...values } });
    assert.equal((await save({})).status, 201);
    assert.equal((await save({ periodNumber: 2, startTime: "09:30", endTime: "10:10" })).status, 409);
    assert.match((await save({ section: "B", startTime: "09:30" })).data.message, /faculty/i);
    assert.equal((await save({ section: "B", startTime: "09:50", endTime: "10:30" })).status, 201);
    assert.equal((await save({ endTime: "09:40" })).status, 201);
    const differentDepartment = await prisma.department.create({ data: { id: id(), tenantId: a.id, code: "TEST", name: "Test department" } });
    const otherBranch = await prisma.branch.create({ data: { id: id(), tenantId: a.id, code: "TEST", name: "Test branch", departmentId: differentDepartment.id } });
    const source = await prisma.user.findFirstOrThrow({ where: { tenantId: a.id, id: faculty.userId }, select: { password: true } });
    const otherUser = await prisma.user.create({ data: { id: id(), tenantId: a.id, name: "Test lecturer",
      role: "faculty", email: "timetable-other@example.test", password: source.password } });
    const otherFaculty = await prisma.faculty.create({ data: { id: id(), tenantId: a.id, userId: otherUser.id,
      departmentId: differentDepartment.id, employeeId: "TT-020" } });
    const otherSubject = await prisma.subject.create({ data: { id: id(), tenantId: a.id, subjectName: "Test subject", subjectCode: "TT",
      branchId: otherBranch.id, departmentId: differentDepartment.id, year: 1, semester: 1 } });
    const otherLesson = { branch: otherBranch.id, subject: otherSubject.id, faculty: otherFaculty.id };
    assert.match((await save({ ...otherLesson, room: "lab 21" })).data.message, /room/i);
    assert.equal((await save({ ...otherLesson, room: "Lab 22" }, hodSession)).status, 403);
    assert.equal((await save({ ...otherLesson, room: "Lab 22" })).status, 201);
    assert.ok((await ok(endpoint, auth)).some(({ branchId }) => branchId === otherBranch.id));
    assert.ok((await ok(endpoint, hodSession)).every(({ branchId }) => branchId === classroom.branch.id));
  });

  await t.test("timetable drafts are private, revision-checked and published atomically", async () => {
    const filters = new URLSearchParams({ branch: classroom.branch.id, year: 1, semester: 1, section: "A" });
    const draftUrl = `/timetable/draft?${filters}`;
    const publishUrl = `/timetable/draft/publish?${filters}`;
    const hodAuth = { tenant, token: activeHod.token };
    assert.equal((await request(draftUrl, studentAuth)).status, 403);
    assert.equal((await request(draftUrl, otherAuth)).status, 404);
    const foreignDept = await prisma.branch.findFirstOrThrow({ where: { tenantId: a.id, code: "TEST" } });
    const forbidden = new URLSearchParams(filters);
    forbidden.set("branch", foreignDept.id);
    assert.equal((await request(`/timetable/draft?${forbidden}`, hodAuth)).status, 403);
    const baseline = await ok(draftUrl, hodAuth);
    const original = baseline.slots[0];
    assert.equal(original.room, "Lab 21");
    const save = (current, slots) => ({ ...hodAuth, method: "PUT", body: {
      revision: current.revision, baseToken: current.baseToken, slots,
    } });
    const changed = { ...original, room: "Private draft room" };
    const saved = await ok(draftUrl, save(baseline, [changed]));
    assert.equal((await request(draftUrl, save(baseline, [changed]))).status, 409);
    assert.equal((await ok("/timetable/mine", studentAuth))[0].room, "Lab 21");
    const publish = (revision) => ({ ...hodAuth, method: "POST", body: { revision } });
    const clash = await ok(draftUrl, save({ ...baseline, revision: saved.revision }, [{ ...changed, room: "lab 22" }]));
    assert.equal((await request(publishUrl, publish(clash.revision))).status, 409);
    assert.equal((await ok("/timetable/mine", studentAuth))[0].room, "Lab 21");
    const fixed = await ok(draftUrl, save({ ...baseline, revision: clash.revision }, [changed]));
    const attempts = await Promise.all([request(publishUrl, publish(fixed.revision)), request(publishUrl, publish(fixed.revision))]);
    assert.deepEqual(attempts.map(({ status }) => status).sort(), [200, 409]);
    const [live] = await ok("/timetable/mine", studentAuth);
    assert.equal(live.room, "Private draft room");
    assert.equal(live._id, original.id);
    const history = await ok(`/timetable/publications?${filters}`, hodAuth);
    assert.equal(history.items.length, 1);
    assert.equal(history.items[0].slots[0].room, "Private draft room");
    const newBaseline = await ok(draftUrl, hodAuth);
    const emptyDraft = await ok(draftUrl, save(newBaseline, []));
    await ok("/timetable", { ...auth, method: "POST", body: {
      ...Object.fromEntries(filters), ...changed, subject: changed.subjectId, faculty: changed.facultyId, room: "Direct update",
    } }, 201);
    assert.equal((await request(publishUrl, publish(emptyDraft.revision))).status, 409);
    await ok(draftUrl, { ...hodAuth, method: "DELETE", body: { revision: emptyDraft.revision } });
    assert.equal((await ok("/timetable/mine", studentAuth))[0].room, "Direct update");
  });

  await t.test("library reservations enforce borrower privacy and hold available copies in queue order", async () => {
    const books = "/library/books";
    const queues = "/library/reservations";
    const title = await ok(books, { ...auth, method: "POST", body: { title: "Reserved Algorithms", totalCopies: 1 } }, 201);
    const second = classroom.students[1];
    const secondAuth = { tenant, token: (await ok("/auth/login", { tenant, method: "POST",
      body: { identifier: second.rollNumber, password } })).token };
    const reserve = (session) => ({ ...session, method: "POST", body: { bookId: title._id } });
    const earlier = await ok(queues, reserve(studentAuth), 201);
    const duplicate = await ok(queues, reserve(studentAuth), 201);
    assert.equal(duplicate.id, earlier.id);
    const later = await ok(queues, reserve(secondAuth), 201);
    assert.notEqual(later.id, earlier.id);
    assert.equal((await request(queues, studentAuth)).status, 403);
    assert.deepEqual((await ok(`${queues}/mine`, secondAuth)).items.map(({ id }) => id), [later.id]);
    assert.equal((await request(`${queues}/mine/${earlier.id}/cancel`, { ...secondAuth, method: "PATCH" })).status, 404);
    assert.equal((await request(`${queues}/${earlier.id}/cancel`, { ...otherAuth, method: "PATCH" })).status, 404);
    const issue = (studentId) => ({ ...auth, method: "POST", body: { bookId: title._id, studentId } });
    assert.equal((await request("/library/issues", issue(second.id))).status, 409);
    const firstLoan = await ok("/library/issues", issue(student.id), 201);
    assert.equal((await ok(`${queues}/mine`, studentAuth)).items[0].status, "fulfilled");
    assert.equal((await request(queues, reserve(studentAuth))).status, 409);
    await ok(`/library/issues/${firstLoan._id}/return`, { ...auth, method: "PUT" });
    const secondLoan = await ok("/library/issues", issue(second.id), 201);
    assert.ok(secondLoan._id);
    assert.equal((await ok(`${queues}/mine`, secondAuth)).items[0].status, "fulfilled");
    assert.equal((await ok(queues, auth)).items.length, 0);
  });

  await t.test("academic duties scope mentor and lab assignments to department and account", async () => {
    const path = "/academic-duties";
    const hodAuth = { tenant, token: activeHod.token };
    const teacherAuth = { tenant, token: (await ok("/auth/login", { tenant, method: "POST",
      body: { identifier: "teacher@example.test", password } })).token };
    const otherFaculty = await prisma.faculty.findFirstOrThrow({ where: { tenantId: a.id, employeeId: "TT-020" } });
    const mentor = { kind: "mentor", studentId: student.id, facultyId: faculty.id, instruction: "Review academic progress privately." };
    const create = (body, session = hodAuth) => ({ ...session, method: "POST", body });
    assert.equal((await request(path, create(mentor, studentAuth))).status, 403);
    assert.equal((await request(path, create({ ...mentor, facultyId: otherFaculty.id }))).status, 404);
    assert.equal((await request(path, create({ ...mentor, studentId: foreign.students[0].id }))).status, 404);
    assert.equal((await request(path, create(mentor, otherAuth))).status, 404);
    const assigned = await ok(path, create(mentor), 201);
    assert.equal((await request(path, create(mentor))).status, 409);
    assert.equal((await ok(path, studentAuth)).items[0].id, assigned.id);
    assert.equal((await ok(path, studentAuth)).items[0].instruction, undefined);
    assert.equal((await ok(path, teacherAuth)).items[0].instruction, mentor.instruction);
    assert.equal((await ok(path, otherAuth)).items.length, 0);
    const lab = { kind: "lab", facultyId: faculty.id, label: "Systems  Lab" };
    const labDuty = await ok(path, create(lab), 201);
    assert.equal((await request(path, create({ ...lab, label: "systems lab" }))).status, 409);
    assert.equal((await ok(path, studentAuth)).items.some(({ id }) => id === labDuty.id), false);
    const end = { ...hodAuth, method: "PATCH", body: { reason: "Faculty rotation" } };
    assert.equal((await request(`${path}/${assigned.id}/end`, { ...end, ...otherAuth })).status, 404);
    await ok(`${path}/${assigned.id}/end`, end);
    assert.equal((await ok(path, studentAuth)).items.length, 0);
    assert.equal((await ok(`${path}?state=all`, hodAuth)).items.length, 2);
    await ok(path, create(mentor), 201);
  });

  await t.test("scheduled timetable waits for its time, supports cancellation and publishes once", async () => {
    const filter = new URLSearchParams({ branch: classroom.branch.id, year: 1, semester: 1, section: "A" });
    const draft = `/timetable/draft?${filter}`;
    const schedule = `/timetable/draft/schedule?${filter}`;
    const baseline = await ok(draft, auth);
    const slots = baseline.slots.map((slot) => ({ ...slot, room: "Scheduled room" }));
    const saved = await ok(draft, { ...auth, method: "PUT", body: {
      revision: baseline.revision, baseToken: baseline.baseToken, slots,
    } });
    const due = new Date(Date.now() + 300000);
    const put = (revision) => ({ ...auth, method: "PUT", body: { revision, scheduledAt: due.toISOString() } });
    const scheduled = await ok(schedule, put(saved.revision));
    assert.equal((await request(schedule, put(saved.revision))).status, 409);
    const { publishDue } = require("../../modules/academics/services/timetableDrafts");
    await publishDue(new Date(due.getTime() - 1));
    assert.notEqual((await ok("/timetable/mine", studentAuth))[0].room, "Scheduled room");
    await ok(schedule, { ...auth, method: "DELETE", body: { revision: scheduled.revision } });
    const reloaded = await ok(draft, auth);
    assert.equal(reloaded.scheduledAt, null);
    await ok(schedule, put(reloaded.revision));
    await Promise.all([publishDue(due), publishDue(due)]);
    assert.equal((await ok("/timetable/mine", studentAuth))[0].room, "Scheduled room");
    assert.equal((await ok(draft, auth)).revision, null);
  });

  await t.test("library barcodes track damage and lost loans and fines settle once", async () => {
    const newBook = await ok("/library/books", { ...auth, method: "POST", body: { title: "Copy-tracked fixture", totalCopies: 2 } }, 201);
    const bookId = newBook._id;
    const path = `/library/books/${bookId}/copies`;
    const register = (barcodes) => ({ ...auth, method: "POST", body: { barcodes } });
    assert.equal((await request(path, register(["LAB-101"]))).status, 400);
    await ok(path, register(["lab-101", "lab-102"]), 201);
    assert.equal((await request(path, register(["LAB-101"]))).status, 409);
    assert.equal((await request(path, studentAuth)).status, 403);
    assert.equal((await ok(path, otherAuth)).items.length, 0);
    const issue = await ok("/library/issues", { ...auth, method: "POST", body: { bookId, studentId: student.id, barcode: "lab-102" } }, 201);
    assert.equal(issue.copy.barcode, "LAB-102");
    const close = `/library/issues/${issue._id}/return`;
    const lost = { ...auth, method: "PUT", body: { condition: "lost", finePaise: 5000, reason: "Approved replacement charge" } };
    await ok(close, lost);
    assert.equal((await request(close, lost)).status, 400);
    const lostCopy = (await ok(path, auth)).items.find((row) => row.barcode === "LAB-102");
    assert.equal(lostCopy.state, "lost");
    assert.equal((await ok("/library/issues/mine", studentAuth)).find((row) => row._id === issue._id).fineState, "pending");
    const settle = `/library/issues/${issue._id}/fine`;
    const payment = { ...auth, method: "PATCH", body: { outcome: "paid", reference: "LBR-234" } };
    assert.equal((await request(settle, { ...payment, ...otherAuth })).status, 404);
    await ok(settle, payment);
    assert.equal((await request(settle, payment)).status, 404);
    const damaged = (await ok(path, auth)).items.find((row) => row.barcode === "LAB-101");
    await ok(`${path}/${damaged.id}`, { ...auth, method: "PATCH", body: { state: "damaged", reason: "Cover repair" } });
    assert.equal((await ok("/library/books", auth)).find((row) => row._id === bookId).availableCopies, 0);
    await ok(`${path}/${lostCopy.id}`, { ...auth, method: "PATCH", body: { state: "available", reason: "Recovered at counter" } });
    assert.equal((await ok("/library/books", auth)).find((row) => row._id === bookId).availableCopies, 1);
  });

  await t.test("staff directory export and bulk status changes are tenant scoped and audited", async () => {
    const path = "/staff-access/staff";
    const rows = await ok(`${path}?search=bulk-office@example.test`, auth);
    const account = rows.staff[0];
    assert.equal(account.status, "active");
    const csv = await request(`${path}/export?search=bulk-office@example.test`, auth);
    assert.match(csv.data.toString("utf8"), /bulk-office@example.test/);
    assert.doesNotMatch((await request(`${path}/export?search=bulk-office@example.test`, otherAuth)).data.toString("utf8"), /bulk-office@example.test/);
    const args = { method: "PATCH", body: { accounts: [{ id: account.id, status: "active" }], status: "inactive" } };
    assert.equal((await request(`${path}/status`, { ...args, ...otherAuth })).status, 409);
    assert.equal((await ok(`${path}/status`, { ...args, ...auth })).changed, 1);
    assert.equal((await request(`${path}/status`, { ...args, ...auth })).status, 409);
    assert.equal((await ok(`${path}?search=bulk-office@example.test`, auth)).staff[0].status, "inactive");
    assert.equal(await prisma.auditLog.count({ where: { tenantId: a.id, entityId: account.id, action: "Bulk set staff account to inactive" } }), 1);
  });

  await t.test("student promotion is explicit, atomic, tenant scoped and visible to linked accounts", async () => {
    const options = {
      branchId: classroom.branch.id, academicYearId: year._id,
      fromYear: 1, fromSemester: 1,
    };
    const targetSection = await prisma.section.create({ data: {
      id: id(), tenantId: a.id, branchId: classroom.branch.id, year: 2, semester: 3, name: "B",
    } });
    const previewPath = `/students/promotions/preview?${new URLSearchParams(options)}`;
    assert.equal((await request(previewPath, studentAuth)).status, 403);
    assert.equal((await request(previewPath, otherAuth)).status, 404);
    assert.deepEqual(await ok("/students/me/promotions", studentAuth), []);
    const preview = await ok(previewPath, auth);
    assert.deepEqual([preview.toYear, preview.toSemester, preview.sections[0]], [2, 3, targetSection.name]);
    const primary = preview.items.find(({ id }) => id === student.id);
    const second = preview.items.find(({ id }) => id === classroom.students[1].id);
    assert.ok(primary && second);
    const selected = { id: primary.id, updatedAt: primary.updatedAt };
    const promote = (body, session = auth) => request("/students/promotions", { ...session, method: "POST",
      body: { ...options, students: [selected], ...body } });
    assert.equal((await promote({}, studentAuth)).status, 403);
    assert.equal((await promote({})).status, 400);
    const stale = { id: second.id, updatedAt: "2020-01-01T00:00:00.000Z" };
    assert.equal((await promote({ destinationSection: "B", students: [selected, stale] })).status, 409);
    const foreignStudent = foreign.students[0];
    const wrongCollege = { id: foreignStudent.id, updatedAt: foreignStudent.updatedAt.toISOString() };
    assert.equal((await promote({ destinationSection: "B", students: [selected, wrongCollege] })).status, 409);
    assert.equal((await ok("/students/me", studentAuth)).year, 1);
    const promotions = await Promise.all([promote({ destinationSection: "B" }), promote({ destinationSection: "B" })]);
    assert.deepEqual(promotions.map(({ status }) => status).sort((left, right) => left - right), [200, 409]);
    assert.equal(promotions.find(({ status }) => status === 200).data.data.count, 1);
    const changed = await ok("/students/me", studentAuth);
    assert.deepEqual([changed.year, changed.semester, changed.section], [2, 3, "B"]);
    assert.equal((await prisma.student.findUnique({ where: { id: second.id } })).year, 1);
    assert.equal((await prisma.student.findUnique({ where: { id: foreignStudent.id } })).year, 1);
    const history = await ok("/students/me/promotions", studentAuth);
    assert.equal(history.length, 1);
    assert.deepEqual([history[0].fromYear, history[0].toYear, history[0].academicYear], [1, 2, year.label]);
    const parentView = await ok(`/parent/children/${student.id}/overview`, parentAuth);
    assert.equal(parentView.promotion.id, history[0].id);
    assert.equal((await request(`/parent/children/${second.id}/overview`, parentAuth)).status, 403);
  });
  await t.test("student lifecycle records validated transitions with an independent login status", async () => {
    const subjectStudent = classroom.students[1];
    const path = `/students/${subjectStudent.id}/lifecycle`;
    assert.equal((await request(path, studentAuth)).status, 403);
    assert.equal((await request(path, otherAuth)).status, 404);
    const initial = await ok(path, auth);
    const decision = (action, record, extra = {}) => ({ ...auth, method: "POST", body: {
      action, expectedUpdatedAt: record.student.updatedAt, reason: "Approved academic record", ...extra,
    } });
    assert.equal((await request(path, decision("graduate", initial))).status, 409);
    assert.equal((await ok(path, decision("detain", initial))).studentStatus, "detained");
    assert.equal((await request(path, decision("resume", initial))).status, 409);
    assert.equal((await ok(path, decision("resume", await ok(path, auth)))).studentStatus, "active");
    const existing = await ok(path, auth);
    assert.equal((await request(path, decision("transfer_out", existing))).status, 400);
    assert.equal((await ok(path, decision("transfer_out", existing, { destination: "Receiving college" }))).studentStatus, "discontinued");
    assert.deepEqual((await ok("/students?academicStatus=discontinued", auth)).map(({ _id }) => _id), [subjectStudent.id]);
    assert.equal((await prisma.user.findUniqueOrThrow({ where: { id: subjectStudent.userId } })).status, "active");
    assert.equal((await ok(path, decision("readmit", await ok(path, auth)))).studentStatus, "active");
    const current = await ok(path, auth);
    assert.equal((await ok(path, decision("advance_semester", current))).semester, 2);
    const after = await ok(path, auth);
    assert.equal(after.items.length, 5);
    assert.equal(after.items.find(({ action }) => action === "transfer_out").meta.destination, "Receiving college");
  });

});
