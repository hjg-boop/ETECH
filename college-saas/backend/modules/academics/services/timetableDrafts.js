const asyncHandler = require("express-async-handler");
const { createHash } = require("node:crypto");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, reply, serializable, tenantOf } = require("../../operations/services/operations");
const { accessLevel } = require("../../../utils/subscription");
const { instant, page, pageData, record } = require("../../operations/services/campusWorkflow");

const days = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const isId = (value) => typeof value === "string" && /^[a-f0-9]{24}$/.test(value);
const isTime = (value) => typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
const slotKey = (slot) => `${slot.day}/${slot.periodNumber}`;
const overlap = (a, b) => a.day === b.day && a.startTime < b.endTime && b.startTime < a.endTime;
const roomKey = (slot) => slot.room?.toLowerCase();

async function scope(db, req) {
  if (req.impersonatedBy) throw fail(403, "Timetable drafts are unavailable in support mode");
  const tenantId = tenantOf(req);
  const { branch: branchId, year: yearValue, semester: semesterValue, section: rawSection } = req.query;
  const year = Number(yearValue);
  const semester = Number(semesterValue);
  const section = typeof rawSection === "string" && rawSection.trim().toUpperCase();
  if (!isId(branchId) || !Number.isInteger(year) || year < 1 || year > 5 ||
    !Number.isInteger(semester) || !section || section.length > 30) {
    throw fail(400, "Choose a branch, year, matching semester, and section");
  }
  const branch = await db.branch.findFirst({ where: { tenantId, id: branchId }, select: { departmentId: true, totalYears: true, termsPerYear:true } });
  if (!branch) throw fail(404, "Branch not found");
  if (req.user.role === "hod" && req.user.departmentId !== branch.departmentId) throw fail(403, "Choose a class in your department");
  if (!require('../../../utils/programTerms').validTerm(year,semester,branch.termsPerYear) || year > branch.totalYears) throw fail(400, "This program does not have the selected year");
  return { cls: { tenantId, branchId, year, semester, section }, departmentId: branch.departmentId };
}

function normalize(slots) {
  if (!Array.isArray(slots) || slots.length > 180) throw fail(400, "Provide a timetable of up to 180 periods");
  const keys = new Set();
  const result = [];
  for (const input of slots) {
    const { day, periodNumber, startTime, endTime, subjectId, facultyId, room } = input || {};
    if (!days.includes(day) || !Number.isInteger(periodNumber) || periodNumber < 1 || periodNumber > 30 ||
      !isTime(startTime) || !isTime(endTime) || startTime >= endTime || !isId(subjectId) ||
      !isId(facultyId) || (room != null && (typeof room !== "string" || room.trim().length > 60))) {
      throw fail(400, "Each period needs a valid day, time range, subject and faculty member");
    }
    if (keys.has(slotKey(input))) throw fail(409, "The draft contains the same period twice");
    if (result.some((slot) => overlap(slot, input))) throw fail(409, "Two periods overlap in this class");
    keys.add(slotKey(input));
    result.push({ day, periodNumber, startTime, endTime, subjectId, facultyId, room: room?.trim() || null });
  }
  return result.sort((a, b) => days.indexOf(a.day) - days.indexOf(b.day) || a.periodNumber - b.periodNumber);
}

const slotSelect = { id: true, updatedAt: true, day: true, periodNumber: true, startTime: true, endTime: true,
  subjectId: true, facultyId: true, room: true };

async function published(db, cls) {
  const rows = await db.timetableSlot.findMany({ where: cls, select: slotSelect, orderBy: [{ day: "asc" }, { periodNumber: "asc" }] });
  const token = createHash("sha256").update(JSON.stringify(rows)).digest("hex");
  return { rows, token };
}

async function references(db, cls, departmentId, slots) {
  const { tenantId, branchId, year, semester } = cls;
  const subjectIds = [...new Set(slots.map((slot) => slot.subjectId))];
  const facultyIds = [...new Set(slots.map((slot) => slot.facultyId))];
  const [subjects, faculty] = await Promise.all([
    db.subject.count({ where: { tenantId, branchId, year, semester, id: { in: subjectIds } } }),
    db.faculty.count({ where: { tenantId, departmentId, id: { in: facultyIds }, user: { status: "active" } } }),
  ]);
  if (subjects !== subjectIds.length || faculty !== facultyIds.length) {
    throw fail(400, "Choose subjects for this class and active faculty from its department");
  }
}

