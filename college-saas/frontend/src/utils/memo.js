// The mid-results memorandum. ONE layout used for the on-screen view and for printing / "Save as PDF"
// (printing opens a clean window so the app's sidebar and buttons never end up on paper).
// Every dynamic value goes through esc(), so a student named <script> cannot inject markup.
const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

const theme = () => {
  const cs = typeof document !== "undefined" ? getComputedStyle(document.documentElement) : null;
  const pick = (v, d) => (cs?.getPropertyValue(v).trim() || d);
  return { ink: pick("--ink", "#102a56"), accent: pick("--brass", "#1769e0") };
};

export const memoStyles = ({ ink, accent }) => `
.memo{--ink:${ink};--accent:${accent};font-family:Georgia,'Times New Roman',serif;color:#1f2937;max-width:820px;margin:0 auto;padding:18px 22px 14px;border:3px double var(--ink);border-radius:6px;
  background:linear-gradient(135deg,#f1f8f3 0%,#eef4fb 100%)}
.memo h1{margin:0;text-align:center;font-size:21px;color:var(--ink);letter-spacing:.3px}
.memo .sub{text-align:center;margin:2px 0;font-size:15px;color:var(--ink);font-weight:700}
.memo .sub2{text-align:center;margin:0 0 12px;font-size:13px;color:#374151}
.memo table{width:100%;border-collapse:collapse}
.memo .cand td{padding:3px 4px;font-size:13.5px;vertical-align:top}
.memo .cand td:first-child{width:170px;font-weight:700;color:var(--ink);font-family:Arial,sans-serif;font-size:12.5px;letter-spacing:.3px}
.memo .cand td:nth-child(2){width:10px}
.memo .marks{margin-top:12px;border:2px solid var(--ink);border-radius:6px;overflow:hidden;background:rgba(255,255,255,.55)}
.memo .marks th{background:rgba(16,42,86,.08);color:var(--ink);font-family:Arial,sans-serif;font-size:12px;padding:6px 8px;border-bottom:1px solid var(--ink);text-align:center}
.memo .marks td{padding:6px 8px;font-size:13.5px;border-bottom:1px solid rgba(16,42,86,.18);text-align:center}
.memo .marks td:first-child,.memo .marks th:first-child{text-align:left}
.memo .marks tr:last-child td{border-bottom:0}
.memo .marks td.words{text-align:left;font-weight:700}
.memo .code{display:block;font-size:11px;color:#6b7280;font-family:Arial,sans-serif}
.memo .gpa{display:flex;justify-content:flex-end;margin-top:10px}
.memo .gpa div{border:2px solid var(--ink);border-radius:6px;padding:6px 12px;background:rgba(255,255,255,.7);font-family:Arial,sans-serif;font-size:12.5px;display:flex;align-items:center}
.memo .gpa div>*{margin:0 7px}
.memo .gpa b{font-size:17px;color:var(--ink)}
.memo .scale{margin-top:10px;font-family:Arial,sans-serif;font-size:11px;color:#4b5563;line-height:1.5}
.memo .note{margin-top:8px;padding-top:6px;border-top:1px solid rgba(16,42,86,.25);font-family:Arial,sans-serif;font-size:10.5px;color:#6b7280;text-align:center}
.memo .draft{margin:0 0 10px;padding:6px 10px;border:2px dashed #d97706;background:#fffbeb;color:#92400e;font-family:Arial,sans-serif;font-size:12px;text-align:center;font-weight:700}
.memo .none{padding:18px;text-align:center;color:#6b7280;font-family:Arial,sans-serif}
`;

export const memoBody = (memo, collegeName = "") => {
  const s = memo.student;
  const rows = memo.rows
    .map(
      (r) => `<tr><td>${esc(r.subjectName)}<span class="code">${esc(r.subjectCode)}</span></td><td><b>${esc(r.grade)}</b></td>
      <td>${r.absent ? "AB" : `${esc(r.marks)} / ${esc(r.maxMarks)}`}</td><td>${esc(r.gradePointsFigure)}</td><td class="words">${esc(r.gradePointsWords)}</td></tr>`
    )
    .join("");
  const scale = memo.scale.map((b) => `${esc(b.grade)} = ${esc(b.points)} pts (${b.from}%+)`).join(" &nbsp;|&nbsp; ");
  return `<div class="memo">
  ${memo.hasDraft ? '<div class="draft">DRAFT - not yet published to students and parents</div>' : ""}
  <h1>${esc(collegeName)}</h1>
  <div class="sub">Memorandum of Subject Wise Performance</div>
  <div class="sub2">${esc(memo.examType)} Examinations &mdash; Semester ${esc(memo.semester)}</div>
  <table class="cand">
    <tr><td>ROLL NUMBER</td><td>:</td><td>${esc(s.rollNumber)}</td></tr>
    <tr><td>CANDIDATE'S NAME</td><td>:</td><td>${esc(s.name)}</td></tr>
    <tr><td>FATHER'S NAME</td><td>:</td><td>${esc(s.fatherName) || "-"}</td></tr>
    <tr><td>MOTHER'S NAME</td><td>:</td><td>${esc(s.motherName) || "-"}</td></tr>
    <tr><td>BRANCH / YEAR / SECTION</td><td>:</td><td>${esc(s.branch)} / Year ${esc(s.year)} / ${esc(s.section)}</td></tr>
  </table>
  <div class="marks">${
    memo.rows.length
      ? `<table><thead><tr><th rowspan="2">SUBJECT</th><th rowspan="2">GRADE</th><th rowspan="2">MARKS</th><th colspan="2">GRADE POINTS</th></tr><tr><th>IN FIGURES</th><th>IN WORDS</th></tr></thead><tbody>${rows}</tbody></table>`
      : `<div class="none">No ${esc(memo.examType)} results have been uploaded for this semester yet.</div>`
  }</div>
  ${memo.rows.length ? `<div class="gpa"><div><span>GRADE POINT AVERAGE</span><b>${esc(memo.gpa)}</b><span>${esc(memo.gpaWords)}</span></div></div>` : ""}
  <div class="scale"><b>Grading:</b> ${scale}. AB = Absent.</div>
  <div class="note">College internal examination memorandum. It is not a university or board certificate.</div>
</div>`;
};

// A clean window containing only the memo, then the browser's print dialog (choose "Save as PDF" to download).
export const printMemo = (memo, collegeName) => {
  const w = window.open("", "_blank", "width=900,height=700");
  if (!w) return false;
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(memo.student.rollNumber)} - ${esc(memo.examType)} memo</title>
  <style>@page{size:A4;margin:12mm}body{margin:0;padding:12px}${memoStyles(theme())}</style></head><body>${memoBody(memo, collegeName)}</body></html>`);
  w.document.close();
  w.focus();
  setTimeout(() => w.print(), 300);
  return true;
};

export const memoTheme = theme;
