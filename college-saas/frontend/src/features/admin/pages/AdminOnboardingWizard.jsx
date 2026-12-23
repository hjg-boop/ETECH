import React, { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";

const STEPS = [
  { id: "structure", title: "Departments and branches", detail: "Source check: at least one department and branch exists.", link: "/admin/departments", action: "Open departments" },
  { id: "subjects", title: "Subjects mapped to faculty", detail: "Checks that subjects have faculty assignments and class assignments exist.", link: "/admin/subjects", action: "Open subjects" },
  { id: "faculty", title: "Faculty accounts", detail: "Source check: at least one faculty record exists.", link: "/admin/faculty", action: "Open faculty" },
  { id: "students", title: "Active students", detail: "Source check: at least one active student exists.", link: "/admin/students?import=students", action: "Open students" },
  { id: "fees", title: "Fee rules", detail: "Source check: one or more fee heads exist.", link: "/admin/fee-structure", action: "Open fee structure" },
  { id: "payments", title: "Payment verification", detail: "Requires enabled gateway credentials and at least one captured online payment.", link: "/admin/online-payments", action: "Open payments" },
  { id: "alerts", title: "Parent alert delivery", detail: "Requires at least one provider-confirmed delivered SMS/WhatsApp message.", link: "/admin/messaging", action: "Open alerts" },
];

export default function AdminOnboardingWizard() {
  const [checks, setChecks] = useState({});
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(0);
  const [error, setError] = useState("");
  const [ready, setReady] = useState(false);
  const done = useMemo(() => STEPS.filter((step) => checks[step.id]?.ok).length, [checks]);

  useEffect(() => {
    let alive = true;
    api.get("/setup/readiness")
      .then(({ data }) => {
        if (!alive) return;
        const payload = data?.data || {};
        setChecks(Object.fromEntries((payload.checks || []).map((item) => [item.id, item])));
        setReady(Boolean(payload.readyToGoLive));
      })
      .catch((e) => { if (alive) setError(apiErrorMessage(e) || "Could not load verified setup checks."); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  return <DashboardLayout title="College setup wizard">
    <div className="page-header"><div><h2>College setup wizard</h2><p>Prepare a new college workspace in order: structure → staff → students → fees → parent alerts.</p></div></div>
    <section className="card" style={{ padding: 20, marginBottom: 18 }}>
      <strong>{loading ? "Checking setup…" : ready ? "Ready to go live — required checks verified" : `${done} of ${STEPS.length} launch checks verified`}</strong>
      <div role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={done} style={{ height: 8, borderRadius: 8, background: "var(--grey-200, #e5e7eb)", marginTop: 12 }}><div style={{ width: `${done / STEPS.length * 100}%`, height: "100%", borderRadius: 8, background: "var(--primary, #087f72)", transition: "width .2s" }} /></div>
      {error && <p role="status">{error}</p>}
    </section>
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 240px), 1fr))", gap: 14 }}>
      {STEPS.map((step, index) => <article className="card" key={step.id} style={{ padding: 18, border: active === index ? "2px solid var(--primary, #087f72)" : undefined }}>
        <div style={{ display: "flex", justifyContent: "space-between", gap: 8 }}><h3 style={{ marginTop: 0 }}>{index + 1}. {step.title}</h3><span style={{ color: checks[step.id]?.ok ? "#16a34a" : "#dc2626", fontWeight: 700 }} aria-label={checks[step.id]?.ok ? "Verified" : "Needs attention"}>{checks[step.id]?.ok ? "✓ Verified" : "! Needs setup"}</span></div>
        <p>{checks[step.id]?.detail || step.detail}</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><Link className="btn btn-primary btn-sm" to={step.link}>{step.action}</Link><button type="button" className="btn btn-ghost btn-sm" onClick={() => setActive(index)}>{active === index ? "Selected" : "Focus step"}</button></div>
      </article>)}
    </div>
    <p><Link className="btn" to="/admin/erp-import">Migrate from another ERP</Link></p>
    <p style={{ marginTop: 18, color: "var(--grey-700)" }}>The wizard opens your existing tenant-scoped screens. Staff spreadsheets can be previewed before import. Student spreadsheets return a row-by-row import report, so review errors and warnings after upload.</p>
  </DashboardLayout>;
}
