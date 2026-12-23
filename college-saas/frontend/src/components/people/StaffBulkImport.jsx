import React, { useRef, useState } from "react";
import api, { apiErrorMessage } from "../../services/api";

function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const csvCell = (value) => {
  const text = String(value ?? "");
  const safe = /^[\s]*[=+@-]/.test(text) ? "'" + text : text;
  return '"' + safe.replaceAll('"', '""') + '"';
};

export default function StaffBulkImport({ onImported, mode = "staff" }) {
  const facultyOnly = mode === "faculty";
  const base = facultyOnly ? "/staff-access/faculty" : "/staff-access/staff";
  const [file, setFile] = useState(null);
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const input = useRef(null);

  async function template(format) {
    setError("");
    try {
      const { data } = await api.get(`${base}/template/${format}`, { responseType: "blob" });
      download(data, `${facultyOnly ? "teacher-import" : "staff-account-import"}.${format}`);
    } catch (failure) { setError(apiErrorMessage(failure)); }
  }

  async function upload(action) {
    if (busy || !file) return;
    setBusy(true);
    setError("");
    try {
      const form = new FormData();
      form.append("file", file);
      const { data } = await api.post(`${base}/bulk/${action}`, form);
      setReport(data.data);
      if (action === "import") {
        setDone(true);
        setFile(null);
        if (input.current) input.current.value = "";
        if (data.data.imported) onImported?.();
      }
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  function exportErrors() {
    const rows = report.rows.filter((row) => row.error).map(({ line, name, email, role, error: reason }) => [line, name, email, role, reason]);
    const csv = [["Row", "Name", "Email", "Role", "Problem"], ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
    download(new Blob([csv], { type: "text/csv;charset=utf-8" }), "staff-import-errors.csv");
  }

  return <details className="card card-pad staff-create">
    <summary>{facultyOnly ? "Bulk upload teachers" : "Import staff accounts"}</summary>
    <p>{facultyOnly
      ? "Import up to 100 teachers into this college. Each teacher is assigned the faculty role. Required: name, email, temporary password (10+ characters), department code, and employee ID."
      : "Import up to 100 faculty, HOD, staff, and accountant accounts. Enter department codes for faculty and HOD, and employee IDs for faculty."}</p>
    <p>Use a unique temporary password for each account. Share it privately with the employee.</p>
    <div className="campus-actions">
      <button type="button" className="btn btn-secondary" onClick={() => template("xlsx")}>Excel template</button>
      <button type="button" className="btn btn-secondary" onClick={() => template("csv")}>CSV template</button>
    </div>
    <form onSubmit={(event) => { event.preventDefault(); upload("preview"); }}>
      <div className="field"><label htmlFor="staff-import-sheet">{facultyOnly ? "Teacher spreadsheet" : "Staff spreadsheet"}</label>
        <input id="staff-import-sheet" ref={input} type="file" accept=".csv,.xls,.xlsx" required disabled={busy} onChange={(event) => {
          setFile(event.target.files[0] || null);
          setDone(false);
          setReport(null);
          setError("");
        }} />
      </div>
      <button className="btn btn-primary" disabled={busy || !file}>Preview spreadsheet</button>
    </form>
    {busy && <p role="status">Processing spreadsheet…</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {report && <>
      <p role="status">{done ? `${report.imported} ${facultyOnly ? "teachers" : "accounts"} created` : `${report.valid} rows ready`} · {report.rows.length - report.valid} rows need attention</p>
      {!done && report.valid > 0 && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => upload("import")}>Import valid rows</button>}
      {report.rows.some((row) => row.error) && <button type="button" className="btn btn-secondary" onClick={exportErrors}>Download error report</button>}
      <details><summary>View row results</summary>
        <ul>{report.rows.map((row) => <li key={row.line}>Row {row.line} · {row.name || "Unnamed account"} · {row.error || (done ? "Created" : "Ready")}</li>)}</ul>
      </details>
    </>}
  </details>;
}
