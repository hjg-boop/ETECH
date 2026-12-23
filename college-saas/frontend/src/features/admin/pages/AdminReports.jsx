import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const Card = ({ label, value }) => (
  <div className="card" style={{ padding: 20 }}>
    <div style={{ fontSize: 26, fontWeight: 700, fontFamily: "var(--font-display)" }}>{value}</div>
    <div style={{ color: "var(--grey-700)", fontSize: 13.5 }}>{label}</div>
  </div>
);

const AdminReports = () => {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState("");
  const [days, setDays] = useState(90);
  const [threshold, setThreshold] = useState(75);
  const { showToast } = useToast();

  useEffect(() => {
    api.get("/fees/reports").then((res) => setReport(res.data.data)).catch((err) => showToast(apiErrorMessage(err), "error")).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const exportCsv = async (kind) => {
    setExporting(kind);
    try {
      const path = kind === "fees" ? "/fees/reports/defaulters.csv" : "/attendance/reports/shortage.csv";
      const params = kind === "fees" ? {} : { days, threshold };
      const response = await api.get(path, { params, responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = kind === "fees" ? "fee-defaulters.csv" : `attendance-shortage-${days}days.csv`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
    finally { setExporting(""); }
  };

  if (loading) return <DashboardLayout title="Reports"><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  return (
    <DashboardLayout title="Reports">
      <div className="page-header"><div><h2>College Financial Report</h2><p>Fees expected vs. collected across the whole college.</p></div></div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 180px), 1fr))", gap: 16, marginBottom: 32 }}>
        <Card label="Total Expected" value={`₹${report?.totalExpected ?? 0}`} />
        <Card label="Total Collected" value={`₹${report?.totalCollected ?? 0}`} />
        <Card label="Total Outstanding" value={`₹${report?.totalOutstanding ?? 0}`} />
      </div>

      <h3>Collection by Fee Head</h3>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th>Fee Head</th><th>Amount Collected</th></tr></thead>
        <tbody>
          {(report?.collectionByHead || []).map((row) => <tr key={row.label}><td>{row.label}</td><td>₹{row.amount}</td></tr>)}
          {(!report?.collectionByHead || report.collectionByHead.length === 0) && <tr><td colSpan={2} style={{ textAlign: "center", padding: 20 }}>No payments recorded yet.</td></tr>}
        </tbody>
      </table></div>

      <section className="card" style={{ padding: 20, marginTop: 24 }}>
        <h3 style={{ marginTop: 0 }}>Download reports</h3>
        <p>Export tenant-scoped CSV files for follow-up. Date-window reports include only opening balances fully contained within the selected window; choose All recorded terms to include undated balances. Spreadsheet values are protected against formula execution.</p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "end" }}>
          <button className="btn btn-secondary" disabled={Boolean(exporting)} onClick={() => exportCsv("fees")}>{exporting === "fees" ? "Preparing…" : "Fee defaulters CSV"}</button>
          <label>Attendance window
            <select value={days} onChange={(event) => setDays(event.target.value==="all"?"all":Number(event.target.value))}>
              <option value="all">All recorded terms (includes opening balances)</option><option value={30}>Last 30 days</option><option value={90}>Last 90 days</option><option value={180}>Last 180 days</option><option value={365}>Last 365 days</option>
            </select>
          </label>
          <label>Shortage below
            <select value={threshold} onChange={(event) => setThreshold(Number(event.target.value))}>
              {[50, 60, 65, 70, 75, 80, 85, 90].map((value) => <option key={value} value={value}>{value}%</option>)}
            </select>
          </label>
          <button className="btn btn-secondary" disabled={Boolean(exporting)} onClick={() => exportCsv("attendance")}>{exporting === "attendance" ? "Preparing…" : "Attendance shortage CSV"}</button>
        </div>
      </section>
    </DashboardLayout>
  );
};

export default AdminReports;
