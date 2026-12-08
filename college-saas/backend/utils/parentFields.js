const { normalizePhone } = require("./phone");
// Parent/guardian fields shared by create, update and import. Returns { value } or { error }.
const parentFields = (src = {}) => {
  const clean = (v) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 100) : "");
  const out = { fatherName: clean(src.fatherName), motherName: clean(src.motherName), parentPhone: typeof src.parentPhone === "string" ? src.parentPhone.trim() : "" };
  if (out.parentPhone && !normalizePhone(out.parentPhone)) return { error: "Parent phone number is not valid (use 10 or more digits)" };
  return { value: out };
};

module.exports = { parentFields };
