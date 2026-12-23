import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";

const inr = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthLabel = (ym) => MONTHS[Number(ym.slice(5)) - 1];
const dayLabel = (iso) => `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]}`;
const STATUS_LABEL = { new: "New", contacted: "Contacted", admitted: "Admitted", closed: "Closed" };

// Plain CSS bars with the number printed on each, so nothing depends on colour or hover to be readable.
const Bars = ({ items, format = (v) => v, height = 150 }) => {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div style={{ display: "flex", alignItems: "flex-end", gap: 8, height: height + 44 }}>
      {items.map((i) => (
        <div key={i.label} style={{ flex: 1, textAlign: "center", fontSize: 12 }}>
          <div style={{ fontWeight: 600, minHeight: 16 }}>{i.value ? format(i.value) : ""}</div>
          <div title={`${i.label}: ${format(i.value)}`} style={{ height: Math.max(3, (i.value / max) * height), background: "var(--brass, #1769e0)", borderRadius: "4px 4px 0 0", margin: "2px auto 0", maxWidth: 46 }} />
          <div style={{ opacity: 0.7, marginTop: 4 }}>{i.label}</div>
        </div>
      ))}
    </div>
  );
};

const Stat = ({ label, value, note }) => (
  <div className="card card-pad" style={{ flex: "1 1 180px" }}>
    <div style={{ fontSize: 13, opacity: 0.7 }}>{label}</div>
    <div style={{ fontSize: 26, fontWeight: 700 }}>{value}</div>
    {note && <div style={{ fontSize: 12, opacity: 0.65 }}>{note}</div>}
  </div>
);

const AdminInsights = () => {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => { api.get("/insights").then((r) => setD(r.data.data)).catch((e) => setError(apiErrorMessage(e))); }, []);

  if (error) return <DashboardLayout title="Insights"><div className="form-error">{error}</div></DashboardLayout>;
  if (!d) return <DashboardLayout title="Insights"><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;
  const enqTotal = Object.values(d.enquiries.byStatus).reduce((a, b) => a + b, 0);
  const maxBranch = Math.max(1, ...d.students.byBranch.map((b) => b.count));

  return (
    <DashboardLayout title="Insights">
      <div className="page-header"><div><h2>Insights</h2><p>Admissions, students and fee collection at a glance.</p></div></div>

      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 18 }}>
        <Stat label="Active students" value={d.students.total} />
        <Stat label="Collected (last 6 months)" value={inr(d.fees.collectedLast6Months)} />
        <Stat label="Fees pending" value={inr(d.fees.totalDue)} note={`${d.fees.studentsWithDues} student(s)`} />
        <Stat label="Admission enquiries" value={enqTotal} note={`${d.enquiries.byStatus.new || 0} new`} />
      </div>

      <div className="grid-2">
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}>Fee collection by month</h3>
          <Bars items={d.fees.monthly.map((m) => ({ label: monthLabel(m.month), value: m.total }))} format={inr} />
        </div>
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}>Enquiries per week</h3>
          <Bars items={d.enquiries.weekly.map((w) => ({ label: dayLabel(w.weekStart), value: w.count }))} />
          <div style={{ fontSize: 12, opacity: 0.65 }}>Weeks start on Monday.</div>
        </div>
      </div>

      <div className="grid-2" style={{ marginTop: 16 }}>
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}>Admissions funnel</h3>
          {Object.keys(STATUS_LABEL).map((k) => (
            <div key={k} style={{ marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span>{STATUS_LABEL[k]}</span><span>{d.enquiries.byStatus[k] || 0}</span></div>
              <div style={{ height: 8, borderRadius: 4, background: "rgba(128,128,128,.2)" }}><div style={{ width: `${enqTotal ? ((d.enquiries.byStatus[k] || 0) / enqTotal) * 100 : 0}%`, height: "100%", borderRadius: 4, background: "var(--brass, #1769e0)" }} /></div>
            </div>
          ))}
        </div>
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}>Students by branch</h3>
          {d.students.byBranch.length === 0 && <p style={{ opacity: 0.7 }}>No students yet.</p>}
          {d.students.byBranch.map((b) => (
            <div key={b.code + b.name} style={{ marginBottom: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span>{b.name}</span><span>{b.count}</span></div>
              <div style={{ height: 8, borderRadius: 4, background: "rgba(128,128,128,.2)" }}><div style={{ width: `${(b.count / maxBranch) * 100}%`, height: "100%", borderRadius: 4, background: "var(--ink, #102a56)" }} /></div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AdminInsights;
