const PDFDocument = require("pdfkit");
const { renderToBuffer } = require("./pdfHelpers");

const C = { navy: "#163B70", blue: "#2468B4", pale: "#EAF2FB", line: "#CCD7E5", text: "#26364A", muted: "#65758A", white: "#FFFFFF", red: "#B42318" };
const W = 595.28;
const H = 841.89;
const MX = 40;
const CW = W - MX * 2;

const fmtDate = (d) => new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric", timeZone: process.env.TZ || undefined });
const fmtNow = () => new Date().toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: process.env.TZ || undefined });

const header = (doc, college, title, subtitle) => {
  let y = 36;
  if (college.logo) { try { doc.image(college.logo, MX, y, { fit: [54, 54] }); } catch { /* unreadable logo: skip */ } }
  doc.fillColor(C.navy).font("Helvetica-Bold").fontSize(17).text(college.name || "", MX + 64, y + 2, { width: CW - 64 });
  doc.fillColor(C.muted).font("Helvetica").fontSize(9).text([college.address, [college.phone, college.email].filter(Boolean).join("  |  ")].filter(Boolean).join("\n"), MX + 64, doc.y + 2, { width: CW - 64 });
  y = Math.max(doc.y, y + 58) + 8;
  doc.moveTo(MX, y).lineTo(W - MX, y).lineWidth(1.5).strokeColor(C.navy).stroke();
  doc.fillColor(C.navy).font("Helvetica-Bold").fontSize(15).text(title, MX, y + 10, { width: CW, align: "center" });
  if (subtitle) doc.fillColor(C.blue).font("Helvetica-Bold").fontSize(10.5).text(subtitle, MX, doc.y + 2, { width: CW, align: "center" });
  return doc.y + 12;
};

// A simple table. cols: [{ label, width, align }]; rows: arrays of strings. Returns the y below the table.
const table = (doc, y, cols, rows, { rowH = 22, headFont = 8.5 } = {}) => {
  const total = cols.reduce((s, c) => s + c.width, 0);
  const scale = CW / total;
  const widths = cols.map((c) => c.width * scale);
  let x = MX;
  doc.rect(MX, y, CW, rowH).fill(C.pale);
  doc.fillColor(C.navy).font("Helvetica-Bold").fontSize(headFont);
  cols.forEach((c, i) => { doc.text(c.label, x + 5, y + (rowH - headFont) / 2 - 1, { width: widths[i] - 10, align: c.align || "left" }); x += widths[i]; });
  y += rowH;
  rows.forEach((r) => {
    x = MX;
    doc.fillColor(C.text).font("Helvetica").fontSize(9.5);
    r.forEach((cell, i) => { doc.text(String(cell ?? ""), x + 5, y + (rowH - 9.5) / 2 - 1, { width: widths[i] - 10, align: cols[i].align || "left", lineBreak: false, ellipsis: true }); x += widths[i]; });
    y += rowH;
    doc.moveTo(MX, y).lineTo(W - MX, y).lineWidth(0.5).strokeColor(C.line).stroke();
  });
  doc.rect(MX, y - rowH * (rows.length + 1), CW, rowH * (rows.length + 1)).lineWidth(0.8).strokeColor(C.navy).stroke();
  return y;
};

const detailBox = (doc, y, pairs, photo) => {
  const boxH = 112;
  doc.roundedRect(MX, y, CW, boxH, 4).lineWidth(0.8).strokeColor(C.line).stroke();
  let py = y + 10;
  pairs.forEach(([k, v]) => {
    doc.fillColor(C.muted).font("Helvetica-Bold").fontSize(8.5).text(k.toUpperCase(), MX + 12, py, { width: 120 });
    doc.fillColor(C.text).font("Helvetica-Bold").fontSize(10.5).text(String(v ?? "-"), MX + 135, py - 1, { width: CW - 135 - (photo !== undefined ? 112 : 12) });
    py += 19;
  });
  if (photo !== undefined) {
    const px = W - MX - 92;
    doc.rect(px, y + 8, 80, 96).lineWidth(0.8).strokeColor(C.line).stroke();
    if (photo) { try { doc.image(photo, px + 1, y + 9, { fit: [78, 94], align: "center", valign: "center" }); } catch { /* skip */ } }
    else doc.fillColor(C.muted).font("Helvetica").fontSize(8).text("PHOTO", px, y + 52, { width: 80, align: "center" });
  }
  return y + boxH + 14;
};

const signatures = (doc, y, labels) => {
  const w = CW / labels.length;
  labels.forEach((l, i) => {
    const x = MX + i * w;
    doc.moveTo(x + 14, y).lineTo(x + w - 14, y).lineWidth(0.7).strokeColor(C.muted).stroke();
    doc.fillColor(C.muted).font("Helvetica").fontSize(8.5).text(l, x, y + 4, { width: w, align: "center" });
  });
};

const footer = (doc, text) => {
  doc.fillColor(C.muted).font("Helvetica").fontSize(7.5).text(`${text}  Generated ${fmtNow()}.`, MX, H - 40, { width: CW, align: "center" });
};

