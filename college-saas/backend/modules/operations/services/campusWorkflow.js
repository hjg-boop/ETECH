const { fail } = require("./operations");
const { newId } = require("../../../services/db/id");

function field(value, label, max, required = true) {
  if (value == null && !required) return null;
  if (typeof value !== "string" || (required && !value.trim()) || value.trim().length > max) {
    throw fail(400, `Enter ${label} (maximum ${max} characters)`);
  }
  return value.trim() || null;
}

function day(value, label) {
  const parsed = typeof value === "string" && /^\d{4}-\d\d-\d\d$/.test(value) ? new Date(value + "T00:00:00Z") : new Date(NaN);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) throw fail(400, `Choose a valid ${label}`);
  return parsed;
}

function instant(value, label) {
  if (typeof value !== "string" || !/^\d{4}-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(value)) {
    throw fail(400, `Choose a valid ${label}`);
  }
  day(value.slice(0, 10), label);
  const parsed = new Date(value);
  if (!Number.isFinite(parsed.getTime())) throw fail(400, `Choose a valid ${label}`);
  return parsed;
}

const today = () => day(new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date()), "date");
const page = (req) => {
  const offset = Number(req.query.offset ?? 0);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset > 100000) throw fail(400, "Invalid list offset");
  return { skip: offset, take: 26 };
};
const pageData = (rows) => ({ items: rows.slice(0, 25), hasMore: rows.length > 25 });

function record(tx, req, entityType, entityId, action) {
  const { tenantId, id: userId, name: userName, role } = req.user;
  return tx.auditLog.create({ data: {
    id: newId(), tenantId, userId, userName, role, action, module: "campus_operations", entityType, entityId,
  } });
}

module.exports = { field, day, instant, today, page, pageData, record };
