import React, { useState } from "react";
import { Link } from "react-router-dom";
import api, { apiErrorMessage } from "../../../services/api";
import { SITE } from "../../../config/siteConfig";

const ForgotPassword = () => {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [devUrl, setDevUrl] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const res = await api.post("/auth/forgot-password", { email });
      setSent(true);
      if (res.data?.data?.devResetUrl) setDevUrl(res.data.data.devResetUrl);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="portal-auth-screen password-auth-screen">
      <section className="card password-auth-card" aria-labelledby="password-page-title">
        <header className="password-auth-heading">
          <p className="password-auth-brand">{SITE.shortName}</p>
          <h1 id="password-page-title">Reset your password</h1>
          <p>Enter your college email to receive a password reset link.</p>
        </header>

        {error && <div className="form-error" role="alert">{error}</div>}

        {sent ? (
          <div className="password-auth-status" role="status">
            <p>If that email exists in our system, a reset link has been sent to it.</p>
            {devUrl && (
              <p className="password-auth-dev-link">
                Development mode - use this link directly: <Link to={devUrl.replace(window.location.origin, "")}>{devUrl}</Link>
              </p>
            )}
          </div>
        ) : (
          <form className="password-auth-form" onSubmit={handleSubmit} aria-busy={submitting}>
            <div className="field">
              <label htmlFor="reset-email">Email</label>
              <input id="reset-email" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@college.edu" />
            </div>
            <button
              className={`btn btn-primary${submitting ? " is-loading" : ""}`}
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting ? "Sending..." : "Send reset link"}
            </button>
          </form>
        )}

        <p className="password-auth-back">
          <Link to="/login">&larr; Back to login</Link>
        </p>
      </section>
    </main>
  );
};

export default ForgotPassword;
