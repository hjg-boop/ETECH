/**
 * End-to-end smoke test: drives a RUNNING server over HTTP, the way a browser would.
 *
 *   1. Start the backend against a TEST database (never production):   npm run dev
 *   2. In another terminal:                                           npm run e2e
 *
 * Optional environment:
 *   BASE_URL           default http://localhost:5000
 *   PLATFORM_EMAIL / PLATFORM_PASSWORD   also test the super-admin console (support mode, payments, suspend, delete)
 *   CLEANUP=1          (needs the platform login) delete the two test colleges at the end
 *
 * It creates two throw-away colleges ("e2e-a-xxxxx", "e2e-b-xxxxx") and checks, among other things, that they can
 * never see each other's data. Needs Node 18+. Run it only against a database you don't mind adding test rows to.
 */
import XLSX from "xlsx";

const BASE = (process.env.BASE_URL || "http://localhost:5000").replace(/\/$/, "");
const RUN = Date.now().toString(36).slice(-5);
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");

let passed = 0;
const failures = [];
const check = (name, ok, detail = "") => {
  if (ok) { passed += 1; console.log(`  ok   ${name}`); } else { failures.push(`${name}${detail ? ` -> ${detail}` : ""}`); console.log(`  FAIL ${name}${detail ? ` -> ${detail}` : ""}`); }
  return ok;
};
const section = (title) => console.log(`\n== ${title}`);

const call = async (method, path, { tenant, token, body, form, headers = {} } = {}) => {
  const h = { ...headers };
  if (tenant) h["X-Tenant"] = tenant;
  if (token) h.Authorization = `Bearer ${token}`;
  let payload;
  if (form) payload = form;
  else if (body !== undefined) { h["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
  const res = await fetch(`${BASE}${path}`, { method, headers: h, body: payload });
  const text = await res.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* not JSON (a file) */ }
  return { status: res.status, json, text, headers: res.headers, data: json?.data };
};
const fileForm = (field, buffer, filename, type, extra = {}) => {
  const f = new FormData();
  f.append(field, new Blob([buffer], { type }), filename);
  Object.entries(extra).forEach(([k, v]) => f.append(k, String(v)));
  return f;
};
const sheetBuffer = (rows) => {
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), "Sheet1");
  return XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
};

const A = { slug: `e2e-a-${RUN}`, email: `admin-a-${RUN}@example.com`, pass: "Passw0rd!A1" };
const B = { slug: `e2e-b-${RUN}`, email: `admin-b-${RUN}@example.com`, pass: "Passw0rd!B1" };

const login = async (tenant, identifier, password) => {
  const r = await call("POST", "/api/auth/login", { tenant, body: { identifier, password } });
  return { token: r.data?.token, user: r.data?.user, r };
};

const steps = [];
const step = (title, fn) => steps.push([title, fn]);

step("Server is up", async () => {
  const r = await call("GET", "/api/health");
  check("health endpoint answers", r.status === 200, `status ${r.status}`);
});

step("Signup, terms and email verification", async () => {
  const noTerms = await call("POST", "/api/tenants/signup", { body: { collegeName: "Test College X", slug: A.slug, adminName: "Ada", email: A.email, password: A.pass } });
  check("signup without accepting terms is refused", noTerms.status === 400, `status ${noTerms.status}`);
  for (const [t, name] of [[A, "Alpha College"], [B, "Beta College"]]) {
    const r = await call("POST", "/api/tenants/signup", { body: { collegeName: name, slug: t.slug, adminName: `Admin ${name}`, email: t.email, password: t.pass, acceptTerms: true } });
    check(`college ${t.slug} created`, r.status === 201, `status ${r.status} ${r.json?.message || ""}`);
    t.devVerifyUrl = r.data?.devVerifyUrl;
  }
  const dup = await call("POST", "/api/tenants/signup", { body: { collegeName: "Dup", slug: A.slug, adminName: "Dup Admin", email: "dup@example.com", password: "Passw0rd!x1", acceptTerms: true } });
  check("a taken college address is refused", dup.status === 409, `status ${dup.status}`);

  for (const t of [A, B]) { const l = await login(t.slug, t.email, t.pass); t.token = l.token; t.user = l.user; check(`admin of ${t.slug} can log in`, Boolean(l.token)); }
  check("new admin starts with an unconfirmed email", A.user?.emailVerified === false);
  const blocked = await call("POST", "/api/messaging/test", { tenant: A.slug, token: A.token, body: { channel: "email", to: "x@example.com" } });
  check("sending messages is blocked until the email is confirmed", blocked.status === 403 && blocked.json?.code === "EMAIL_NOT_VERIFIED", `status ${blocked.status} ${blocked.json?.code}`);
  if (!A.devVerifyUrl) { check("dev verification link returned (needs NODE_ENV != production)", false); return; }
  const token = A.devVerifyUrl.split("/verify-email/")[1]?.split("?")[0];
  const bad = await call("POST", "/api/auth/verify-email", { tenant: A.slug, body: { token: "f".repeat(64) } });
  check("a wrong confirmation link is rejected", bad.status === 400, `status ${bad.status}`);
  const ok = await call("POST", "/api/auth/verify-email", { tenant: A.slug, body: { token } });
  check("the real confirmation link works", ok.status === 200, `status ${ok.status} ${ok.json?.message}`);
  const again = await call("POST", "/api/auth/verify-email", { tenant: A.slug, body: { token } });
  check("a confirmation link works only once", again.status === 400, `status ${again.status}`);
  A.user = (await login(A.slug, A.email, A.pass)).user;
  check("email now shows as confirmed", A.user?.emailVerified === true);
});

