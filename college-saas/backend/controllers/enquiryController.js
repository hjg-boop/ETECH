const asyncHandler = require("express-async-handler");
const { normalizePhone } = require("../utils/phone");
const { readCollegeSettings } = require("../services/db/collegeSettings");
const { sendEmail, getAlerts } = require("../services/messaging");
const { simpleEmail } = require("../utils/emailTemplates");
const { tenantUrl } = require("../utils/tenantUrl");

const { newId } = require("../services/db/id");
const pg = () => require("../services/db/prisma");
const pgScope = (req) => ({ tenantId: String(req.tenant._id) });

const STATUSES = ["new", "contacted", "admitted", "closed"];
const clean = (v, max) => typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, max) : "";
// @desc  Public admission enquiry form (parents / prospective students)
// @route POST /api/enquiries            (public; tenant from X-Tenant / subdomain)
const createEnquiry = asyncHandler(async (req, res) => {
  const b = req.body || {};
  // Honeypot: real people never see/fill this field. Pretend success so bots learn nothing.
  if (b.website) return res.status(201).json({ success: true, message: "Thank you! We will contact you soon.", data: {} });

  const name = clean(b.name, 100);
  const phone = normalizePhone(b.phone);
  const email = clean(b.email, 120).toLowerCase();
  if (name.length < 2) {res.status(400);throw new Error("Please enter your name.");}
  if (!phone) {res.status(400);throw new Error("Please enter a valid phone number (10 digits or more).");}
  if (email && !/^\S+@\S+\.\S+$/.test(email)) {res.status(400);throw new Error("Please enter a valid email, or leave it empty.");}

  // Same phone twice within a day = same person pressing Submit again: keep one record.
  const data = {
    name, phone, email: email || undefined, course: clean(b.course, 120) || undefined,
    message: clean(b.message, 1000) || undefined, isParent: b.isParent === true || b.isParent === "true"
  };
  const cutoff = new Date(Date.now() - 86400000);
  let created;
  {
    const where = { ...pgScope(req), phone, createdAt: { gt: cutoff } };
    created = await require("../services/postgres/operations").serializable(async (tx) => {
      const duplicate = await tx.admissionEnquiry.findFirst({ where, select: { id: true } });
      return duplicate ? null : tx.admissionEnquiry.create({ data: { ...data, ...pgScope(req), id: newId() } });
    });
  }

  if (created) {
    // Tell the college straight away (fire-and-forget: the visitor must never wait for, or fail because of, email).
    (async () => {
      const alerts = await getAlerts();
      if (alerts.emailOnEnquiry === false) return;
      const settings = await readCollegeSettings();
      const to = settings?.email || req.tenant.ownerEmail;
      if (!to) return;
      const mail = simpleEmail({
        heading: "New admission enquiry",
        lines: [`${created.name}${created.isParent ? " (parent/guardian)" : ""} asked about admission.`, `Phone: ${created.phone}`, created.email ? `Email: ${created.email}` : "", created.course ? `Course: ${created.course}` : "", created.message ? `Message: ${created.message}` : ""].filter(Boolean),
        button: { text: "Open enquiries", url: tenantUrl(req.tenant, "/admin/enquiries") }
      });
      await sendEmail({ to, subject: `New admission enquiry: ${created.name}`, ...mail, event: "enquiry-alert" });
    })().catch((err) => console.error("enquiry alert failed", err.message));
  }
  res.status(201).json({ success: true, message: "Thank you! The college will contact you soon.", data: {} });
});