const route = (work) => asyncHandler(async (req, res) => {
  res.set("Cache-Control", "private, no-store");
  await work(req, res);
});

const get = route(async (req, res) => {
  const { cls } = await scope(prisma, req);
  const [draft, live] = await Promise.all([
    prisma.timetableDraft.findUnique({ where: { tenantId_branchId_year_semester_section: cls } }), published(prisma, cls),
  ]);
  reply(res, "Timetable draft", {
    revision: draft?.revision || null, baseToken: draft?.baseToken || live.token,
    scheduledAt: draft?.scheduledAt || null, scheduleError: draft?.scheduleError || null,
    liveChanged: Boolean(draft && draft.baseToken !== live.token), slots: draft?.slots || live.rows,
  });
});

function verifyVersion(draft, body) {
  if (body?.revision !== (draft?.revision || null)) throw fail(409, "Another editor changed the draft. Reload before editing.");
}

const save = route(async (req, res) => {
  const slots = normalize(req.body?.slots);
  try {
    const draft = await serializable(async (tx) => {
      const { cls, departmentId } = await scope(tx, req);
      const where = { tenantId_branchId_year_semester_section: cls };
      const existing = await tx.timetableDraft.findUnique({ where });
      verifyVersion(existing, req.body);
      if (existing?.scheduledAt) throw fail(409, "Cancel scheduled publication before editing this draft");
      const baseToken = existing?.baseToken || (await published(tx, cls)).token;
      if (req.body.baseToken !== baseToken) throw fail(409, "The published timetable changed. Reload before editing.");
      await references(tx, cls, departmentId, slots);
      const data = { revision: newId(), slots, scheduleError: null };
      return existing ? tx.timetableDraft.update({ where, data }) :
        tx.timetableDraft.create({ data: { id: newId(), ...cls, baseToken, ...data } });
    });
    reply(res, "Draft saved", { revision: draft.revision });
  } catch (error) {
    if (error.code === "P2002") throw fail(409, "Another editor created this draft. Reload it.");
    throw error;
  }
});

const discard = route(async (req, res) => {
  await serializable(async (tx) => {
    const { cls } = await scope(tx, req);
    const where = { tenantId_branchId_year_semester_section: cls };
    const draft = await tx.timetableDraft.findUnique({ where });
    verifyVersion(draft, req.body);
    if (!draft) throw fail(404, "There is no draft to discard");
    await tx.timetableDraft.delete({ where });
  });
  reply(res, "Draft discarded", {});
});

async function publishDraft(req) {
  let result;
  try {
    result = await serializable(async (tx) => {
      const { cls, departmentId } = await scope(tx, req);
      const where = { tenantId_branchId_year_semester_section: cls };
      const draft = await tx.timetableDraft.findUnique({ where });
      verifyVersion(draft, req.body);
      if (!draft) throw fail(404, "Save a draft before publishing");
      if (req.scheduled) {
        const actor = await tx.user.findFirst({ where: { tenantId: cls.tenantId, id: draft.scheduledById || "", status: "active", role: req.user.role },
          select: { departmentId: true } });
        if (!actor || (req.user.role === "hod" && actor.departmentId !== departmentId)) throw fail(403, "The scheduling user no longer has access to this class");
      }
      const live = await published(tx, cls);
      if (draft.baseToken !== live.token) throw fail(409, "The live class changed while this draft was open. Save a copy of your changes and start a new draft.");
      const slots = normalize(draft.slots);
      await references(tx, cls, departmentId, slots);
      if (slots.length) {
        const outside = await tx.timetableSlot.findMany({
          where: {
            tenantId: cls.tenantId, NOT: cls,
            OR: slots.flatMap(({ day, startTime, endTime, facultyId, room }) => [
              { day, startTime: { lt: endTime }, endTime: { gt: startTime }, facultyId },
              ...(room ? [{ day, startTime: { lt: endTime }, endTime: { gt: startTime }, room: { equals: room, mode: "insensitive" } }] : []),
            ]),
          },
          select: { day: true, startTime: true, endTime: true, facultyId: true, room: true },
        });
        const conflicting = slots.find((slot) => outside.some((other) => overlap(slot, other) &&
          (slot.facultyId === other.facultyId || (slot.room && roomKey(slot) === roomKey(other)))));
        if (conflicting) throw fail(409, `${conflicting.day}, period ${conflicting.periodNumber} conflicts with a faculty or room booking in another published class.`);
      }
      const nextByKey = new Map(slots.map((slot) => [slotKey(slot), slot]));
      const oldByKey = new Map(live.rows.map((slot) => [slotKey(slot), slot]));
      const removed = live.rows.filter((slot) => !nextByKey.has(slotKey(slot))).map((slot) => slot.id);
      if (removed.length) await tx.timetableSlot.deleteMany({ where: { ...cls, id: { in: removed } } });
      for (const slot of slots) {
        const existing = oldByKey.get(slotKey(slot));
        if (!existing) await tx.timetableSlot.create({ data: { ...cls, ...slot, id: newId() } });
        else if (Object.keys(slot).some((key) => slot[key] !== existing[key])) {
          await tx.timetableSlot.update({ where: { id: existing.id }, data: slot });
        }
      }
      const publication = await tx.timetablePublication.create({
        data: { ...cls, id: newId(), slots, publishedBy: req.user.name || req.user.id },
        select: { id: true, publishedAt: true },
      });
      await record(tx, req, "TimetablePublication", publication.id, `Published timetable with ${slots.length} periods`);
      await tx.timetableDraft.delete({ where });
      return publication;
    });
  } catch (error) {
    if (error.code === "P2002" || error.code === "P2003") throw fail(409, "The timetable or its assignments changed. Reload before publishing.");
    throw error;
  }
  return result;
}