const seed = async (t, label) => {
  const dept = await call("POST", "/api/departments", { tenant: t.slug, token: t.token, body: { name: "Computer Science", code: "CS" } });
  t.dept = dept.data?._id;
  check(`${label}: department created`, dept.status === 201, `status ${dept.status} ${dept.json?.message}`);
  const br = await call("POST", "/api/branches", { tenant: t.slug, token: t.token, body: { name: "Computer Science & Engineering", code: "CSE", department: t.dept, totalYears: 4 } });
  t.branch = br.data?._id;
  check(`${label}: branch created (same code "CSE" in both colleges)`, br.status === 201, `status ${br.status} ${br.json?.message}`);
  const st = await call("POST", "/api/students", { tenant: t.slug, token: t.token, body: { name: `Student of ${label}`, email: "student@example.com", phone: "9000000001", password: "Student@123", rollNumber: "26CSE001", branch: t.branch, year: 2, semester: 3, section: "A", fatherName: "Ramesh Kumar", motherName: "Sunita Kumar", parentPhone: "9876543210" } });
  t.student = st.data?._id;
  check(`${label}: student with the SAME roll number and email created`, st.status === 201, `status ${st.status} ${st.json?.message}`);
};

step("Two colleges, identical data, complete isolation", async () => {
  await seed(A, "Alpha");
  await seed(B, "Beta");
  const dupe = await call("POST", "/api/students", { tenant: A.slug, token: A.token, body: { name: "Again", email: "student@example.com", phone: "9000000002", password: "Student@123", rollNumber: "26CSE001", branch: A.branch, year: 2, semester: 3, section: "A" } });
  check("the same roll number twice in ONE college is refused", dupe.status >= 400, `status ${dupe.status}`);
  const badPhone = await call("POST", "/api/students", { tenant: A.slug, token: A.token, body: { name: "Bad Phone", email: "bad@example.com", phone: "9000000003", password: "Student@123", rollNumber: "26CSE099", branch: A.branch, year: 2, semester: 3, section: "A", parentPhone: "12345" } });
  check("an invalid parent phone is refused", badPhone.status === 400, `status ${badPhone.status}`);

  const listA = await call("GET", "/api/students", { tenant: A.slug, token: A.token });
  check("college A sees exactly its own student", Array.isArray(listA.data) && listA.data.length === 1 && listA.data[0]._id === A.student, `got ${listA.data?.length}`);
  check("student record carries the parent details", listA.data?.[0]?.parentPhone === "9876543210" && listA.data?.[0]?.fatherName === "Ramesh Kumar");
  const cross = await call("GET", `/api/students/${B.student}`, { tenant: A.slug, token: A.token });
  check("college A cannot open college B's student by id", cross.status === 404 || cross.status === 403, `status ${cross.status}`);
  const mismatch = await call("GET", "/api/students", { tenant: B.slug, token: A.token });
  check("college A's login cannot be used on college B", mismatch.status === 403 && mismatch.json?.code === "TENANT_MISMATCH", `status ${mismatch.status} ${mismatch.json?.code}`);
  const wrongPass = await login(B.slug, A.email, A.pass);
  check("college A's admin cannot log in to college B", !wrongPass.token);
  const insights = await call("GET", "/api/insights", { tenant: A.slug, token: A.token });
  check("insights count only this college's students", insights.data?.students?.total === 1, `total ${insights.data?.students?.total}`);
});

