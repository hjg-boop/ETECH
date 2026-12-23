const asyncHandler = require("express-async-handler");
const bcrypt = require("bcryptjs");
const crypto=require("crypto");
const {sendEmail}=require("../../../services/messaging");
const {simpleEmail}=require("../../../utils/emailTemplates");
const {tenantUrl}=require("../../../utils/tenantUrl");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { limitsFor } = require("../../../config/plans");
const { fail, reply, serializable } = require("../../operations/services/operations");
const { sendTemplate, readRows } = require("../../data/services/spreadsheetImport");

const columns = ["Name", "Email", "TemporaryPassword", "Role", "DepartmentCode", "EmployeeId", "Phone", "Designation"];
const facultyColumns = ["Name", "Email", "TemporaryPassword", "DepartmentCode", "EmployeeId", "Phone", "Designation"];
const rowLimit = 100;
const roles = new Set(["faculty", "hod", "staff", "accountant"]);
const clean = (value) => String(value ?? "").trim();
const key = (value) => clean(value).toLowerCase();

const template = asyncHandler(async (req, res) => {
  sendTemplate(res, req.params.format, columns, "staff-account-import", "Staff");
});
const facultyTemplate = asyncHandler(async (req, res) => {
  sendTemplate(res, req.params.format, facultyColumns, "teacher-import", "Teachers");
});

function parse({ line, cells }, facultyOnly = false) {
  const [name, email, , role, department, employeeId, phone, designation] = facultyOnly
    ? [clean(cells[0]), clean(cells[1]), "", "faculty", clean(cells[3]), clean(cells[4]), clean(cells[5]), clean(cells[6])]
    : columns.map((_, index) => clean(cells[index]));
  const password = undefined;
  const row = { line, name, email: key(email), role: key(role), department: key(department), employeeId, phone, designation };
  let error;
  if (!name || name.length > 120) error = "Enter a name of up to 120 characters.";
  else if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) error = "Enter a valid email address.";
  else if (facultyOnly && row.role !== "faculty") error = "Teacher role must be faculty.";
  else if (!roles.has(row.role)) error = "Choose faculty, hod, staff or accountant.";
  else if (["faculty", "hod"].includes(row.role) && !department) error = "DepartmentCode is required for faculty and HOD.";
  else if (row.role === "faculty" && !employeeId) error = "EmployeeId is required for faculty.";
  else if (row.role !== "faculty" && (employeeId || designation)) error = "EmployeeId and Designation apply to faculty accounts.";
  else if (department.length > 80 || employeeId.length > 80 || phone.length > 40 || designation.length > 120) error = "Check the length of department, employee ID, phone or designation.";
  return { ...row, password, error };
}

async function validate(db, tenantId, rows) {
  const emails = [...new Set(rows.filter((row) => !row.error).map((row) => row.email))];
  const employeeIds = [...new Set(rows.filter((row) => !row.error && row.role === "faculty").map((row) => row.employeeId))];
  const [tenant, accounts, faculty, departments, used] = await Promise.all([
    db.tenant.findUniqueOrThrow({ where: { id: tenantId }, select: { plan: true, limitOverrides: true } }),
    db.user.findMany({ where: { tenantId, email: { in: emails } }, select: { email: true } }),
    db.faculty.findMany({ where: { tenantId, employeeId: { in: employeeIds } }, select: { employeeId: true } }),
    db.department.findMany({ where: { tenantId }, select: { id: true, code: true } }),
    db.faculty.count({ where: { tenantId } }),
  ]);
  const seenEmail = new Set(accounts.map(({ email }) => email));
  const seenEmployeeId = new Set(faculty.map(({ employeeId }) => employeeId));
  const departmentIds = new Map(departments.map(({ id, code }) => [key(code), id]));
  const limit = limitsFor(tenant).faculty;
  let slots = limit == null ? Infinity : Math.max(0, limit - used);

  return rows.map((row) => {
    const departmentId = departmentIds.get(row.department) || null;
    let error = row.error;
    if (!error && row.department && !departmentId) error = "Department code does not exist in this college.";
    if (!error && seenEmail.has(row.email)) error = "Email already exists in this college or spreadsheet.";
    if (!error && row.role === "faculty") {
      if (seenEmployeeId.has(row.employeeId)) error = "Faculty employee ID already exists in this college or spreadsheet.";
      else if (slots < 1) error = "The college has reached its faculty limit.";
    }
    if (!error) {
      seenEmail.add(row.email);
      if (row.role === "faculty") {
        seenEmployeeId.add(row.employeeId);
        slots -= 1;
      }
    }
    return { ...row, departmentId, error };
  });
}

