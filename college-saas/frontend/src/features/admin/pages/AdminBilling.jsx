import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { Link } from "react-router-dom";
import WorkspaceIcon from "../../../components/ui/WorkspaceIcon";
import "../../../styles/billing-pricing.css";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import { useTenant } from "../../../context/TenantContext";

const SALES_EMAIL = import.meta.env.VITE_SALES_EMAIL || "";
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "-");
const inr = (n) => (n == null ? "Custom pricing" : `₹${n.toLocaleString("en-IN")}`);
const STATUS_LABEL = { trialing: "Free trial", active: "Active", past_due: "Payment failed", canceled: "Cancelled", suspended: "Suspended" };

const Meter = ({ label, used, limit }) => {
  const count = Number(used || 0);
  const limited = Number.isFinite(limit) && limit > 0;
  const pct = limited ? Math.min(100, Math.max(0, Math.round((count / limit) * 100))) : 0;
  return (
    <div className="billing-meter">
      <div className="billing-meter-label"><span>{label}</span><strong>{count.toLocaleString("en-IN")} / {limit == null ? "Unlimited" : limit.toLocaleString("en-IN")}</strong></div>
      {limited ? <progress aria-label={label} className={pct >= 90 ? "is-near-limit" : ""} max={100} value={pct} /> : <small>{limit == null ? "No account limit" : "No accounts available"}</small>}
    </div>
  );
};

const PLAN_DESCRIPTION = {starter:"Essential college management",growth:"Expanded academic and campus services",enterprise:"Tailored for larger institutions and groups"};
const PLAN_FEATURES = [["fees","Fee records & receipts"],["certificates","Certificates"],["onlineExams","Online exams"],["parentAlerts","Parent alerts"],["library","Library"],["hostel","Hostel"],["transport","Transport"],["campusTools","Campus operations"],["customDomain","Custom domain"],["prioritySupport","Priority support"]];