// @route GET /api/enquiries   (admin)   ?status=&q=&page=&limit=
const listEnquiries = asyncHandler(async (req, res) => {
  const { status, q, page = 1, limit = 25 } = req.query;
  {
    const scope = pgScope(req);
    const where = { ...scope };
    if (STATUSES.includes(status)) where.status = status;
    if (q) {
      const contains = String(q).slice(0, 160).replace(/[\\%_]/g, "\\$&");
      where.OR = ["name", "phone", "email", "course"].map((field) => ({ [field]: { contains, mode: "insensitive" } }));
    }
    const p = Math.max(1, Math.min(100000, Math.trunc(Number(page) || 1)));
    const take = Math.min(100, Math.max(1, Math.trunc(Number(limit) || 25)));
    const prisma = pg();
    const [items, total, counts] = await prisma.$transaction([
    prisma.admissionEnquiry.findMany({ where, skip: (p - 1) * take, take, orderBy: [{ createdAt: "desc" }, { id: "desc" }] }),
    prisma.admissionEnquiry.count({ where }),
    prisma.admissionEnquiry.groupBy({ by: ["status"], where: scope, _count: { _all: true } })]
    );
    return res.json({ success: true, message: "Enquiries", data: {
        items: items.map((row) => ({ ...row, _id: row.id })), total, page: p,
        counts: Object.fromEntries(counts.map((row) => [row.status, row._count._all]))
      } });
  }
});

// @route PATCH /api/enquiries/:id   (admin)  { status?, notes? }
const updateEnquiry = asyncHandler(async (req, res) => {
  {
    const data = {};
    if (req.body.status !== undefined) {
      if (!STATUSES.includes(req.body.status)) {res.status(400);throw new Error("Unknown status");}
      data.status = req.body.status;
      if (req.body.status === "contacted") data.lastContactAt = new Date();
    }
    if (req.body.notes !== undefined) data.notes = clean(req.body.notes, 1000);
    if (req.body.followUpAt !== undefined) {
      if (req.body.followUpAt === null || req.body.followUpAt === "") data.followUpAt = null;
      else {
        const followUpAt = new Date(req.body.followUpAt);
        if (!Number.isFinite(followUpAt.getTime())) {res.status(400);throw new Error("Enter a valid follow-up date");}
        data.followUpAt = followUpAt;
      }
    }
    try {
      const row = await pg().admissionEnquiry.update({ where: { ...pgScope(req), id: req.params.id }, data });
      return res.json({ success: true, message: "Enquiry updated", data: { ...row, _id: row.id } });
    } catch (error) {
      if (error.code === "P2025") {res.status(404);throw new Error("Enquiry not found");}
      throw error;
    }
  }
});

// @route DELETE /api/enquiries/:id   (admin)
const deleteEnquiry = asyncHandler(async (req, res) => {
  let count;
  {
    count = (await pg().admissionEnquiry.deleteMany({ where: { ...pgScope(req), id: req.params.id } })).count;
  }

  if (!count) {res.status(404);throw new Error("Enquiry not found");}
  res.json({ success: true, message: "Enquiry deleted", data: {} });
});

// Spreadsheet formula injection guard: a cell starting with = + - @ would run as a formula in Excel.
const csvCell = (v) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

// @route GET /api/enquiries/export   (admin) CSV of every enquiry
const exportEnquiries = asyncHandler(async (req, res) => {
  const rows =
  await pg().admissionEnquiry.findMany({ where: pgScope(req), orderBy: { createdAt: "desc" }, take: 10000 });

  const head = ["Date", "Name", "Phone", "Email", "Course", "Parent", "Status", "Follow-up", "Last contacted", "Message", "Notes"];
  const lines = rows.map((r) => [new Date(r.createdAt).toISOString().slice(0, 10), r.name, r.phone, r.email, r.course, r.isParent ? "Yes" : "No", r.status, r.followUpAt?.toISOString?.().slice(0, 10), r.lastContactAt?.toISOString?.().slice(0, 10), r.message, r.notes].map(csvCell).join(","));
  res.set({ "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": 'attachment; filename="admission-enquiries.csv"' });
  res.send(`\uFEFF${head.join(",")}\n${lines.join("\n")}`);
});

module.exports = { createEnquiry, listEnquiries, updateEnquiry, deleteEnquiry, exportEnquiries, csvCell, normalizePhone };