step("Hostel / day scholar / college bus and the fees that follow", async () => {
  const pub = await call("GET", "/api/fee-heads/public", { tenant: A.slug });
  const year = pub.data?.academicYear;
  check("the current academic year is known", Boolean(year), `status ${pub.status}`);
  if (!year) return;
  for (const [name, category, amount] of [["Tuition", "college", 50000], ["Hostel", "hostel", 30000], ["Bus", "transport", 10000]]) {
    const r = await call("POST", "/api/fee-heads", { tenant: A.slug, token: A.token, body: { name, category, academicYear: year, defaultAmount: amount } });
    check(`fee head "${name}" created`, r.status === 201, `status ${r.status} ${r.json?.message}`);
  }
  const mk = (roll, extra) => call("POST", "/api/students", { tenant: A.slug, token: A.token, body: { name: `Student ${roll}`, email: `${roll.toLowerCase()}@example.com`, phone: "9000000010", password: "Student@123", rollNumber: roll, branch: A.branch, year: 2, semester: 3, section: "A", ...extra } });
  const heads = async (id) => (await call("GET", `/api/fees/accounts/student/${id}`, { tenant: A.slug, token: A.token })).data;
  const cats = (d) => (d?.account?.heads || []).map((h) => h.category).sort().join(",");

  const day = await mk("26CSE010", {});
  check("a student saved without the new fields is a day scholar with no bus", day.status === 201 && day.data?.residence === "day_scholar" && day.data?.usesCollegeBus === false, `${day.status} ${day.data?.residence}`);
  const dd = await heads(day.data?._id);
  check("day scholar, no bus: ONLY the college fee", cats(dd) === "college" && dd.account.totalAmount === 50000, `${cats(dd)} ${dd?.account?.totalAmount}`);

  const hos = await mk("26CSE011", { residence: "hosteller", usesCollegeBus: true });
  check("hosteller using the bus is created with no fee warnings", hos.status === 201 && (hos.json?.warnings || []).length === 0, JSON.stringify(hos.json?.warnings));
  const hd = await heads(hos.data?._id);
  check("hosteller + bus: college, hostel AND transport fees", cats(hd) === "college,hostel,transport" && hd.account.totalAmount === 90000, `${cats(hd)} ${hd?.account?.totalAmount}`);
  check("the accountant's view carries the stay/bus details", hd.student?.residence === "hosteller" && hd.student?.usesCollegeBus === true && hd.student?.parentPhone !== undefined);

  const bus = await mk("26CSE012", { usesCollegeBus: true });
  check("day scholar using the bus: college + transport (no hostel)", cats(await heads(bus.data?._id)) === "college,transport");

  const bad = await mk("26CSE013", { residence: "castle" });
  check("an unknown residence value is refused", bad.status === 400, `status ${bad.status}`);

  const move = await call("PUT", `/api/students/${hos.data?._id}`, { tenant: A.slug, token: A.token, body: { residence: "day_scholar", usesCollegeBus: false } });
  check("moving a student out of the hostel is accepted", move.status === 200, `status ${move.status} ${move.json?.message}`);
  const md = await heads(hos.data?._id);
  check("... and the hostel and bus fees are removed (nothing was paid)", cats(md) === "college" && md.account.totalAmount === 50000, `${cats(md)} ${md?.account?.totalAmount}`);

  // once money has been paid toward the hostel fee, the student record must not silently drop it
  const h2 = await mk("26CSE014", { residence: "hosteller" });
  const h2d = await heads(h2.data?._id);
  const hostelHead = h2d.account.heads.find((h) => h.category === "hostel");
  const pay = await call("POST", "/api/fees/payments", { tenant: A.slug, token: A.token, body: { student: h2.data?._id, headId: hostelHead?._id, amount: 5000, paymentMode: "Cash" } });
  check("a hostel payment is collected", pay.status === 201, `status ${pay.status} ${pay.json?.message}`);
  const back = await call("PUT", `/api/students/${h2.data?._id}`, { tenant: A.slug, token: A.token, body: { residence: "day_scholar" } });
  check("moving out AFTER paying keeps the hostel fee and warns the admin", back.status === 200 && (back.json?.warnings || []).some((w) => /hostel/i.test(w)), JSON.stringify(back.json?.warnings));
  check("... the hostel fee is still on the account", cats(await heads(h2.data?._id)).includes("hostel"));

  const rows = [
    ["Name", "Email", "Phone", "Password", "RollNumber", "BranchCode", "Year", "Semester", "Section", "FatherName", "MotherName", "ParentPhone", "Residence", "UsesBus"],
    ["Imp One", "imp1@example.com", "9000000021", "Passw0rd!", "26CSE021", "CSE", 2, 3, "A", "F One", "M One", "9876500001", "Hosteller", "Yes"],
    ["Imp Two", "imp2@example.com", "9000000022", "Passw0rd!", "26CSE022", "CSE", 2, 3, "A", "", "", "", "Day Scholar", "No"],
    ["Imp Three", "imp3@example.com", "9000000023", "Passw0rd!", "26CSE023", "CSE", 2, 3, "A", "", "", "", "Castle", "No"],
    ["Imp Four", "imp4@example.com", "9000000024", "Passw0rd!", "26CSE024", "CSE", 2, 3, "A", "", "", "", "", "Maybe"],
  ];
  const imp = await call("POST", "/api/students/bulk-import", { tenant: A.slug, token: A.token, form: fileForm("file", sheetBuffer(rows), "students.xlsx", XLSX_TYPE) });
  check("Excel import: 2 valid rows saved, 2 bad rows reported", imp.data?.successCount === 2 && imp.data?.errors?.length === 2, `${imp.data?.successCount} saved, ${imp.data?.errors?.length} errors ${imp.json?.message}`);
  check("Excel import: the bad Residence / UsesBus are explained", (imp.data?.errors || []).some((e) => /Residence/.test(e.message || e.error || JSON.stringify(e))) && (imp.data?.errors || []).some((e) => /UsesBus/.test(e.message || e.error || JSON.stringify(e))), JSON.stringify(imp.data?.errors));
  const one = (await call("GET", "/api/students?search=26CSE021", { tenant: A.slug, token: A.token })).data?.[0];
  check("Excel import: hosteller + bus stored", one?.residence === "hosteller" && one?.usesCollegeBus === true);
  check("Excel import: the imported hosteller got hostel and transport fees", cats(await heads(one?._id)) === "college,hostel,transport");
});

