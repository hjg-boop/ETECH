const XLSX = require("xlsx");
const { fail } = require("../../operations/services/operations");

const columns = ["Payslip ID", "UAN", "Member name", "Gross wages", "EPF wages", "EPS wages", "EDLI wages",
  "Employee EPF remitted", "EPS remitted", "Employer EPF difference", "NCP days", "Refund of advances"];
const maxRows = 5000;

const templateVersion = (filing) => `EPF monthly ECR / ${filing.id} / ${filing.preparedAt.toISOString()}`;

function createTemplate(filing) {
  const members = new Map(filing.snapshot.map(({ slipId, employeeName }) => [slipId, employeeName]));
  if (!members.size || members.size > maxRows) throw fail(409, "Use a packet of one to 5,000 members");
  const workbook = XLSX.utils.book_new();
  workbook.Props = { Subject: templateVersion(filing) };
  const sheet = XLSX.utils.aoa_to_sheet([columns, ...Array.from(members, ([id, name]) => [id, null, name])]);
  XLSX.utils.book_append_sheet(workbook, sheet, "Monthly ECR");
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx" });
}

function renderMonthlyEcr(buffer, filing) {
  let book;
  try {
    book = XLSX.read(buffer, { type: "buffer", sheetRows: maxRows + 2 });
    if (book.SheetNames.length !== 1) throw new Error("Invalid worksheets");
  } catch {
    throw fail(400, "Upload the completed monthly ECR workbook");
  }
  if (book.Props?.Subject !== templateVersion(filing)) throw fail(409, "Download the workbook for the current filing packet");
  const sheet = book.Sheets[book.SheetNames[0]];
  const range = XLSX.utils.decode_range(sheet["!fullref"] || sheet["!ref"] || "A1");
  if (range.s.r !== 0 || range.s.c !== 0 || range.e.c !== columns.length - 1 || range.e.r > maxRows) {
    throw fail(400, "Use the monthly ECR template with up to 5,000 member rows");
  }
  if (Object.values(sheet).some((cell) => cell?.f || cell?.F)) throw fail(400, "Use values only in the monthly ECR workbook");
  const [header, ...rows] = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: "", blankrows: false });
  if (columns.some((column, i) => header?.[i] !== column)) throw fail(400, "Keep the template column headings in order");
  const remaining = new Set(filing.snapshot.map(({ slipId }) => slipId));
  if (rows.length !== remaining.size || !rows.length) throw fail(400, "Include each packet member exactly once");
  const uans = new Set();
  const [year, month] = filing.period.split("-").map(Number);
  const monthDays = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const result = rows.map(([slipId, rawUan, rawName, ...rest], i) => {
    const row = i + 2;
    if (!remaining.delete(slipId)) throw fail(400, `Row ${row} has an unknown or repeated payslip ID`);
    const uan = String(rawUan).trim();
    if (!/^\d{12}$/.test(uan) || uans.has(uan)) throw fail(400, `Row ${row} requires a unique, 12-digit UAN`);
    uans.add(uan);
    const name = typeof rawName === "string" ? rawName.trim() : "";
    if (!name || name.length > 85 || /[\u0000-\u001f\u007f]/.test(name) || name.includes("#~#")) {
      throw fail(400, `Row ${row} requires a valid member name`);
    }
    const values = rest.map((value, j) => {
      const input = String(value).trim();
      if (!/^\d{1,10}$/.test(input) || (j === 7 && Number(input) > monthDays)) {
        throw fail(400, `Row ${row} has an invalid ${columns[j + 3]} value`);
      }
      return String(Number(input));
    });
    return [uan, name, ...values].join("#~#");
  });
  return result.join("\r\n") + "\r\n";
}

module.exports = { createTemplate, renderMonthlyEcr };
