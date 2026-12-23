import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { useTenant } from "../../context/TenantContext";

// Slim notice above every dashboard page: trial countdown, payment problems, read-only mode.
const box = (tone) => ({
  display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, padding: "10px 14px", marginBottom: 16, borderRadius: 10, fontSize: 14,
  background: tone === "danger" ? "rgba(220,38,38,.10)" : "rgba(245,158,11,.12)",
  border: `1px solid ${tone === "danger" ? "rgba(220,38,38,.35)" : "rgba(245,158,11,.40)"}`,
});

const SubscriptionBanner = () => {
  const { user } = useAuth();
  const { accessLevel } = useTenant();
  const [usage, setUsage] = useState(null);
  const isAdmin = user?.role === "admin";

  useEffect(() => {
    if (isAdmin) api.get("/tenants/usage").then((r) => setUsage(r.data.data)).catch(() => {});
  }, [isAdmin]);

  if (accessLevel === "readonly") {
    return (
      <div style={box("danger")} role="alert">
        <strong>Read-only mode.</strong>
        <span>This college's subscription has ended, so changes are paused. Your data is safe.</span>
        {isAdmin ? <Link to="/admin/billing">Renew now</Link> : <span>Please ask your administrator to renew.</span>}
      </div>
    );
  }
  if (!isAdmin || !usage) return null;

  if (usage.status === "past_due") {
    return (
      <div style={box("danger")} role="alert">
        <strong>Payment failed.</strong><span>Update your payment method to avoid interruption.</span>
        <Link to="/admin/billing">Fix billing</Link>
      </div>
    );
  }
  if (usage.status === "active" && !usage.autoRenews && usage.periodDaysLeft !== null && usage.periodDaysLeft <= 7) {
    return (
      <div style={box("warn")}>
        <strong>{usage.periodDaysLeft < 0 ? "Your paid period has ended." : `Your plan is paid until ${new Date(usage.currentPeriodEnd).toLocaleDateString()} (${usage.periodDaysLeft} day${usage.periodDaysLeft === 1 ? "" : "s"} left).`}</strong>
        <span>Renew to avoid interruption.</span>
        <Link to="/admin/billing">Renew</Link>
      </div>
    );
  }
  if (usage.status === "trialing" && usage.trialDaysLeft !== null && usage.trialDaysLeft <= 7) {
    return (
      <div style={box("warn")}>
        <strong>{usage.trialDaysLeft === 0 ? "Your trial ends today." : `${usage.trialDaysLeft} day${usage.trialDaysLeft === 1 ? "" : "s"} left in your trial.`}</strong>
        <span>Choose a plan to keep everything running.</span>
        <Link to="/admin/billing">View plans</Link>
      </div>
    );
  }
  return null;
};

export default SubscriptionBanner;
