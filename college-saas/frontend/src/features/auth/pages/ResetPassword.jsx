import React, { useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api, { apiErrorMessage } from "../../../services/api";
import { SITE } from "../../../config/siteConfig";

const ResetPassword = () => {
  const { token } = useParams();
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setError("");
    if (password !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/auth/reset-password/${token}`, { password });
      setDone(true);
      setTimeout(() => navigate("/login"), 1500);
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
          <h1 id="password-page-title">Set a new password</h1>
          <p>Enter and confirm your new password.</p>
        </header>
        {error && <div className="form-error" role="alert">{error}</div>}
        {done ? (
          <p className="password-auth-status" role="status">Password reset. Redirecting to login...</p>
        ) : (
          <form className="password-auth-form" onSubmit={handleSubmit} aria-busy={submitting}>
            <div className="field">
              <label htmlFor="reset-new-password">New password</label>
              <input id="reset-new-password" type="password" autoComplete="new-password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="reset-confirm-password">Confirm new password</label>
              <input id="reset-confirm-password" type="password" autoComplete="new-password" required minLength={6} value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </div>
            <button
              className={`btn btn-primary${submitting ? " is-loading" : ""}`}
              type="submit"
              disabled={submitting}
              aria-busy={submitting}
            >
              {submitting ? "Saving..." : "Reset password"}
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

export default ResetPassword;