const AdminBilling = () => {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState("");
  const [waiting, setWaiting] = useState(false); // checkout opened, waiting for the payment to be confirmed
  const { refresh } = useTenant();
  const { showToast } = useToast();

  useEffect(() => {
    const controller = new AbortController();
    setLoadError("");
    api.get("/tenants/usage", { signal: controller.signal })
      .then((r) => setData(r.data.data))
      .catch((e) => { if (!controller.signal.aborted) setLoadError(apiErrorMessage(e)); });
    return () => controller.abort();
  }, [attempt]); // eslint-disable-line react-hooks/exhaustive-deps

  // After checkout opens in a new tab, ask the server every few seconds whether Razorpay confirms the payment.
  // The moment it does, the plan is active - no refresh and no one has to approve it.
  useEffect(() => {
    if (!waiting) return undefined;
    let tries = 0;
    const timer = setInterval(async () => {
      tries += 1;
      try {
        await api.post("/billing/sync");
        const r = await api.get("/tenants/usage");
        setData(r.data.data);
        if (r.data.data.status === "active") {
          clearInterval(timer);
          setWaiting(false);
          await refresh();
          showToast(`Payment received. Your ${r.data.data.planName} plan is active.`, "success");
        }
      } catch { /* keep trying */ }
      if (tries >= 60) { clearInterval(timer); setWaiting(false); } // stop after ~5 minutes
    }, 5000);
    return () => clearInterval(timer);
  }, [waiting]); // eslint-disable-line react-hooks/exhaustive-deps

  const subscribe = async (plan) => {
    setBusy(plan);
    const tab = window.open("", "_blank"); // opened now so the browser doesn't block it as a popup
    try {
      const res = await api.post("/billing/checkout", { plan });
      if (tab) { tab.location.href = res.data.data.checkoutUrl; setWaiting(true); }
      else window.location.href = res.data.data.checkoutUrl;
    } catch (e) { tab?.close(); showToast(apiErrorMessage(e), "error"); } finally { setBusy(""); }
  };
  const cancel = async () => {
    if (!window.confirm("Cancel at the end of the current billing period? Access continues until then.")) return;
    try { const res = await api.post("/billing/cancel"); showToast(res.data.message, "success"); }
    catch (e) { showToast(apiErrorMessage(e), "error"); }
  };

  if (!data) return <DashboardLayout title="Billing & Plan">
    <div className="page-header"><div><h2>Billing &amp; Plan</h2><p>Manage your college subscription.</p></div></div>
    {loadError ? <div className="card card-pad billing-load-error" role="alert"><p>{loadError}</p><button type="button" className="btn btn-secondary" onClick={() => setAttempt(n => n + 1)}>Retry</button></div> : <div className="loading-state" role="status"><span className="spinner" /> Loading plans…</div>}
  </DashboardLayout>;

  return (
    <DashboardLayout title="Billing & Plan">
      <div className="billing-page">
        <div className="page-header"><div><h2>Billing &amp; Plan</h2><p>Manage your subscription, account limits and available plans.</p></div></div>
        {waiting && <div role="status" className="billing-payment-status">
          <div><strong>Waiting for your payment…</strong><p>Complete payment in the other tab. This page updates when the server confirms it.</p></div>
          <button className="btn btn-secondary btn-sm" onClick={() => setWaiting(false)}>Stop waiting</button>
        </div>}
        <div className="billing-overview">
          <section className="card billing-summary">
            <div className="billing-summary-title"><span className="campus-icon-tile"><WorkspaceIcon name="wallet"/></span><div><h3>Current subscription</h3><p>College account</p></div><span className={`badge ${data.status==="active"?"badge-success":data.status==="trialing"?"badge-info":data.status==="past_due"?"badge-danger":"badge-warning"}`}>{STATUS_LABEL[data.status] || data.status}</span></div>
            <h4 className="billing-current-name">{data.planName} plan</h4>
            {data.status === "trialing" && <p>Trial ends <strong>{fmtDate(data.trialEndsAt)}</strong>{data.trialDaysLeft !== null && ` (${data.trialDaysLeft} days left)`}.</p>}
            {data.currentPeriodEnd && <p>{data.status === "canceled" ? "Access until" : data.autoRenews ? "Renews on" : "Paid until"} <strong>{fmtDate(data.currentPeriodEnd)}</strong>.</p>}
            {data.status === "active" && <button className="btn btn-secondary btn-sm" onClick={cancel}>Cancel subscription</button>}
          </section>
          <section className="card billing-summary">
            <div className="billing-summary-title"><span className="campus-icon-tile"><WorkspaceIcon name="users"/></span><div><h3>Account usage</h3><p>Active records against plan limits</p></div></div>
            <Meter label="Active students" used={data.usage.students} limit={data.limits.students} />
            <Meter label="Faculty" used={data.usage.faculty} limit={data.limits.faculty} />
          </section>
        </div>
        <div className="billing-section-heading"><h3>Available plans</h3><p>Review capacity and features before changing your subscription.</p></div>
        <div className="billing-plan-grid">
          {data.plans.map((p) => {
            const current = p.key === data.plan && data.status === "active";
            const recommended = p.key === "growth" && !current;
            const features = PLAN_FEATURES.filter(([key]) => p.features?.includes(key));
            return (
              <article key={p.key} className={`card billing-plan${current ? " is-current" : recommended ? " is-recommended" : ""}`}>
                <div className="billing-plan-top"><span className="campus-icon-tile"><WorkspaceIcon name={p.key === "enterprise"?"cap":p.key === "growth"?"chart":"book"}/></span>{current ? <span className="badge badge-success">Current plan</span> : recommended ? <span className="badge billing-label">Recommended</span> : null}</div>
                <h3>{p.name}</h3>
                <p className="billing-plan-description">{PLAN_DESCRIPTION[p.key]}</p>
                <div className="billing-price">{inr(p.priceInrMonthly)}{p.priceInrMonthly != null && <small> / month</small>}</div>
                <dl className="billing-plan-limits"><div><dt>Students</dt><dd>{p.limits.students?.toLocaleString("en-IN") ?? "Unlimited"}</dd></div><div><dt>Faculty</dt><dd>{p.limits.faculty?.toLocaleString("en-IN") ?? "Unlimited"}</dd></div></dl>
                {p.priceInrMonthly == null ? (SALES_EMAIL ? <a className="btn btn-secondary" href={`mailto:${SALES_EMAIL}?subject=Enterprise%20plan`}>Contact sales</a> : <Link className="btn btn-secondary" to="/demo?interest=sales">Contact sales</Link>) : (
                  <button className={`btn ${recommended ? "btn-primary":"btn-secondary"}`} disabled={current || Boolean(busy) || waiting} onClick={() => subscribe(p.key)}>
                    {current ? "Current plan" : busy === p.key ? "Opening checkout…" : `Choose ${p.name}`}
                  </button>
                )}
                <ul className="billing-feature-list"><li>College website &amp; academic management</li><li>Attendance, results &amp; parent portal</li>{features.map(([key,label])=><li key={key}>{label}</li>)}</ul>
              </article>
            );
          })}
        </div>
      </div>
    </DashboardLayout>
  );
};

export default AdminBilling;
