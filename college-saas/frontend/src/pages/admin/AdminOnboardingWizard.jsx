import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";

const STEPS = [
  { id: "structure", title: "Set up academic structure", detail: "Create departments and branches first. Student and faculty spreadsheets refer to their codes.", link: "/admin/departments", action: "Open departments" },
  { id: "faculty", title: "Import faculty and staff", detail: "Add departments, employee IDs and temporary passwords in the spreadsheet template.", link: "/admin/staff-access", action: "Open staff import" },
  { id: "students", title: "Import students", detail: "The student template supports parent contact, hostel/day-scholar and college-bus assignments.", link: "/admin/students?import=students", action: "Open student import" },
  { id: "fees", title: "Set up fee heads", detail: "Configure academic-year charges before the accounts team collects payments.", link: "/admin/fee-structure", action: "Open fee structure" },
  { id: "payments", title: "Connect online fee payments", detail: "Use your college Razorpay account and configure its payment webhook before accepting fees.", link: "/admin/online-payments", action: "Connect Razorpay" },
  { id: "alerts", title: "Configure parent alerts", detail: "Add provider credentials and send a consented test before enabling automated alerts.", link: "/admin/messaging", action: "Open alerts" },
];

export default function AdminOnboardingWizard() {
  const [checks, setChecks] = useState({});
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(0);
  const [error, setError] = useState("");
  const done = useMemo(() => STEPS.filter((step) => checks[step.id]).length, [checks]);

  useEffect(() => {
    let alive = true;
    Promise.allSettled([api.get("/branches"), api.get("/faculty"), api.get("/dashboard/admin-stats"), api.get("/fee-heads"), api.get("/online-fees/config"), api.get("/messaging")])
      .then((results) => {
        if (!alive) return;
        const value = (result) => result.status === "fulfilled" ? result.value.data?.data : null;
        const branches = value(results[0]); const faculty = value(results[1]); const stats = value(results[2]); const fees = value(results[3]); const payments = value(results[4]); const messaging = value(results[5]);
        setChecks({
          structure: Array.isArray(branches) && branches.length > 0,
          faculty: Array.isArray(faculty) && faculty.length > 0,
          students: Number(stats?.activeStudents || 0) > 0,
          fees: Array.isArray(fees) && fees.length > 0,
          payments: Boolean(payments?.enabled && payments?.configured),
          alerts: Boolean(messaging?.providers?.phone?.sms?.senderConfigured || messaging?.providers?.phone?.whatsapp?.senderConfigured),
        });
        if (results.every((result) => result.status === "rejected")) setError("Could not load setup status. You can still use the setup links below.");
      })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  return <DashboardLayout title="College setup wizard">
    <div className="page-header"><div><h2>College setup wizard</h2><p>Prepare a new college workspace in order: structure → staff → students → fees → parent alerts.</p></div></div>
    <section className="card" style={{ padding: 20, marginBottom: 18 }}>
      <strong>{loading ? "Checking setup…" : `${done} of ${STEPS.length} setup areas detected`}</strong>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={done} style={{ height: 8, borderRadius: 8, background: "var(--grey-200, #e5e7eb)", marginTop: 12 }}><div style={{ width: `${done / STEPS.length * 100}%`, height: "100%", borderRadius: 8, background: "var(--primary, #087f72)", transition: "width .2s" }} /></div>
      {error && <p role="status">{error}</p>}
    </section>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 14 }}>
      {STEPS.map((step, index) => <article className="card" key={step.id} style={{ padding: 18, border: active === index ? "2px solid var(--primary, #087f72)" : undefined }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><h3 style={{ marginTop: 0 }}>{index + 1}. {step.title}</h3><span aria-label={checks[step.id] ? "Detected" : "Needs setup"}>{checks[step.id] ? "✓" : "○"}</span></div>
        <p>{step.detail}</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Link className="btn btn-primary btn-sm" to={step.link}>{step.action}</Link><button type="button" className="btn btn-ghost btn-sm" onClick={() => setActive(index)}>{active === index ? "Selected" : "Focus step"}</button></div>
      </article>)}
    </div>
    <p style={{ marginTop: 18, color: "var(--grey-700)" }}>The wizard opens your existing tenant-scoped screens. Staff spreadsheets can be previewed before import. Student spreadsheets return a row-by-row import report, so review errors and warnings after upload.</p>
  </DashboardLayout>;
}
