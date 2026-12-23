const { Prisma } = require("@prisma/client");
const { fail } = require("../../operations/services/operations");
const { day, instant, field } = require("../../operations/services/campusWorkflow");

const developmentTypes = ["publication", "research_project", "patent", "conference", "seminar", "workshop",
  "faculty_development", "certification", "doctoral_progress", "award", "training", "development_goal"];
const settings = {
  faculty_development: { permission: "appraisals", start: "submitted", transitions: { submitted: ["verified", "returned"] }, department: true, owner: true },
  recruitment: { permission: "recruitment", start: "submitted", transitions: { submitted: ["approved", "declined"] }, department: true },
  appraisal: { permission: "appraisals", start: "submitted", transitions: { submitted: ["approved", "returned"] }, department: true, owner: true },
  meeting: { permission: "meetings_tasks", start: "scheduled", transitions: { scheduled: ["completed", "cancelled"] }, owner: true },
  task: { permission: "meetings_tasks", start: "assigned", transitions: { assigned: ["completed", "cancelled"] }, owner: true },
  budget: { permission: "budgets", start: "submitted", transitions: { submitted: ["approved", "declined"], approved: ["closed"] }, department: true },
  accreditation_target: { permission: "accreditation", start: "active", transitions: { active: ["retired"] }, department: true },
  accreditation_score: { permission: "accreditation", start: "submitted", transitions: { submitted: ["approved", "declined"], approved: ["retired"] }, department: true },
  accreditation: { permission: "accreditation", start: "submitted", transitions: { submitted: ["verified", "returned"] }, department: true },
};

function whole(value, min, max, label) {
  if (!Number.isInteger(value) || value < min || value > max) throw fail(400, `Enter ${label} from ${min} to ${max}`);
  return value;
}

function money(value, label) {
  if (typeof value !== "string" || !/^\d{1,10}(\.\d{1,2})?$/.test(value)) throw fail(400, `Enter ${label} with up to two decimal places`);
  return new Prisma.Decimal(value);
}

const input = {
  faculty_development: ({ activity, date, reference }) => {
    if (!developmentTypes.includes(activity)) throw fail(400, "Choose a valid development activity");
    return { activity, date: day(date, "activity date").toISOString().slice(0, 10),
      reference: field(reference, "evidence reference", 1000) };
  },
  recruitment: ({ openings }) => ({ openings: whole(openings, 1, 500, "openings") }),
  appraisal: ({ score, period }) => ({ score: whole(score, 1, 5, "appraisal score"), period: field(period, "appraisal period", 40) }),
  meeting: ({ startsAt, room }) => ({ startsAt: instant(startsAt, "meeting date and time").toISOString(), room: field(room, "room", 120) }),
  task: ({ due }) => ({ due: day(due, "task due date").toISOString().slice(0, 10) }),
  budget: ({ academicYear, amount }) => {
    const year = field(academicYear, "academic year", 12);
    if (!/^\d{4}-\d{2}$/.test(year) || (Number(year.slice(0, 4)) + 1) % 100 !== Number(year.slice(-2))) {
      throw fail(400, "Choose an academic year in YYYY-YY format");
    }
    const requested = money(amount, "requested amount");
    if (requested.isZero()) throw fail(400, "Requested budget must be greater than zero");
    return { academicYear: year, amount: requested.toFixed(2) };
  },
  accreditation_target: ({ framework, criterion, targetCount }) => ({
    framework: field(framework, "accreditation framework", 80), criterion: field(criterion, "criterion", 120),
    targetCount: whole(targetCount, 1, 1000, "number of evidence items"),
  }),
  accreditation_score: ({ framework, rubricVersion, cycle, criterion, possible, awarded, reference }) => {
    const maximum = money(possible, "maximum rubric points");
    const points = money(awarded, "awarded points");
    if (maximum.isZero() || maximum.greaterThan(10000) || points.greaterThan(maximum)) {
      throw fail(400, "Maximum points must be positive and awarded points must fit within the rubric maximum");
    }
    return {
      framework: field(framework, "accreditation framework", 80),
      rubricVersion: field(rubricVersion, "rubric version", 80),
      cycle: field(cycle, "assessment cycle", 80),
      criterion: field(criterion, "criterion", 120),
      possible: maximum.toFixed(2), awarded: points.toFixed(2),
      reference: field(reference, "rubric and verified evidence reference", 1000),
    };
  },
  accreditation: ({ framework, criterion, reference, expiresOn }) => ({
    framework: field(framework, "accreditation framework", 80), criterion: field(criterion, "criterion", 120),
    reference: field(reference, "evidence reference", 1000),
    expiresOn: expiresOn ? day(expiresOn, "evidence expiry date").toISOString().slice(0, 10) : null,
  }),
};

module.exports = { settings, input, money };