step("Parent accounts and portal", async () => {
  const gen = await call("POST", "/api/parents/generate", { tenant: A.slug, token: A.token, body: {} });
  const acct = (gen.data?.created || []).find((c) => c.phone === "9876543210");
  check("a parent account is generated from the parent phone", gen.status === 200 && Boolean(acct), `status ${gen.status} ${JSON.stringify(gen.data?.created?.map((c) => c.phone))}`);
  const again = await call("POST", "/api/parents/generate", { tenant: A.slug, token: A.token, body: {} });
  check("running it again creates no duplicates", again.data?.created?.length === 0, `created ${again.data?.created?.length}`);
  if (!acct) return;
  const p = await login(A.slug, "9876543210", acct.password);
  A.parentToken = p.token;
  check("the parent logs in with the mobile number", p.user?.role === "parent");
  const kids = await call("GET", "/api/parent/children", { tenant: A.slug, token: A.parentToken });
  check("the parent sees exactly one child", kids.data?.length === 1);
  const ov = await call("GET", `/api/parent/children/${A.student}/overview`, { tenant: A.slug, token: A.parentToken });
  check("the parent can open the child's overview", ov.status === 200);
  const stranger = await call("GET", `/api/parent/children/${B.student}/overview`, { tenant: A.slug, token: A.parentToken });
  check("the parent cannot open any other student", stranger.status === 403 || stranger.status === 404, `status ${stranger.status}`);
  const adminRoute = await call("GET", "/api/students", { tenant: A.slug, token: A.parentToken });
  check("a parent cannot use staff pages", adminRoute.status === 403, `status ${adminRoute.status}`);
});