function createBulkHandler(facultyOnly = false) {
return asyncHandler(async (req, res) => {
  const { action } = req.params;
  if (!["preview", "import"].includes(action)) throw fail(404, "Choose preview or import");
  if (!req.file) throw fail(400, "Choose a CSV or Excel file");
  const { tenantId, id: userId, name: userName, role } = req.user;
  const rows = readRows(req.file.buffer, facultyOnly ? facultyColumns : columns, rowLimit).map((row) => parse(row, facultyOnly));
  const preview = await validate(prisma, tenantId, rows);
  let results = preview;
  if (action === "import") {
    const hashes = new Map();
    for (const row of preview) {
      if (!row.error) {
        const token=crypto.randomBytes(32).toString("hex");
        hashes.set(row.line,{password:await bcrypt.hash(crypto.randomBytes(32).toString("hex"),12),token,
          resetTokenHash:crypto.createHash("sha256").update(token).digest("hex")});
      }
    }
    try {
      results = await serializable(async (tx) => {
        const checked = await validate(tx, tenantId, rows);
        const valid = checked.filter((row) => !row.error);
        if (valid.some((row) => !hashes.has(row.line))) throw fail(409, "Staff records changed. Preview the spreadsheet again.");
        if (!valid.length) return checked;
        const accounts = valid.map((row) => ({
          id: newId(), tenantId, name: row.name, email: row.email, password: hashes.get(row.line).password, mustChangePassword:true,
          resetTokenHash:hashes.get(row.line).resetTokenHash, resetTokenExpires:new Date(Date.now()+86400000),
          role: row.role, departmentId: row.departmentId, phone: row.phone || null,
        }));
        await tx.user.createMany({ data: accounts });
        const profiles = valid.flatMap((row, index) => row.role === "faculty" ? [{
          id: newId(), tenantId, userId: accounts[index].id, departmentId: row.departmentId,
          employeeId: row.employeeId, designation: row.designation || "Assistant Professor",
        }] : []);
        if (profiles.length) await tx.faculty.createMany({ data: profiles });
        await tx.auditLog.create({ data: {
          id: newId(), tenantId, userId, userName, role, action: "Imported staff accounts", module: "staff_access",
          entityType: "User", meta: { accounts: accounts.length, faculty: profiles.length },
        } });
        return checked;
      });
      for(const row of results.filter(r=>!r.error)) {
        const invite=hashes.get(row.line); if(!invite) continue;
        const url=tenantUrl(req.tenant,"/reset-password/"+invite.token);
        const mail=simpleEmail({heading:"Set up your staff account",lines:["Your invitation expires in 24 hours."],button:{text:"Set password",url}});
        try {const sent=await sendEmail({to:row.email,subject:"Set up your staff account",...mail,event:"password-reset"});
          if(sent.status!=="sent") row.error="Account created. Invitation was not delivered; request a password reset.";
        } catch {row.error="Account created. Invitation was not delivered; request a password reset.";}
      }
    } catch (error) {
      if (error.code === "P2002" || error.code === "P2003") throw fail(409, "Staff records changed. Preview the spreadsheet again.");
      throw error;
    }
  }
  const valid = results.filter((row) => !row.error).length;
  reply(res, action === "preview" ? "Preview ready" : (facultyOnly ? "Teacher import finished" : "Staff import finished"), {
    valid, imported: action === "import" ? valid : 0,
    rows: results.map(({ line, name, email, role, error }) => ({ line, name, email, role, error })),
  });
});
}

const bulk = createBulkHandler(false);
const facultyBulk = createBulkHandler(true);

module.exports = { template, bulk, facultyTemplate, facultyBulk };
