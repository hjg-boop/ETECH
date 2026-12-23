import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";

const CATEGORIES = [
  ["student_email_missing", "Student email", "A valid address helps account access and college updates."],
  ["student_phone_missing", "Student phone", "Add a reachable phone for urgent student communication."],
  ["guardian_phone_missing", "Parent / guardian phone", "Useful when the college has enabled family updates."],
  ["student_fee_account_missing", "Current-year fee account", "Create one before relying on dues and collection reports."],
  ["faculty_phone_missing", "Faculty phone", "Keeps staff reachable for timetable and campus updates."],
];

const csvCell = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;

export default function AdminDataHealth() {
  const [report, setReport] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get("/insights/data-health")
      .then((response) => { if (active) setReport(response.data.data); })
      .catch((err) => { if (active) setError(apiErrorMessage(err)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [refresh]);

  const grouped = useMemo(() => {
    const map = new Map(CATEGORIES.map(([code]) => [code, []]));
    for (const issue of report?.issues || []) map.get(issue.code)?.push(issue);
    return map;
  }, [report]);

  const exportCsv = () => {
    if (!report?.issues?.length) return;
    const rows = [["Issue", "Student or employee", "ID", "Recommended correction"], ...report.issues.map((item) => [item.issue, item.name, item.identifier, item.guidance])];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`;
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "college-data-health.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout title="Data Health Center">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", gap: 16, alignItems: "flex-start", flexWrap: "wrap" }}>
        <div><h2>Data Health Center</h2><p>Find incomplete records before they affect fee reports, parent updates or college onboarding.</p></div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn btn-secondary" type="button" onClick={exportCsv} disabled={!report?.issues?.length}>Export issue list</button>
          <button className="btn btn-primary" type="button" onClick={() => { setError(""); setRefresh((n) => n + 1); }} disabled={loading}>{loading ? "Checking…" : "Recheck data"}</button>
        </div>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}
      {loading && !report ? <div className="loading-state"><span className="spinner" /></div> : report && <>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
          <div className="card card-pad" style={{ flex: "1 1 200px" }}><div style={{ fontSize: 13, opacity: .7 }}>Records to review</div><div style={{ fontSize: 30, fontWeight: 750 }}>{report.issueCount}</div><div style={{ fontSize: 12, opacity: .65 }}>Across {CATEGORIES.length} checks</div></div>
          <div className="card card-pad" style={{ flex: "1 1 200px" }}><div style={{ fontSize: 13, opacity: .7 }}>Fee account coverage</div><div style={{ fontSize: 30, fontWeight: 750 }}>{report.summary.student_fee_account_missing || 0}</div><div style={{ fontSize: 12, opacity: .65 }}>Active students without a {report.academicYear} fee account</div></div>
          <div className="card card-pad" style={{ flex: "1 1 200px" }}><div style={{ fontSize: 13, opacity: .7 }}>Guardian contact gaps</div><div style={{ fontSize: 30, fontWeight: 750 }}>{report.summary.guardian_phone_missing || 0}</div><div style={{ fontSize: 12, opacity: .65 }}>Student records missing parent / guardian phone</div></div>
          <div className="card card-pad" style={{ flex: "1 1 200px" }}><div style={{ fontSize: 13, opacity: .7 }}>Academic year checked</div><div style={{ fontSize: 24, fontWeight: 750 }}>{report.academicYear}</div><div style={{ fontSize: 12, opacity: .65 }}>Fee account completeness</div></div>
        </div>

        {report.truncated && <div className="form-error" role="status">Showing the first {report.displayedIssues} issues. Export or fix these, then recheck to see the remaining records.</div>}
        {report.issueCount === 0 ? (
          <div className="card card-pad"><h3 style={{ marginTop: 0 }}>Your core data checks look good</h3><p style={{ marginBottom: 0 }}>No missing contact details or current-year student fee accounts were found in these checks.</p></div>
        ) : <div style={{ display: "grid", gap: 14 }}>
          {CATEGORIES.map(([code, title, description]) => {
            const items = grouped.get(code) || [];
            const count = report.summary[code] || 0;
            return <section className="card card-pad" key={code}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "flex-start", flexWrap: "wrap" }}>
                <div><h3 style={{ margin: "0 0 4px" }}>{title} <span style={{ fontSize: 13, opacity: .65 }}>({count})</span></h3><p style={{ margin: 0, opacity: .7, fontSize: 13 }}>{description}</p></div>
                {items[0]?.fixPath && <Link className="btn btn-secondary btn-sm" to={items[0].fixPath}>Open correction page</Link>}
              </div>
              {!!items.length && <div style={{ overflowX: "auto", marginTop: 12 }}><table className="data-table" style={{ minWidth: 540, width: "100%" }}>
                <thead><tr><th>Name</th><th>Roll / Employee ID</th><th>Suggested correction</th></tr></thead>
                <tbody>{items.map((item) => <tr key={`${item.code}-${item.recordId}`}><td>{item.name}</td><td>{item.identifier}</td><td>{item.guidance}</td></tr>)}</tbody>
              </table></div>}
              {!items.length && <p style={{ margin: "12px 0 0", color: "#16836f", fontSize: 13 }}>No records to correct.</p>}
            </section>;
          })}
        </div>}
        <p style={{ fontSize: 12, opacity: .65, marginTop: 14 }}>Checks use your college’s active student and faculty records. The report suggests corrections; it does not change data automatically.</p>
      </>}
    </DashboardLayout>
  );
}
