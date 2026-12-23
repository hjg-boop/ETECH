const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");

const stages = new Set(["new", "contacted", "demo_scheduled", "trial_started", "converted", "closed"]);
const fail = (statusCode, message) => Object.assign(new Error(message), { statusCode });
const reply = (res, message, data, status = 200) => res.status(status).json({ success: true, message, data });

const createDemoRequest = asyncHandler(async (req, res) => {
  const { collegeName, contactName, email, phone, message, interest = "demo", website } = req.body || {};
  // Quietly accept and discard simple bot submissions that fill the hidden honeypot.
  if (typeof website === "string" && website.trim()) return reply(res, "Request received", { accepted: true }, 201);
  const college = typeof collegeName === "string" ? collegeName.trim() : "";
  const contact = typeof contactName === "string" ? contactName.trim() : "";
  const address = typeof email === "string" ? email.trim().toLowerCase() : "";
  const number = typeof phone === "string" ? phone.trim() : "";
  const note = typeof message === "string" ? message.trim() : "";
  if (college.length < 2 || college.length > 160) throw fail(400, "Enter your college name");
  if (contact.length < 2 || contact.length > 120) throw fail(400, "Enter your name");
  if (address.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) throw fail(400, "Enter a valid email address");
  if (number.length > 32 || number && !/^[+()\d .-]{7,32}$/.test(number)) throw fail(400, "Enter a valid phone number");
  if (!new Set(["demo", "signup", "sales"]).has(interest)) throw fail(400, "Choose demo, signup or sales interest");
  if (note.length > 2000) throw fail(400, "Message must be 2,000 characters or fewer");
  const lead = await prisma.platformLead.create({ data: {
    id: newId(), collegeName: college, contactName: contact, email: address,
    phone: number || null, interest, message: note || null,
  } });
  reply(res, "Thanks. The Campus Cloud team received your request.", { id: lead.id, accepted: true }, 201);
});

const listLeads = asyncHandler(async (req, res) => {
  const page = Math.max(1, Math.min(100000, Math.trunc(Number(req.query.page) || 1)));
  const take = Math.max(1, Math.min(100, Math.trunc(Number(req.query.limit) || 25)));
  const where = {};
  if (stages.has(req.query.stage)) where.stage = req.query.stage;
  const search = String(req.query.q || "").trim().slice(0, 120);
  if (search) where.OR = ["collegeName", "contactName", "email", "phone"].map((field) => ({ [field]: { contains: search, mode: "insensitive" } }));
  const [items, total, byStage] = await prisma.$transaction([
    prisma.platformLead.findMany({ where, orderBy: [{ updatedAt: "desc" }, { id: "desc" }], skip: (page - 1) * take, take }),
    prisma.platformLead.count({ where }),
    prisma.platformLead.groupBy({ by: ["stage"], _count: { _all: true } }),
  ]);
  reply(res, "College demo and sales requests", { items, total, page, byStage: Object.fromEntries(byStage.map((row) => [row.stage, row._count._all])) });
});

const updateLead = asyncHandler(async (req, res) => {
  const { stage, internalNotes, nextFollowUpAt } = req.body || {};
  if (stage !== undefined && !stages.has(stage)) throw fail(400, "Choose a valid lead stage");
  if (internalNotes !== undefined && (typeof internalNotes !== "string" || internalNotes.length > 2000)) throw fail(400, "Internal notes must be 2,000 characters or fewer");
  let followUp = undefined;
  if (nextFollowUpAt !== undefined) {
    if (nextFollowUpAt === null || nextFollowUpAt === "") followUp = null;
    else {
      if (typeof nextFollowUpAt !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(nextFollowUpAt) || !Number.isFinite(new Date(nextFollowUpAt).getTime())) throw fail(400, "Choose a valid follow-up time");
      followUp = new Date(nextFollowUpAt);
    }
  }
  const data = { ...(stage !== undefined && { stage }), ...(internalNotes !== undefined && { internalNotes: internalNotes.trim() }), ...(followUp !== undefined && { nextFollowUpAt: followUp }) };
  const updated = await prisma.$transaction(async (tx) => {
    const current = await tx.platformLead.findUnique({ where: { id: req.params.id } });
    if (!current) throw fail(404, "Lead not found");
    const row = await tx.platformLead.update({ where: { id: current.id }, data });
    if (stage !== undefined && stage !== current.stage) await tx.platformAudit.create({ data: {
      id: newId(), admin: req.platformAdmin.email, action: `lead:${stage}`,
      detail: { leadId: current.id, collegeName: current.collegeName, from: current.stage, to: stage },
    } });
    return row;
  });
  reply(res, "College lead updated", updated);
});

module.exports = { createDemoRequest, listLeads, updateLead };