step("Mid results: upload as draft, publish, see the memo", async () => {
  const sub = await call("POST", "/api/subjects", { tenant: A.slug, token: A.token, body: { subjectName: "Engineering Mathematics III", subjectCode: "MA201", department: A.dept, branch: A.branch, year: 2, semester: 3, credits: 4 } });
  check("subject created", sub.status === 201, `status ${sub.status} ${sub.json?.message}`);
  const cls = await call("GET", "/api/mid-results/classes", { tenant: A.slug, token: A.token });
  check("the class is listed", cls.data?.length >= 1);
  const q = `branch=${A.branch}&year=2&semester=3&section=A&examType=${encodeURIComponent("Mid 1")}`;
  const tpl = await call("GET", `/api/mid-results/template?${q}`, { tenant: A.slug, token: A.token });
  check("the Excel template downloads", tpl.status === 200 && (tpl.headers.get("content-type") || "").includes("spreadsheet"), `status ${tpl.status}`);

  const file = sheetBuffer([["RollNumber", "Name", "MA201"], ["26CSE001", "", 27], ["26CSE404", "", 20]]);
  const up = await call("POST", "/api/mid-results/upload", { tenant: A.slug, token: A.token, form: fileForm("file", file, "marks.xlsx", XLSX_TYPE, { semester: 3, examType: "Mid 1", maxMarks: 30 }) });
  check("the upload saves the valid row", up.data?.saved === 1, `saved ${up.data?.saved} ${up.json?.message}`);
  check("the unknown roll number is reported, not silently ignored", up.data?.rejectedCount === 1 && /roll number/i.test(up.data?.rejected?.[0]?.reason || ""), JSON.stringify(up.data?.rejected));

  const sl = await login(A.slug, "26CSE001", "Student@123");
  A.studentToken = sl.token;
  check("the student logs in with the roll number", Boolean(sl.token));
  const hidden = await call("GET", "/api/mid-results/mine/available", { tenant: A.slug, token: A.studentToken });
  check("DRAFT results are hidden from the student", hidden.data?.length === 0, JSON.stringify(hidden.data));
  const noPub = await call("POST", "/api/mid-results/publish", { tenant: A.slug, token: A.studentToken, body: {} });
  check("a student cannot publish results", noPub.status === 403, `status ${noPub.status}`);
  const pub = await call("POST", "/api/mid-results/publish", { tenant: A.slug, token: A.token, body: { branch: A.branch, year: 2, semester: 3, section: "A", examType: "Mid 1", publish: true } });
  check("the admin publishes the class", pub.status === 200 && pub.data?.changed === 1, `status ${pub.status} ${pub.json?.message}`);
  const shown = await call("GET", "/api/mid-results/mine/available", { tenant: A.slug, token: A.studentToken });
  check("the student now sees the published exam", shown.data?.length === 1);
  const memo = await call("GET", `/api/mid-results/memo/mine?semester=3&examType=${encodeURIComponent("Mid 1")}`, { tenant: A.slug, token: A.studentToken });
  const row = memo.data?.rows?.[0];
  check("27/30 is grade A1 = 10 points, shown as figures and words", row?.grade === "A1" && row?.gradePointsFigure === "10" && row?.gradePointsWords === "Ten", JSON.stringify(row));
  check("grade point average is 10 (Ten)", memo.data?.gpa === "10" && memo.data?.gpaWords === "Ten", `${memo.data?.gpa} ${memo.data?.gpaWords}`);
  check("the memo shows the parent names", memo.data?.student?.fatherName === "Ramesh Kumar");
  const pm = await call("GET", `/api/parent/children/${A.student}/mid-results?semester=3&examType=${encodeURIComponent("Mid 1")}`, { tenant: A.slug, token: A.parentToken });
  check("the parent sees the same published memo", pm.data?.rows?.length === 1);
  const bMemo = await call("GET", `/api/mid-results/memo/${A.student}?semester=3&examType=${encodeURIComponent("Mid 1")}`, { tenant: B.slug, token: B.token });
  check("college B cannot see college A's memos", bMemo.status >= 400, `status ${bMemo.status}`);
});

