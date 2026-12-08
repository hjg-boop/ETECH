import React, { useState } from "react";
import api, { apiErrorMessage } from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useToast } from "../context/ToastContext";

// Shown to a new college admin until the email address is confirmed.
const VerifyEmailBanner = () => {
  const { user, refreshUser } = useAuth();
  const { showToast } = useToast();
  const [busy, setBusy] = useState(false);
  if (!user || user.emailVerified !== false) return null;

  const resend = async () => {
    setBusy(true);
    try {
      const r = await api.post("/auth/resend-verification");
      showToast(r.data.message, "success");
      if (r.data.data?.devVerifyUrl) console.info("Dev verify link:", r.data.data.devVerifyUrl);
    } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setBusy(false); }
  };
  const check = async () => {
    setBusy(true);
    try { const u = await refreshUser(); showToast(u.emailVerified === false ? "Not confirmed yet. Open the link in your email." : "Email confirmed. Thank you!", u.emailVerified === false ? "error" : "success"); }
    catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setBusy(false); }
  };
  return (
    <div role="alert" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", padding: "10px 14px", marginBottom: 16, borderRadius: 10, fontSize: 14, background: "rgba(37,99,235,.10)", border: "1px solid rgba(37,99,235,.35)" }}>
      <strong>Please confirm your email address.</strong>
      <span>We sent a link to {user.email}. Billing and message sending unlock once it is confirmed.</span>
      <button className="btn btn-secondary btn-sm" onClick={resend} disabled={busy}>Resend email</button>
      <button className="btn btn-ghost btn-sm" onClick={check} disabled={busy}>I've confirmed it</button>
    </div>
  );
};

export default VerifyEmailBanner;
