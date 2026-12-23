const asyncHandler = require("express-async-handler");
const prisma = require("../../../services/db/prisma");
const { newId } = require("../../../services/db/id");
const { fail, tenantOf, reply, shape, text, quantity, studentName, shapeStudent } = require("../../operations/services/operations");
const { audit } = require("../../data/services/audit");

const include = { subject: true, branch: true };
const forStudent = (req) => prisma.student.findFirst({
  where: { tenantId: tenantOf(req), userId: String(req.user._id) }, select: { id: true, branchId: true, year: true, semester: true },
});
const examShape = (row) => ({ ...shape(row), subject: shape(row.subject) || row.subjectId, branch: shape(row.branch) || row.branchId });
const submissionShape = (row) => ({ ...shape(row), exam: row.examId, student: shapeStudent(row.student) || row.studentId });
const ownedExam = (req) => ({ id: req.params.id, tenantId: tenantOf(req), createdById: String(req.user._id) });

function cleanQuestions(questions) {
  if (!Array.isArray(questions) || !questions.length) throw fail(400, "Add at least one question");
  return questions.map((value) => {
    if (!value || typeof value !== "object") throw fail(400, "Invalid question");
    const { type = "mcq", marks = 1, options = [], correctOption } = value;
    const points = Number(marks);
    if (!["mcq", "true_false", "short_answer"].includes(type) || !Number.isFinite(points) || points < 0) {
      throw fail(400, "Invalid question type or marks");
    }
    const entry = { _id: newId(), text: text(value.text, "question text", true), type, marks: points };
    if (type === "short_answer") return { ...entry, options: [] };
    if (!Array.isArray(options) || options.length < 2) throw fail(400, "Add at least two answer options");
    const index = quantity(correctOption, "correct answer index");
    if (index >= options.length) throw fail(400, "Correct answer index is out of range");
    return { ...entry, options: options.map((option) => text(option, "answer option", true)), correctOption: index };
  });
}

const getExams = asyncHandler(async (req, res) => {
  const where = { tenantId: tenantOf(req), createdById: String(req.user._id) };
  const { branch, subject, year, semester } = req.query;
  if (branch) where.branchId = String(branch);
  if (subject) where.subjectId = String(subject);
  if (year) where.year = quantity(year, "year", 1);
  if (semester) where.semester = quantity(semester, "semester", 1);
  const rows = await prisma.onlineExam.findMany({ where, include, orderBy: { startTime: "desc" } });
  reply(res, "Online exams fetched", rows.map(examShape));
});

const createExam = asyncHandler(async (req, res) => {
  const { title, subject, branch, year, semester, startTime, endTime, durationMinutes = 30, questions } = req.body;
  const tenantId = tenantOf(req);
  const start = new Date(startTime);
  const end = new Date(endTime);
  if (!startTime || !endTime || !Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || end <= start) throw fail(400, "Enter a valid exam window");
  const classYear = quantity(year, "year", 1);
  const term = quantity(semester, "semester", 1);
  const branchId = text(branch, "branch", true);
  const subjectId = text(subject, "subject", true);
  const current = await prisma.subject.findFirst({
    where: { tenantId, id: subjectId, branchId, year: classYear, semester: term }, select: { id: true },
  });
  if (!current) throw fail(400, "Choose an existing subject for this class");
  const row = await prisma.onlineExam.create({ data: {
    id: newId(), tenantId, title: text(title, "title", true), subjectId, branchId, year: classYear, semester: term,
    durationMinutes: quantity(durationMinutes, "duration", 1), startTime: start, endTime: end,
    questions: cleanQuestions(questions), createdById: String(req.user._id),
  } });
  await audit(req, tenantId, { action: `Created online exam "${row.title}"`, module: "online-exams" });
  reply(res, "Online exam created", examShape(row), 201);
});

const deleteExam = asyncHandler(async (req, res) => {
  const deleted = await prisma.onlineExam.deleteMany({ where: ownedExam(req) });
  if (!deleted.count) throw fail(404, "Exam not found");
  reply(res, "Exam deleted", {});
});

const getAvailableExams = asyncHandler(async (req, res) => {
  const student = await forStudent(req);
  if (!student) return reply(res, "Exams fetched", []);
  const { id: studentId, ...classroom } = student;
  const rows = await prisma.onlineExam.findMany({
    where: { tenantId: tenantOf(req), ...classroom, endTime: { gte: new Date() } }, include: {
      ...include, submissions: { where: { studentId }, select: { id: true, examId: true, score: true, maxScore: true } },
    }, orderBy: { startTime: "asc" },
  });
  reply(res, "Exams fetched", rows.map(({ submissions, questions, ...row }) => ({
    ...examShape(row),
    questions: questions.map(({ correctOption, ...visible }) => visible),
    mySubmission: submissions[0] ? submissionShape(submissions[0]) : null,
  })));
});

