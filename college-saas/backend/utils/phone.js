// Permissive phone check: optional +/country code, spaces and dashes; 10-15 digits overall.
const normalizePhone = (v) => {
  const digits = String(v ?? "").replace(/[^\d]/g, "");
  return digits.length >= 10 && digits.length <= 15 ? digits : null;
};

module.exports = { normalizePhone };
