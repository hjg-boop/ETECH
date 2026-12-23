import React, { useState } from "react";
import api from "../../../services/api";
import { useAuth } from "../../../context/AuthContext";
import { useNavigate } from "react-router-dom";

export default function PasswordChange() {
  const [currentPassword, setCurrent] = useState("");
  const [newPassword, setNew] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const { logout } = useAuth();
  const navigate = useNavigate();

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      await api.put("/auth/change-password", { currentPassword, newPassword });
      await logout();
      navigate("/login", { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || "Password change failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="portal-auth-screen password-auth-screen">
      <section className="card password-auth-card" aria-labelledby="change-password-title">
        <header className="password-auth-heading">
          <h1 id="change-password-title">Change password</h1>
          <p>Set a new password to keep your account secure.</p>
        </header>
        {error && <div className="form-error" role="alert">{error}</div>}
        <form className="password-auth-form" onSubmit={handleSubmit} aria-busy={submitting}>
          <div className="field">
            <label htmlFor="current-password">Current password</label>
            <input id="current-password" type="password" autoComplete="current-password" required value={currentPassword} onChange={e => setCurrent(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="new-password">New password</label>
            <input id="new-password" type="password" autoComplete="new-password" minLength={12} required aria-describedby="new-password-help" value={newPassword} onChange={e => setNew(e.target.value)} />
            <small id="new-password-help">Use at least 12 characters.</small>
          </div>
          <button type="submit" className="btn btn-primary" disabled={submitting}>
            {submitting ? "Updating password..." : "Update password"}
          </button>
          <p className="password-auth-note">You will sign in again after updating your password.</p>
        </form>
      </section>
    </main>
  );
}