const submitExam = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req);
  const student = await forStudent(req);
  if (!student) throw fail(403, "Only students can submit");
  const { id: studentId, ...classroom } = student;
  const exam = await prisma.onlineExam.findFirst({ where: { tenantId, id: req.params.id, ...classroom } });
  if (!exam) throw fail(404, "Exam not found");
  const now = new Date();
  if (now < exam.startTime || now > exam.endTime) throw fail(400, "This exam is closed or has not started");
  const received = req.body.answers ?? [];
  if (!Array.isArray(received) || received.length > exam.questions.length) throw fail(400, "Invalid answers");
  const byId = new Map(exam.questions.map((entry) => [entry._id, entry]));
  const answers = new Map();
  for (const answer of received) {
    const question = byId.get(answer?.question);
    if (!question || answers.has(answer.question)) throw fail(400, "Unknown or repeated question");
    if (question.type === "short_answer") {
      answers.set(question._id, { question: question._id, textAnswer: text(answer.textAnswer, "answer") });
    } else if (answer.selectedOption !== undefined) {
      const index = quantity(answer.selectedOption, "answer option");
      if (index >= question.options.length) throw fail(400, "Invalid answer option");
      answers.set(question._id, { question: question._id, selectedOption: index });
    }
  }
  const objective = exam.questions.filter((question) => question.type !== "short_answer");
  const score = objective.reduce((sum, question) => sum + (answers.get(question._id)?.selectedOption === question.correctOption ? question.marks : 0), 0);
  const maxScore = objective.reduce((sum, question) => sum + question.marks, 0);
  try {
    const row = await prisma.onlineExamSubmission.create({ data: {
      id: newId(), tenantId, examId: exam.id, studentId, answers: [...answers.values()], score, maxScore,
    } });
    reply(res, "Exam submitted", submissionShape(row), 201);
  } catch (error) {
    if (error.code === "P2002") throw fail(400, "You have already submitted this exam");
    if (error.code === "P2003") throw fail(404, "Exam not found");
    throw error;
  }
});

// Transparent, non-biometric session signals. These are review notes only and never affect marks.
const recordIntegrityEvent = asyncHandler(async (req, res) => {
  const tenantId = tenantOf(req); const student = await forStudent(req);
  if (!student) throw fail(403, "Only students can record exam session events");
  const { id: studentId, ...classroom } = student;
  const exam = await prisma.onlineExam.findFirst({ where: { tenantId, id: req.params.id, ...classroom } });
  if (!exam || new Date() < exam.startTime || new Date() > exam.endTime) throw fail(404, "Active exam not found");
  const allowed = new Set(["visibility_hidden", "fullscreen_exit"]);
  const eventType = String(req.body?.eventType || "");
  if (!allowed.has(eventType)) throw fail(400, "Unsupported exam session event");
  const recent = await prisma.examIntegrityEvent.count({ where: { tenantId, examId: exam.id, studentId, eventType, occurredAt: { gte: new Date(Date.now() - 60_000) } } });
  if (recent >= 3) return reply(res, "Exam session event already recorded", { recorded: false });
  const row = await prisma.examIntegrityEvent.create({ data: { id: newId(), tenantId, examId: exam.id, studentId, eventType } });
  reply(res, "Exam session event recorded for instructor review", { id: row.id, eventType: row.eventType, recorded: true }, 201);
});

const getExamAnalytics = asyncHandler(async (req, res) => {
  const exam = await prisma.onlineExam.findUnique({ where: ownedExam(req), include: { submissions: { include: { student: studentName } } } });
  if (!exam) throw fail(404, "Exam not found");
  const submissions = exam.submissions.map(submissionShape);
  const questionStats = exam.questions.map((question) => {
    const result = { question: question.text, type: question.type };
    if (question.type === "short_answer") return result;
    const correctCount = submissions.filter((row) => row.answers.some((answer) => answer.question === question._id && answer.selectedOption === question.correctOption)).length;
    return { ...result, correctCount, totalAttempts: submissions.length };
  });
  const integrityEvents = await prisma.examIntegrityEvent.findMany({ where: { tenantId: tenantOf(req), examId: exam.id }, orderBy: { occurredAt: "desc" }, take: 500 });
  reply(res, "Analytics fetched", { submissions, questionStats, integrityEvents,
    integrityNotice: "Browser session signals are for human review only; they are not proof of misconduct and do not affect marks.",
    avgScore: submissions.length ? submissions.reduce((sum, row) => sum + row.score, 0) / submissions.length : 0 });
});

module.exports = { getExams, getAvailableExams, createExam, deleteExam, submitExam, recordIntegrityEvent, getExamAnalytics };