step("Admission enquiries (public form)", async () => {
  const r = await call("POST", "/api/enquiries", { tenant: A.slug, body: { name: "Asha Reddy", phone: "98765 43210", course: "CSE", isParent: true, message: "Hostel available?" } });
  check("a visitor can send an enquiry without logging in", r.status === 201, `status ${r.status}`);
  const bad = await call("POST", "/api/enquiries", { tenant: A.slug, body: { name: "A", phone: "1" } });
  check("a bad enquiry is refused", bad.status === 400);
  const bot = await call("POST", "/api/enquiries", { tenant: A.slug, body: { name: "Bot Bot", phone: "9111111111", website: "http://spam" } });
  check("a bot filling the hidden field looks successful but is not saved", bot.status === 201);
  const list = await call("GET", "/api/enquiries", { tenant: A.slug, token: A.token });
  check("the admin inbox has exactly the real enquiry", list.data?.total === 1 && list.data?.items?.[0]?.isParent === true, `total ${list.data?.total}`);
  const listB = await call("GET", "/api/enquiries", { tenant: B.slug, token: B.token });
  check("the other college's inbox is empty", listB.data?.total === 0);
  const csv = await call("GET", "/api/enquiries/export", { tenant: A.slug, token: A.token });
  check("enquiries export to CSV", csv.status === 200 && csv.text.includes("Asha Reddy"));
});

step("Private files (signed links)", async () => {
  const photo = await call("POST", "/api/auth/photo", { tenant: A.slug, token: A.studentToken, form: fileForm("photo", PNG, "me.png", "image/png") });
  check("a student can upload a profile photo", photo.status === 200 && Boolean(photo.data?.url), `status ${photo.status} ${photo.json?.message}`);
  const me = await call("GET", "/api/auth/me", { tenant: A.slug, token: A.studentToken });
  const signed = me.data?.user?.photo?.url || "";
  check("the photo link in API responses is signed", /[?&]exp=\d+&sig=[a-f0-9]{64}/.test(signed), signed.slice(-60));
  if (signed) {
    check("the signed link opens the file", (await fetch(signed)).status === 200);
    check("the same file WITHOUT the signature is refused", (await fetch(signed.split("?")[0])).status === 403);
    check("a forged signature is refused", (await fetch(signed.replace(/sig=[a-f0-9]{64}/, `sig=${"0".repeat(64)}`))).status === 403);
  }
  const site = await call("POST", "/api/settings/site-image", { tenant: A.slug, token: A.token, form: fileForm("image", PNG, "slide.png", "image/png") });
  const pubUrl = site.data?.url || "";
  check("website images are stored in the public folder", site.status === 200 && pubUrl.includes("/public/") && !pubUrl.includes("sig="), pubUrl);
  if (pubUrl) check("a public website image opens without any signature", (await fetch(pubUrl)).status === 200);
});

step("Online fee payment (without Razorpay configured)", async () => {
  const cfg = await call("GET", "/api/online-fees/config", { tenant: A.slug, token: A.token });
  check("gateway starts unconfigured", cfg.data?.configured === false && cfg.data?.enabled === false);
  const bad = await call("PUT", "/api/online-fees/config", { tenant: A.slug, token: A.token, body: { keyId: "not-a-key", keySecret: "x", enabled: true } });
  check("a malformed key id is refused", bad.status === 400, `status ${bad.status}`);
  const opts = await call("GET", "/api/online-fees/options", { tenant: A.slug, token: A.studentToken });
  check("students are told online payment is off", opts.status === 200 && opts.data?.enabled === false, `status ${opts.status}`);
  const order = await call("POST", "/api/online-fees/order", { tenant: A.slug, token: A.studentToken, body: { accountId: "a".repeat(24), headId: "b".repeat(24), amount: 100 } });
  check("creating an order is refused while it is off", order.status === 400, `status ${order.status}`);
  check("a student cannot read the gateway settings", (await call("GET", "/api/online-fees/config", { tenant: A.slug, token: A.studentToken })).status === 403);
  check("the webhook refuses an unknown college", (await call("POST", `/api/online-fees/webhook/${"0".repeat(24)}`, { body: { event: "payment.captured" } })).status === 404);
});

