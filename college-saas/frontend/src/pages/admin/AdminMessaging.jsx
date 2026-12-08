import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";

const inr = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

const AdminMessaging = () => {
  const { showToast } = useToast();
  const [d, setD] = useState(null);
  const [a, setA] = useState(null);
  const [saving, setSaving] = useState(false);
  const [test, setTest] = useState({ channel: "sms", to: "" });
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const fail = (e) => showToast(apiErrorMessage(e), "error");

  const load = () => api.get("/messaging").then((r) => { setD(r.data.data); setA(r.data.data.alerts); }).catch(fail);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    setSaving(true);
    try { await api.put("/messaging/alerts", a); showToast("Alert settings saved", "success"); load(); } catch (e) { fail(e); } finally { setSaving(false); }
  };
  const sendTest = async () => {
    setBusy("test");
    try { const r = await api.post("/messaging/test", test); showToast(r.data.message, r.data.success ? "success" : "error"); load(); } catch (e) { fail(e); } finally { setBusy(""); }
  };
  const doPreview = async () => {
    setBusy("preview");
    try { const r = await api.post("/messaging/fee-reminders", { dryRun: true }); setPreview(r.data.data); } catch (e) { fail(e); } finally { setBusy(""); }
  };
  const sendReminders = async () => {
    if (!window.confirm(`Send fee reminders to the parents of ${preview.students} student(s)? This uses your message allowance.`)) return;
    setBusy("send");
    try { const r = await api.post("/messaging/fee-reminders"); showToast(r.data.message, "success"); setPreview(null); load(); } catch (e) { fail(e); } finally { setBusy(""); }
  };

  if (!d || !a) return <DashboardLayout title="Alerts & Messaging"><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;
  const set = (k) => (e) => setA({ ...a, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
  const pct = d.usage.limit ? Math.min(100, Math.round((d.usage.used / d.usage.limit) * 100)) : 0;

  return (
    <DashboardLayout title="Alerts & Messaging">
      <div className="page-header"><div><h2>Alerts &amp; Messaging</h2><p>Choose which messages go to parents and to your office.</p></div></div>

      {(d.providers.sms === "console" || d.providers.email === "console") && (
        <div role="note" style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 10, fontSize: 14, background: "rgba(245,158,11,.12)", border: "1px solid rgba(245,158,11,.4)" }}>
          <strong>Message delivery is not connected on this server yet.</strong> {d.providers.email === "console" && "Emails are only logged, not sent. "}{d.providers.sms === "console" && "SMS/WhatsApp are only logged, not sent. "}
          The platform owner connects a provider in the server settings (see SAAS.md).
        </div>
      )}

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Parent alerts (SMS / WhatsApp)</h3>
        {!d.available && <p style={{ color: "#b45309" }}>Parent alerts are available on the Growth plan and above. <a href="/admin/billing">View plans</a></p>}
        <div style={{ display: "grid", gap: 10, opacity: d.available ? 1 : 0.55 }}>
          <label><input type="checkbox" disabled={!d.available} checked={a.parentResultAlerts} onChange={set("parentResultAlerts")} /> Tell parents when mid results are published</label>
          <label><input type="checkbox" disabled={!d.available} checked={a.parentFeeAlerts} onChange={set("parentFeeAlerts")} /> Allow fee reminders to parents</label>
          <label>Send as&nbsp;
            <select disabled={!d.available} value={a.parentChannel} onChange={set("parentChannel")}><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option></select>
          </label>
        </div>
        {d.available && (
          <div style={{ marginTop: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: 14 }}><span>Messages used this month</span><span>{d.usage.used} / {d.usage.limit ?? "unlimited"}</span></div>
            <div style={{ height: 8, borderRadius: 4, background: "rgba(128,128,128,.2)", marginTop: 4 }}><div style={{ width: `${d.usage.limit ? pct : 4}%`, height: "100%", borderRadius: 4, background: pct >= 90 ? "#dc2626" : "var(--primary, #2563eb)" }} /></div>
          </div>
        )}
        <p style={{ fontSize: 12.5, opacity: 0.75, marginBottom: 0 }}>Parents are reached on the Parent phone saved on each student. In India, SMS needs a registered sender and approved templates (TRAI DLT), and WhatsApp business messages need approved templates - your platform provider sets this up.</p>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>Office alerts</h3>
        <label><input type="checkbox" checked={a.emailOnEnquiry} onChange={set("emailOnEnquiry")} /> Email me when someone sends an admission enquiry (to your college email in Settings)</label>
      </div>

      <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? "Saving..." : "Save settings"}</button>

      <div className="card card-pad" style={{ marginTop: 20 }}>
        <h3 style={{ marginTop: 0 }}>Send a test message</h3>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <select value={test.channel} onChange={(e) => setTest({ ...test, channel: e.target.value })}><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select>
          <input style={{ minWidth: 240 }} placeholder={test.channel === "email" ? "name@example.com" : "Mobile number"} value={test.to} onChange={(e) => setTest({ ...test, to: e.target.value })} />
          <button className="btn btn-secondary" onClick={sendTest} disabled={!test.to || busy === "test"}>{busy === "test" ? "Sending..." : "Send test"}</button>
        </div>
      </div>

      <div className="card card-pad" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>Fee reminders</h3>
        <p style={{ marginTop: 0, fontSize: 14 }}>Message the parents of every active student who has fees pending. Parents with several children get one message.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button className="btn btn-secondary" onClick={doPreview} disabled={busy === "preview"}>{busy === "preview" ? "Checking..." : "Preview who will be messaged"}</button>
          {preview && <span>{preview.students} student(s) with {inr(preview.totalDue)} pending</span>}
          {preview && preview.students > 0 && <button className="btn btn-primary" disabled={!preview.enabled || busy === "send"} onClick={sendReminders}>{busy === "send" ? "Sending..." : "Send reminders"}</button>}
        </div>
        {preview && !preview.enabled && <p style={{ color: "#b45309", fontSize: 13 }}>Turn on "Allow fee reminders to parents" above and save first.</p>}
      </div>
    </DashboardLayout>
  );
};

export default AdminMessaging;