const publish = route(async (req, res) => reply(res, "Timetable published", await publishDraft(req)));

const schedule = route(async (req, res) => {
  const scheduledAt = instant(req.body?.scheduledAt, "publication date and time");
  if (scheduledAt.getTime() <= Date.now()) throw fail(400, "Choose a future publication time");
  const result = await serializable(async (tx) => {
    const { cls } = await scope(tx, req);
    const where = { tenantId_branchId_year_semester_section: cls };
    const draft = await tx.timetableDraft.findUnique({ where });
    verifyVersion(draft, req.body);
    if (!draft) throw fail(404, "Save a draft first");
    if (draft.baseToken !== (await published(tx, cls)).token) throw fail(409, "Start from the current published timetable");
    const item = await tx.timetableDraft.update({ where, data: {
      scheduledAt, scheduledById: req.user.id, scheduleError: null, revision: newId(),
    }, select: { scheduledAt: true, revision: true } });
    await record(tx, req, "TimetableDraft", draft.id, `Scheduled timetable publication for ${scheduledAt.toISOString()}`);
    return item;
  });
  reply(res, "Publication scheduled", result);
});

const unschedule = route(async (req, res) => {
  await serializable(async (tx) => {
    const { cls } = await scope(tx, req);
    const where = { tenantId_branchId_year_semester_section: cls };
    const draft = await tx.timetableDraft.findUnique({ where });
    verifyVersion(draft, req.body);
    if (!draft?.scheduledAt) throw fail(404, "No pending publication for this draft");
    await tx.timetableDraft.update({ where, data: { scheduledAt: null, scheduledById: null, revision: newId() } });
    await record(tx, req, "TimetableDraft", draft.id, "Cancelled scheduled timetable publication");
  });
  reply(res, "Scheduled publication cancelled", {});
});

async function publishDue(now = new Date()) {
  const rows = await prisma.timetableDraft.findMany({
    where: { scheduledAt: { lte: now } }, orderBy: [{ scheduledAt: "asc" }, { id: "asc" }], take: 30,
    select: { id: true, tenantId: true, branchId: true, year: true, semester: true, section: true,
      revision: true, scheduledById: true, tenant: { select: { status: true, trialEndsAt: true, currentPeriodEnd: true, pastDueSince: true } } },
  });
  for (const row of rows) {
    try {
      const user = row.scheduledById && await prisma.user.findFirst({
        where: { tenantId: row.tenantId, id: row.scheduledById, status: "active", role: { in: ["admin", "hod"] } },
        select: { id: true, tenantId: true, role: true, name: true, departmentId: true },
      });
      if (!user || accessLevel(row.tenant, now) !== "full") throw fail(403, "The staff account or college no longer has publishing access");
      await publishDraft({
        tenant: { _id: row.tenantId }, user,
        query: { branch: row.branchId, year: row.year, semester: row.semester, section: row.section },
        body: { revision: row.revision },
        scheduled: true,
      });
    } catch (error) {
      if (![400, 403, 404, 409].includes(error.statusCode)) {
        console.error("Scheduled timetable job failed:", error.code || error.name);
        continue;
      }
      await prisma.timetableDraft.updateMany({
        where: { id: row.id, revision: row.revision, scheduledAt: { lte: now } },
        data: { scheduledAt: null, scheduledById: null, revision: newId(), scheduleError: error.message },
      });
    }
  }
}