// ------------------------------------------------------------------------------------------------
const INSTRUCTIONS = [
  "Bring this hall ticket and your college ID card to every examination. You will not be allowed in without them.",
  "Be at the examination hall at least 15 minutes before the start time.",
  "Mobile phones, smart watches and any study material are strictly prohibited inside the hall.",
  "Check your seat/room before the exam and report any mistake in this hall ticket to the examination office at once.",
  "Any malpractice will be dealt with as per the college rules.",
];

const renderHallTicket = (doc, d) => {
  let y = header(doc, d.college, "HALL TICKET", `${d.examName} Examinations  -  Semester ${d.student.semester}`);
  y = detailBox(doc, y + 4, [
    ["Name", d.student.name], ["Roll number", d.student.rollNumber], ["Branch", d.student.branch],
    ["Year / Semester", `Year ${d.student.year}  /  Semester ${d.student.semester}`], ["Section", d.student.section],
  ], d.photo || null);
  doc.fillColor(C.navy).font("Helvetica-Bold").fontSize(10.5).text("EXAMINATION SCHEDULE", MX, y);
  y = table(doc, y + 18, [{ label: "SUBJECT", width: 190 }, { label: "CODE", width: 70 }, { label: "DATE", width: 80 }, { label: "TIME", width: 70 }, { label: "ROOM", width: 60 }],
    d.exams.map((e) => [e.subjectName, e.subjectCode, fmtDate(e.date), e.time || "-", e.room || "-"]));
  y += 18;
  doc.fillColor(C.navy).font("Helvetica-Bold").fontSize(10).text("INSTRUCTIONS", MX, y);
  doc.fillColor(C.text).font("Helvetica").fontSize(9);
  INSTRUCTIONS.forEach((t, i) => { doc.text(`${i + 1}.  ${t}`, MX + 4, doc.y + 4, { width: CW - 8 }); });
  signatures(doc, Math.min(doc.y + 70, H - 90), ["Student's signature", "Class teacher", "Controller of Examinations"]);
  footer(doc, "Computer-generated hall ticket.");
};

const buildHallTicketsPdf = (tickets) => {
  const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: "Hall ticket" } });
  tickets.forEach((t, i) => { if (i > 0) doc.addPage(); renderHallTicket(doc, t); });
  return renderToBuffer(doc);
};

// ------------------------------------------------------------------------------------------------
const GRADE_LEGEND = "O = 90%+ (10)   A+ = 80% (9)   A = 70% (8)   B+ = 60% (7)   B = 50% (6)   C = 40% (5)   F = below 40% (0)";

const buildReportCardPdf = (d) => {
  const doc = new PDFDocument({ size: "A4", margin: 0, info: { Title: `Report card - semester ${d.semester}` } });
  let y = header(doc, d.college, "SEMESTER REPORT CARD", `Semester ${d.semester}`);
  y = detailBox(doc, y + 4, [
    ["Name", d.student.name], ["Roll number", d.student.rollNumber], ["Branch", d.student.branch],
    ["Year / Section", `Year ${d.student.year}  /  ${d.student.section}`], ["Father's name", d.student.fatherName || "-"],
  ], d.photo || null);
  y = table(doc, y, [
    { label: "CODE", width: 52 }, { label: "SUBJECT", width: 150 }, { label: "CR", width: 26, align: "center" }, { label: "INT", width: 34, align: "center" },
    { label: "ASG", width: 34, align: "center" }, { label: "LAB", width: 34, align: "center" }, { label: "EXAM", width: 38, align: "center" },
    { label: "TOTAL", width: 56, align: "center" }, { label: "GRADE", width: 40, align: "center" }, { label: "GP", width: 28, align: "center" },
  ], d.rows.map((r) => [r.code, r.name, r.credits, r.internal, r.assignment, r.lab, r.exam, `${r.total}/${r.max}`, r.grade, r.points]), { rowH: 24 });
  y += 16;
  const boxW = CW / 3;
  [["SGPA", d.sgpa], ["CGPA", d.cgpa ?? "-"], ["RESULT", d.result]].forEach(([k, v], i) => {
    const x = MX + i * boxW;
    doc.roundedRect(x + (i ? 6 : 0), y, boxW - 6, 46, 4).lineWidth(0.8).strokeColor(C.navy).stroke();
    doc.fillColor(C.muted).font("Helvetica-Bold").fontSize(8.5).text(k, x + (i ? 6 : 0), y + 8, { width: boxW - 6, align: "center" });
    doc.fillColor(k === "RESULT" && v === "FAIL" ? C.red : C.navy).font("Helvetica-Bold").fontSize(17).text(String(v), x + (i ? 6 : 0), y + 22, { width: boxW - 6, align: "center" });
  });
  y += 62;
  doc.fillColor(C.muted).font("Helvetica").fontSize(8).text(`Grading: ${GRADE_LEGEND}.  CR = credits, INT = internal, ASG = assignment, GP = grade points. SGPA/CGPA are credit-weighted.`, MX, y, { width: CW });
  signatures(doc, Math.min(doc.y + 60, H - 90), ["Class teacher", "Head of Department", "Principal"]);
  footer(doc, "Computer-generated report card.");
  return renderToBuffer(doc);
};

module.exports = { buildHallTicketsPdf, buildReportCardPdf };
