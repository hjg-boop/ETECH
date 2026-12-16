import React, { useState } from "react";
import { Link } from "react-router-dom";
import { PLATFORM_NAME } from "./Landing";
import api, { apiErrorMessage } from "../../services/api";
import "./marketing.css";

export default function CollegeAdmissionApply() {
  const [busy, setBusy] = useState(false);
  const [application, setApplication] = useState(() => { try { return JSON.parse(sessionStorage.getItem("collegeAdmissionApplication") || "null"); } catch { return null; } });
  const [error, setError] = useState("");
  async function submit(event) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError("");
    try {
      const form = new FormData(event.currentTarget);
      const { data } = await api.post("/enquiries/apply", form);
      setApplication(data.data);
      sessionStorage.setItem("collegeAdmissionApplication", JSON.stringify(data.data));
      event.currentTarget.reset();
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }
  async function refreshFee() {
    if (!application) return;
    setBusy(true); setError("");
    try {
      const { data } = await api.post("/enquiries/application/status", application);
      const next = { ...application, ...data.data };
      setApplication(next); sessionStorage.setItem("collegeAdmissionApplication", JSON.stringify(next));
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }
  async function payApplicationFee() {
    if (!application || busy) return;
    setBusy(true); setError("");
    try {
      if (!window.Razorpay) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script"); script.src = "https://checkout.razorpay.com/v1/checkout.js";
          script.onload = resolve; script.onerror = () => reject(new Error("Secure payment checkout could not be loaded.")); document.body.appendChild(script);
        });
      }
      const orderResponse = await api.post("/enquiries/application/payment/order", application);
      const order = orderResponse.data.data;
      const checkout = new window.Razorpay({
        key: order.keyId, amount: order.amount, currency: order.currency, name: order.collegeName,
        description: `Application fee ${application.applicationNumber}`, order_id: order.orderId,
        theme: { color: "#087f72" },
        handler: async (payment) => {
          try {
            const verified = await api.post("/enquiries/application/payment/verify", { ...application, ...payment });
            const next = { ...application, feeStatus: verified.data.data.feeStatus };
            setApplication(next); sessionStorage.setItem("collegeAdmissionApplication", JSON.stringify(next));
          } catch (failure) { setError(apiErrorMessage(failure)); }
          finally { setBusy(false); }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      checkout.on("payment.failed", (failure) => { setError(failure.error?.description || "Payment did not complete. Refresh status before trying again."); setBusy(false); });
      checkout.open();
    } catch (failure) { setError(apiErrorMessage(failure)); setBusy(false); }
  }
  return <div className="mk"><div className="mk-wrap">
    <nav className="mk-nav"><Link to="/" className="mk-brand">{PLATFORM_NAME}</Link><Link to="/" className="mk-btn">College home</Link></nav>
    <main className="mk-section" style={{ maxWidth: 760, margin: "32px auto" }}><div className="mk-card" style={{ padding: 28 }}>
      {!application ? <>
        <span className="mk-ribbon">ONLINE ADMISSIONS</span><h1 style={{ marginTop: 12 }}>Apply to this college</h1>
        <p>Submit your details and one supporting document. The admissions team will contact you using the details below.</p>
        <form onSubmit={submit} style={{ display: "grid", gap: 12 }}>
          <label className="mk-field">Applicant name<input name="name" required minLength={2} maxLength={100} autoComplete="name" /></label>
          <label className="mk-field">Email<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
          <label className="mk-field">Phone<input name="phone" type="tel" required maxLength={32} autoComplete="tel" /></label>
          <label className="mk-field">Course applied for<input name="course" required maxLength={120} /></label>
          <label className="mk-field">Previous qualification<input name="qualification" maxLength={120} placeholder="e.g. Intermediate / 12th" /></label>
          <label className="mk-field">Parent or guardian name<input name="guardianName" maxLength={120} /></label>
          <label className="mk-field">Parent or guardian phone<input name="parentPhone" type="tel" maxLength={32} /></label>
          <label className="mk-field">Supporting document (PDF, DOC, DOCX; max 25 MB)<input name="document" type="file" required accept=".pdf,.doc,.docx" /></label>
          <p style={{ fontSize: 13 }}>By submitting, you authorize the college to contact you about this application.</p>
          {error && <p role="alert" className="form-error">{error}</p>}
          <button className="mk-btn mk-btn-primary" disabled={busy}>{busy ? "Submitting…" : "Submit application"}</button>
        </form>
      </> : <div role="status"><h1>Application submitted</h1><p>Save this reference number and private access key. The access key is needed to check your payment status.</p><strong style={{ fontSize: 22 }}>{application.applicationNumber}</strong><p><small>Private access key: {application.accessToken}</small></p>
        {application.feeStatus === "paid" ? <p>Application fee paid. Your receipt status is recorded.</p> : Number(application.feeAmount) > 0 ? <><p>Application fee: ₹{Number(application.feeAmount).toLocaleString("en-IN")} · Status: {application.feeStatus}</p><button type="button" className="mk-btn mk-btn-primary" disabled={busy} onClick={payApplicationFee}>{busy ? "Opening secure checkout…" : "Pay application fee"}</button></> : <p>No application fee is due yet. If the college sets a fee, use “Refresh fee status” to see it.</p>}
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}><button type="button" className="mk-btn" disabled={busy} onClick={refreshFee}>{busy ? "Checking…" : "Refresh fee status"}</button><Link className="mk-btn" to="/">College home</Link></div>
        {error && <p role="alert" className="form-error">{error}</p>}
      </div>}
    </div></main>
    <footer className="mk-foot"><Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link></footer>
  </div></div>;
}
