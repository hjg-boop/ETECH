import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import { useTenant } from "../../context/TenantContext";

const SALES_EMAIL = import.meta.env.VITE_SALES_EMAIL || "";
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" }) : "-");
const inr = (n) => (n == null ? "Custom" : `₹${n.toLocaleString("en-IN")}`);
const STATUS_LABEL = { trialing: "Free trial", active: "Active", past_due: "Payment failed", canceled: "Cancelled", suspended: "Suspended" };

const Meter = ({ label, used, limit }) => {
  const pct = limit ? Math.min(100, Math.round((used / limit) * 100)) : 0;
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}>
        <span>{label}</span><span>{used} / {limit ?? "Unlimited"}</span>
      </div>
      <div style={{ height: 8, borderRadius: 4, background: "rgba(128,128,128,.2)", marginTop: 4 }}>
        <div style={{ width: limit ? `${pct}%` : "6%", height: "100%", borderRadius: 4, background: pct >= 90 ? "#dc2626" : "var(--primary, #2563eb)" }} />
      </div>
    </div>
  );
};

const AdminBilling = () => {
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState("");
  const [waiting, setWaiting] = useState(false); // checkout opened, waiting for the payment to be confirmed
  const { refresh } = useTenant();
  const { showToast } = useToast();

  useEffect(() => {
    api.get("/tenants/usage").then((r) => setData(r.data.data)).catch((e) => showToast(apiErrorMessage(e), "error"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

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

  if (!data) return <DashboardLayout title="Billing & Plan"><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  return (
    <DashboardLayout title="Billing & Plan">
      <div className="page-header"><div><h2>Billing & Plan</h2><p>Your subscription, usage and available plans.</p></div></div>

      {waiting && (
        <div role="status" style={{ marginBottom: 16, padding: "12px 16px", borderRadius: 10, background: "rgba(37,99,235,.10)", border: "1px solid rgba(37,99,235,.35)" }}>
          <strong>Waiting for your payment...</strong> Complete the payment in the other tab. This page updates by itself as soon as it is confirmed.
          <button className="btn btn-ghost btn-sm" style={{ marginLeft: 10 }} onClick={() => setWaiting(false)}>Stop waiting</button>
        </div>
      )}
      <div className="grid-2" style={{ marginBottom: 24 }}>
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}>{data.planName} plan <span className="badge badge-info">{STATUS_LABEL[data.status] || data.status}</span></h3>
          {data.status === "trialing" && <p>Trial ends <strong>{fmtDate(data.trialEndsAt)}</strong>{data.trialDaysLeft !== null && ` (${data.trialDaysLeft} days left)`}.</p>}
          {data.currentPeriodEnd && <p>{data.status === "canceled" ? "Access until" : data.autoRenews ? "Renews on" : "Paid until"} <strong>{fmtDate(data.currentPeriodEnd)}</strong>.</p>}
          {data.status === "active" && <button className="btn btn-secondary btn-sm" onClick={cancel}>Cancel subscription</button>}
        </div>
        <div className="card card-pad">
          <h3 style={{ marginTop: 0 }}>Usage</h3>
          <Meter label="Active students" used={data.usage.students} limit={data.limits.students} />
          <Meter label="Faculty" used={data.usage.faculty} limit={data.limits.faculty} />
        </div>
      </div>

      <div className="grid-cards">
        {data.plans.map((p) => {
          const current = p.key === data.plan && data.status === "active";
          return (
            <div key={p.key} className="card card-pad">
              <h3 style={{ marginTop: 0 }}>{p.name}</h3>
              <p style={{ fontSize: 26, margin: "4px 0" }}>{inr(p.priceInrMonthly)}{p.priceInrMonthly != null && <small style={{ fontSize: 13 }}> / month</small>}</p>
              <p style={{ margin: "8px 0 16px", fontSize: 14 }}>
                Up to {p.limits.students ?? "unlimited"} students · {p.limits.faculty ?? "unlimited"} faculty
              </p>
              {p.priceInrMonthly == null ? (
                <a className="btn btn-secondary" href={SALES_EMAIL ? `mailto:${SALES_EMAIL}?subject=Enterprise plan` : "#"}>Contact sales</a>
              ) : (
                <button className="btn btn-primary" disabled={current || busy === p.key} onClick={() => subscribe(p.key)}>
                  {current ? "Current plan" : busy === p.key ? "Opening checkout..." : `Choose ${p.name}`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </DashboardLayout>
  );
};

export default AdminBilling;
