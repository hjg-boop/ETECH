import React, { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { PLATFORM_NAME } from "./Landing";
import "./marketing.css";

const API_URL = import.meta.env.VITE_API_URL || "http://localhost:5000/api";

export default function DemoRequest() {
  const [params] = useSearchParams();
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const interest = params.get("interest") === "sales" ? "sales" : "demo";
  const submit = async (event) => {
    event.preventDefault(); setBusy(true); setError("");
    const body = Object.fromEntries(new FormData(event.currentTarget));
    body.interest = interest;
    try {
      const response = await fetch(`${API_URL}/demo-requests`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.message || "We could not send your request. Please try again.");
      setSent(true);
    } catch (failure) { setError(failure.message || "We could not send your request. Please try again."); }
    finally { setBusy(false); }
  };

  return <div className="mk"><div className="mk-wrap">
    <nav className="mk-nav"><Link to="/" className="mk-brand">{PLATFORM_NAME}</Link><Link className="mk-btn" to="/signup">Start free trial</Link></nav>
    <main className="mk-section" style={{ maxWidth: 760, margin: "40px auto" }}>
      <div className="mk-card" style={{ padding: 28 }}>
        {!sent ? <>
          <span className="mk-ribbon">COLLEGE ONBOARDING</span>
          <h1 style={{ marginTop: 12 }}>Request a Campus Cloud demo</h1>
          <p>Tell us about your college. Our team will review your request and follow up with you.</p>
          <form onSubmit={submit} style={{ display: "grid", gap: 12 }}>
            <label className="mk-field">College name<input name="collegeName" required minLength={2} maxLength={160} autoComplete="organization" /></label>
            <label className="mk-field">Your name<input name="contactName" required minLength={2} maxLength={120} autoComplete="name" /></label>
            <label className="mk-field">Work email<input name="email" type="email" required maxLength={254} autoComplete="email" /></label>
            <label className="mk-field">Phone number (optional)<input name="phone" type="tel" maxLength={32} autoComplete="tel" /></label>
            <label className="mk-field">What would you like to see?<textarea name="message" rows={4} maxLength={2000} /></label>
            <label aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>Leave this field empty<input name="website" tabIndex={-1} autoComplete="off" /></label>
            {error && <p role="alert" className="form-error">{error}</p>}
            <button className="mk-btn mk-btn-primary" disabled={busy}>{busy ? "Sending…" : "Request demo"}</button>
          </form>
        </> : <div role="status"><h1>Request received</h1><p>Thank you. Your request is in the Campus Cloud onboarding queue.</p><Link className="mk-btn mk-btn-primary" to="/">Back to Campus Cloud</Link></div>}
      </div>
    </main>
    <footer className="mk-foot"><Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link></footer>
  </div></div>;
}
