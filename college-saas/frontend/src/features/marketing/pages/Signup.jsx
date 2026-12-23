import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiErrorMessage } from "../../../services/api";
import { rootDomain } from "../../../utils/tenant";
import { PLATFORM_NAME } from "./Landing";
import "./marketing.css";

const slugify = (name) => name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 30);

const Signup = () => {
  const [form, setForm] = useState({ collegeName: "", slug: "", adminName: "", email: "", password: "", partnerCode:"", acceptTerms: false });
  const [slugTouched, setSlugTouched] = useState(false);
  const [slugState, setSlugState] = useState({ checking: false, available: null, reason: "" });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null);

  const set = (k) => (e) => {
    const value = e.target.value;
    setForm((f) => ({ ...f, [k]: value, ...(k === "collegeName" && !slugTouched ? { slug: slugify(value) } : {}) }));
  };

  // debounce the availability check
  useEffect(() => {
    if (form.slug.length < 3) { setSlugState({ checking: false, available: null, reason: "" }); return undefined; }
    setSlugState((s) => ({ ...s, checking: true }));
    const t = setTimeout(async () => {
      try {
        const r = await api.get(`/tenants/slug-available/${encodeURIComponent(form.slug)}`);
        setSlugState({ checking: false, available: r.data.data.available, reason: r.data.data.reason || "" });
      } catch { setSlugState({ checking: false, available: null, reason: "" }); }
    }, 400);
    return () => clearTimeout(t);
  }, [form.slug]);

  const submit = async (e) => {
    e.preventDefault();
    setError(""); setSubmitting(true);
    try {
      const r = await api.post("/tenants/signup", form);
      setDone(r.data.data);
    } catch (err) { setError(apiErrorMessage(err)); } finally { setSubmitting(false); }
  };

  const address = rootDomain ? `${form.slug || "your-college"}.${rootDomain}` : `…?tenant=${form.slug || "your-college"}`;

  return (
    <div className="mk mk-signup">
      <div className="mk-wrap">
        <nav className="mk-nav"><Link to="/" className="mk-brand">{PLATFORM_NAME}</Link></nav>

        {done ? (
          <div className="mk-form mk-card" style={{ textAlign: "center" }}>
            <h2 style={{ marginTop: 0 }}>{done.name} is ready 🎉</h2>
            <p>Sign in with the email and password you just chose. We also sent a confirmation link to {form.email} - please confirm it.</p>
            {done.devVerifyUrl && <p className="mk-hint">Development only: <a href={done.devVerifyUrl}>confirm email now</a></p>}
            <p><strong>{done.portalUrl.replace(/^https?:\/\//, "").split("/")[0]}</strong></p>
            <a className="mk-btn mk-btn-primary" href={done.portalUrl}>Open my portal</a>
            <p className="mk-hint">Bookmark this address - it's where your staff and students sign in.</p>
          </div>
        ) : (
          <form className="mk-form" onSubmit={submit}>
            <h1 style={{ marginBottom: 4 }}>Create your college portal</h1>
            <p className="mk-sub">Free trial, no card needed.</p>

            <div className="mk-field"><label>College name</label><input value={form.collegeName} onChange={set("collegeName")} required minLength={3} /></div>
            <div className="mk-field">
              <label>Portal address</label>
              <input value={form.slug} onChange={(e) => { setSlugTouched(true); setForm({ ...form, slug: e.target.value.toLowerCase() }); }} required />
              <div className="mk-hint">
                {address}{" "}
                {slugState.checking && "· checking…"}
                {!slugState.checking && slugState.available === true && <span className="mk-ok">· available</span>}
                {!slugState.checking && slugState.available === false && <span className="mk-bad">· {slugState.reason || "not available"}</span>}
              </div>
            </div>
            <div className="mk-field"><label>Your name (administrator)</label><input value={form.adminName} onChange={set("adminName")} required /></div>
            <div className="mk-field"><label>Work email</label><input type="email" value={form.email} onChange={set("email")} required /></div>
            <div className="mk-field"><label>Password ({form.partnerCode ? "12+" : "8+"} characters)</label><input type="password" value={form.password} onChange={set("password")} required minLength={form.partnerCode ? 12 : 8} autoComplete="new-password" /></div>

            <div className="mk-field"><label>Partner invitation code (optional)</label><input autoComplete="off" value={form.partnerCode} onChange={set("partnerCode")}/></div>
            <label style={{ display: "flex", gap: 8, alignItems: "flex-start", fontSize: 14, margin: "4px 0 14px" }}>
              <input type="checkbox" checked={form.acceptTerms} onChange={(e) => setForm({ ...form, acceptTerms: e.target.checked })} required style={{ marginTop: 3 }} />
              <span>I agree to the <Link to="/terms" target="_blank">Terms of Service</Link> and <Link to="/privacy" target="_blank">Privacy Policy</Link>.</span>
            </label>
            {error && <div className="mk-bad" role="alert" style={{ marginBottom: 12 }}>{error}</div>}
            <button className="mk-btn mk-btn-primary" type="submit" disabled={submitting || slugState.available === false || !form.acceptTerms}>
              {submitting ? "Creating…" : "Create portal"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
};

export default Signup;