function startScheduledTimetables(server) {
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try { await publishDue(); }
    catch (error) { console.error("Timetable scheduler failed:", error.code || error.name); }
    finally { running = false; }
  };
  const timer = setInterval(run, 60_000);
  timer.unref();
  server.once("listening", run);
  server.once("close", () => clearInterval(timer));
}

const history = route(async (req, res) => {
  const { cls } = await scope(prisma, req);
  const rows = await prisma.timetablePublication.findMany({
    where: cls, ...page(req), orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
  });
  reply(res, "Publication history", pageData(rows));
});

// A deterministic draft proposal, not an AI-generated or automatically published timetable.
// Each requested subject uses ONLY an active faculty assignment for this class.
const propose = route(async (req,res)=>{
 const {cls,departmentId}=await scope(prisma,req);
 const {periods,loads}=req.body||{};
 if(!Array.isArray(periods)||!periods.length||periods.length>30||!Array.isArray(loads)||!loads.length||loads.length>50)throw fail(400,"Choose periods and weekly subject loads");
 const slots=days.flatMap(day=>periods.map((p,i)=>({day,periodNumber:i+1,startTime:p.startTime,endTime:p.endTime,room:typeof p.room==="string"?p.room.trim():null})));
 if(slots.some(p=>!isTime(p.startTime)||!isTime(p.endTime)||p.startTime>=p.endTime||(p.room&&p.room.length>60))||slots.some((p,i)=>slots.slice(i+1).some(q=>overlap(p,q))))throw fail(400,"Invalid or overlapping daily periods");
 if(new Set(loads.map(l=>l.subjectId)).size!==loads.length||loads.some(l=>!isId(l.subjectId)||!Number.isInteger(l.count)||l.count<1||l.count>180)||loads.reduce((n,l)=>n+l.count,0)>slots.length)throw fail(400,"Weekly subject loads exceed available periods or contain duplicates");
 const subjects=await prisma.subject.findMany({where:{tenantId:cls.tenantId,branchId:cls.branchId,year:cls.year,semester:cls.semester,id:{in:loads.map(l=>l.subjectId)}},select:{id:true,subjectName:true}});
 if(subjects.length!==loads.length)throw fail(400,"A subject does not belong to this class");
 const [assignments,busy]=await Promise.all([
  prisma.facultyAssignment.findMany({where:{...cls,departmentId,subjectId:{in:loads.map(l=>l.subjectId)},faculty:{user:{status:"active"}}},select:{facultyId:true,subjectId:true}}),
  prisma.timetableSlot.findMany({where:{tenantId:cls.tenantId,NOT:{branchId:cls.branchId,year:cls.year,semester:cls.semester,section:cls.section}},select:{day:true,startTime:true,endTime:true,room:true,facultyId:true},take:50001})
 ]);
 if(busy.length>50000)throw fail(409,"Too many published periods to safely evaluate");
 let remaining=loads.map(l=>({...l}));const proposed=[];
 for(const slot of slots){
  if(slot.room&&busy.some(b=>overlap(slot,b)&&roomKey(b)===roomKey(slot)))continue;
  const weighted=remaining.filter(l=>l.count>0).sort((a,b)=>b.count-a.count||a.subjectId.localeCompare(b.subjectId));
  for(const load of weighted){
   const choices=assignments.filter(a=>a.subjectId===load.subjectId&&!busy.some(b=>b.facultyId===a.facultyId&&overlap(slot,b))).sort((a,b)=>proposed.filter(p=>p.facultyId===a.facultyId).length-proposed.filter(p=>p.facultyId===b.facultyId).length||a.facultyId.localeCompare(b.facultyId));
   if(!choices.length)continue;
   proposed.push({...slot,subjectId:load.subjectId,facultyId:choices[0].facultyId});load.count--;break;
  }
 }
 reply(res,"Conflict-checked draft proposal",{slots:normalize(proposed),unplaced:remaining.filter(l=>l.count>0).map(l=>({...l,subject:subjects.find(s=>s.id===l.subjectId)?.subjectName}))});
});
module.exports = { propose, get, save, discard, publish, history, schedule, unschedule, publishDue, startScheduledTimetables };