step("Messaging settings and data export", async () => {
  const m = await call("GET", "/api/messaging", { tenant: A.slug, token: A.token });
  check("parent alerts are available on the trial plan", m.data?.available === true);
  const set = await call("PUT", "/api/messaging/alerts", { tenant: A.slug, token: A.token, body: { parentResultAlerts: true, parentFeeAlerts: true, parentChannel: "sms", emailOnEnquiry: true } });
  check("alert preferences save", set.status === 200, `status ${set.status} ${set.json?.message}`);
  const t = await call("POST", "/api/messaging/test", { tenant: A.slug, token: A.token, body: { channel: "email", to: "someone@example.com" } });
  check("a test email goes through the configured provider (console in development)", t.status === 200, `status ${t.status} ${t.json?.message}`);
  check("fee reminder preview works", (await call("POST", "/api/messaging/fee-reminders", { tenant: A.slug, token: A.token, body: { dryRun: true } })).status === 200);

  const ex = await call("GET", "/api/tenants/export", { tenant: A.slug, token: A.token });
  let parsed = null;
  try { parsed = JSON.parse(ex.text); } catch { /* reported below */ }
  check("data export is valid JSON", Boolean(parsed), `status ${ex.status}`);
  check("export contains this college's students and enquiry", (parsed?.data?.Student?.length || 0) >= 1 && parsed?.data?.AdmissionEnquiry?.length === 1);
  check("export contains NO password hashes or tokens", !/"(password|resetTokenHash|verifyTokenHash|trackKeyHash)"\s*:/.test(ex.text));
  check("export contains nothing from the other college", !ex.text.includes(B.student) && !ex.text.includes(B.email));
});

step("Public pages", async () => {
  const cur = await call("GET", "/api/tenants/current", { tenant: A.slug });
  check("the public site info loads without logging in", cur.status === 200 && cur.data?.name === "Alpha College");
  check("new colleges start with example website content", cur.data?.site?.isSample === true && cur.data?.site?.slides?.length >= 1);
  const pages = Object.keys(cur.data?.site?.pages || {});
  check("example inner pages are present (and no invented 'achievements')", pages.includes("academics") && !pages.includes("achievements"), pages.join(","));
  const w = await call("GET", "/api/settings/site", { tenant: A.slug, token: A.token });
  check("the admin can read the website content", w.status === 200);
  const saved = await call("PUT", "/api/settings/site", { tenant: A.slug, token: A.token, body: { ...w.data, tagline: "Admissions open", shortName: "ALPHA", slides: [{ image: "javascript:alert(1)", title: "x" }] } });
  check("saving website content works", saved.status === 200, `status ${saved.status} ${saved.json?.message}`);
  check("a hostile image link was dropped", (saved.data?.slides || []).length === 0);
  const cur2 = await call("GET", "/api/tenants/current", { tenant: A.slug });
  check("the sample banner is gone after the admin saves", cur2.data?.site?.isSample !== true && cur2.data?.site?.shortName === "ALPHA");
  const curB = await call("GET", "/api/tenants/current", { tenant: B.slug });
  check("the other college's site is untouched", curB.data?.site?.isSample === true && curB.data?.site?.shortName !== "ALPHA");
  const unknown = await call("GET", "/api/tenants/current", { tenant: `nope-${RUN}` });
  check("an unknown college address gives 'not found'", unknown.status === 404 && unknown.json?.code === "TENANT_NOT_FOUND");
});

