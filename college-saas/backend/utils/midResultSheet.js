/**
 * Parses the "wide" mid-results spreadsheet teachers upload:
 *
 *   RollNumber | Name (optional) | MATHS101 | PHY101 | CHEM101 ...
 *   26CSE001   | Asha            | 24       | 27     | AB
 *
 * Header cells after RollNumber/Name are subject codes (or exact subject names). A cell is a mark, "AB" (absent)
 * or empty (= leave this student/subject untouched). Pure function: takes rows-as-arrays, returns what to save
 * and what is wrong, so it can be tested without a database.
 */
const MAX_ROWS = 2000;
const MAX_SUBJECT_COLUMNS = 40;

const text = (v) => String(v ?? "").trim();
const isRollHeader = (h) => /^roll\s*(no\.?|number)?$/i.test(h.replace(/[\s_]+/g, " "));
const isNameHeader = (h) => /^(student\s*)?name$/i.test(h.replace(/[\s_]+/g, " "));
const ABSENT = /^(ab|abs|absent)$/i;

const parseMidSheet = (rows) => {
  const out = { subjectHeaders: [], rows: [], errors: [] };
  if (!Array.isArray(rows) || rows.length < 2) { out.errors.push("The file has no data rows."); return out; }
  if (rows.length - 1 > MAX_ROWS) { out.errors.push(`Too many rows (maximum ${MAX_ROWS}). Upload one class at a time.`); return out; }

  const header = rows[0].map(text);
  const rollIdx = header.findIndex(isRollHeader);
  if (rollIdx === -1) { out.errors.push('The first row must have a "RollNumber" column.'); return out; }

  const cols = [];
  header.forEach((h, i) => { if (h && i !== rollIdx && !isNameHeader(h)) cols.push({ header: h, idx: i }); });
  if (cols.length === 0) { out.errors.push("No subject columns found. Put one subject code per column after RollNumber."); return out; }
  if (cols.length > MAX_SUBJECT_COLUMNS) { out.errors.push(`Too many subject columns (maximum ${MAX_SUBJECT_COLUMNS}).`); return out; }
  out.subjectHeaders = cols.map((c) => c.header);

  rows.slice(1).forEach((row, k) => {
    const rowNumber = k + 2; // matches the row number the teacher sees in Excel
    const roll = text(row[rollIdx]).toUpperCase();
    const cells = [];
    cols.forEach(({ header: h, idx }) => {
      const raw = row[idx];
      if (raw === "" || raw === null || raw === undefined) return; // untouched
      if (typeof raw === "number") { cells.push({ header: h, marks: raw }); return; }
      const t = text(raw);
      if (t === "") return;
      if (ABSENT.test(t)) { cells.push({ header: h, absent: true }); return; }
      if (/^\d+(\.\d+)?$/.test(t)) { cells.push({ header: h, marks: parseFloat(t) }); return; }
      cells.push({ header: h, error: `"${t}" is not a number (use AB for absent)` });
    });
    if (!roll && cells.length === 0) return; // fully blank row
    out.rows.push({ rowNumber, roll, cells });
  });
  return out;
};

module.exports = { parseMidSheet, MAX_ROWS, MAX_SUBJECT_COLUMNS };
