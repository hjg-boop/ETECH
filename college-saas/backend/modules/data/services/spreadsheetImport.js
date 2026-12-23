const XLSX = require("xlsx");
const { fail } = require("../../operations/services/operations");

function sendTemplate(res, format, columns, filename, tab) {
  if (!["xlsx", "csv"].includes(format)) throw fail(404, "Choose the Excel or CSV template");
  const sheet = XLSX.utils.aoa_to_sheet([columns]);
  res.attachment(`${filename}.${format}`);
  if (format === "csv") return res.send(XLSX.utils.sheet_to_csv(sheet));
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, tab);
  res.send(XLSX.write(book, { type: "buffer", bookType: "xlsx" }));
}

function readRows(buffer, columns, rowLimit) {
  let book;
  try { book = XLSX.read(buffer, { type: "buffer", raw: true, sheetRows: rowLimit + 2 }); }
  catch { throw fail(400, "The spreadsheet could not be opened"); }
  if (book.SheetNames.length !== 1) throw fail(400, "Use a single worksheet");
  const sheet = book.Sheets[book.SheetNames[0]];
  const range = XLSX.utils.decode_range(sheet["!fullref"] || sheet["!ref"] || "A1");
  if (range.s.r !== 0 || range.s.c !== 0 || range.e.c >= columns.length || range.e.r > rowLimit) {
    throw fail(400, `Use the supplied template and a maximum of ${rowLimit} rows`);
  }
  if (Object.values(sheet).some((cell) => cell?.f || cell?.F)) throw fail(400, "Use values only in the spreadsheet");
  const [headers, ...data] = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: "", raw: true });
  if (!columns.every((name, i) => headers?.[i] === name)) throw fail(400, "Keep the template column names in their original order");
  const rows = data.map((cells, i) => ({ cells, line: i + 2 })).filter(({ cells }) => cells.some((value) => String(value).trim() !== ""));
  if (!rows.length) throw fail(400, "Add at least one row to the template");
  return rows;
}

module.exports = { sendTemplate, readRows };