step("Super-admin console (needs PLATFORM_EMAIL / PLATFORM_PASSWORD)", async () => {
  if (!process.env.PLATFORM_EMAIL || !process.env.PLATFORM_PASSWORD) { console.log("  skipped (no platform login given; create one with: npm run create-platform-admin)"); return; }
  const pl = await call("POST", "/api/platform/login", { body: { email: process.env.PLATFORM_EMAIL, password: process.env.PLATFORM_PASSWORD } });
  const tok = pl.data?.token;
  check("platform admin logs in", Boolean(tok), `status ${pl.status}`);
  if (!tok) return;
  const asCollege = await call("GET", "/api/platform/tenants", { token: A.token });
  check("a college admin cannot open the platform console", asCollege.status === 403 || asCollege.status === 401, `status ${asCollege.status}`);
  const stats = await call("GET", "/api/platform/stats", { token: tok });
  check("platform stats load (with join counts)", stats.status === 200 && typeof stats.data?.newThisWeek === "number");
  const find = async (slug) => (await call("GET", `/api/platform/tenants?q=${slug}`, { token: tok })).data?.tenants?.[0];
  const ta = await find(A.slug), tb = await find(B.slug);
  check("both test colleges are listed with usage", Boolean(ta && tb) && ta.usage?.students >= 1, `${ta?.usage?.students}`);

  const imp = await call("POST", `/api/platform/tenants/${ta._id}/impersonate`, { token: tok });
  const sup = imp.data?.url?.split("#token=")[1];
  check("support mode link is issued (token in the URL fragment)", Boolean(sup));
  check("support mode acts as the college admin", (await call("GET", "/api/auth/me", { tenant: A.slug, token: sup })).data?.user?.role === "admin");
  check("support mode CANNOT change the admin password", (await call("PUT", "/api/auth/change-password", { tenant: A.slug, token: sup, body: { currentPassword: A.pass, newPassword: "Hacked!12345" } })).status === 403);
  check("support mode CANNOT export the college's data", (await call("GET", "/api/tenants/export", { tenant: A.slug, token: sup })).status === 403);
  const audit = await call("GET", "/api/platform/audit", { token: tok });
  check("support access is in the audit log", (audit.data?.items || []).some((i) => i.action === "support:impersonate" && i.tenantSlug === A.slug));

  const cap = await call("POST", `/api/platform/tenants/${ta._id}/payments`, { token: tok, body: { plan: "starter", months: 3, amount: 8997, reference: "E2E-TEST" } });
  check("recording an offline payment activates the plan", cap.status === 200, `status ${cap.status}`);
  const usage = await call("GET", "/api/tenants/usage", { tenant: A.slug, token: A.token });
  check("the college is now Active on Starter with a paid-until date", usage.data?.status === "active" && usage.data?.plan === "starter" && Boolean(usage.data?.currentPeriodEnd));
  check("Starter has no parent-alert feature (plan gate works)", (await call("GET", "/api/messaging", { tenant: A.slug, token: A.token })).data?.available === false);
  check("per-college limit override saves", (await call("PATCH", `/api/platform/tenants/${ta._id}`, { token: tok, body: { limitOverrides: { students: 1 } } })).status === 200);
  const over = await call("POST", "/api/students", { tenant: A.slug, token: A.token, body: { name: "Over Limit", email: "over@example.com", phone: "9000000009", password: "Student@123", rollNumber: "26CSE777", branch: A.branch, year: 2, semester: 3, section: "A" } });
  check("the student limit is enforced (402)", over.status === 402 && over.json?.code === "PLAN_LIMIT_REACHED", `status ${over.status} ${over.json?.code}`);

  await call("PATCH", `/api/platform/tenants/${ta._id}`, { token: tok, body: { status: "suspended" } });
  const suspended = await call("GET", "/api/students", { tenant: A.slug, token: A.token });
  check("a suspended college is locked out", suspended.status === 403 && suspended.json?.code === "TENANT_SUSPENDED");
  check("an ACTIVE/trial college cannot be deleted (must be suspended first)", (await call("DELETE", `/api/platform/tenants/${tb._id}`, { token: tok, body: { confirmSlug: B.slug } })).status === 409);
  check("deleting needs the exact college address", (await call("DELETE", `/api/platform/tenants/${ta._id}`, { token: tok, body: { confirmSlug: "wrong" } })).status === 400);

  if (process.env.CLEANUP === "1") {
    const del = await call("DELETE", `/api/platform/tenants/${ta._id}`, { token: tok, body: { confirmSlug: A.slug } });
    check("deleting college A removes its data", del.status === 200 && (del.data?.removed?.Student || 0) >= 1, `status ${del.status}`);
    const gone = await login(A.slug, A.email, A.pass);
    check("college A no longer exists", !gone.token && gone.r.status === 404);
    check("college B is completely unaffected by A's deletion", (await call("GET", "/api/students", { tenant: B.slug, token: B.token })).data?.length === 1);
    await call("PATCH", `/api/platform/tenants/${tb._id}`, { token: tok, body: { status: "suspended" } });
    check("college B cleaned up", (await call("DELETE", `/api/platform/tenants/${tb._id}`, { token: tok, body: { confirmSlug: B.slug } })).status === 200);
  } else {
    console.log(`  (left the test colleges in place: ${A.slug}, ${B.slug}; run with CLEANUP=1 to delete them)`);
  }
});

console.log(`Smoke test against ${BASE} (run ${RUN})`);
for (const [title, fn] of steps) {
  section(title);
  try { await fn(); } catch (e) {
    const unreachable = /ECONNREFUSED|fetch failed/.test(`${e.message} ${e.cause?.code || ""}`);
    check(`${title}: finished without an error`, false, unreachable ? `cannot reach ${BASE} - is the server running?` : e.stack?.split("\n").slice(0, 2).join(" | "));
    if (unreachable) break;
  }
}
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) { console.log("\nFailures:\n - " + failures.join("\n - ")); process.exit(1); }
