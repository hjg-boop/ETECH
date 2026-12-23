import TableActions from "../../../components/ui/TableActions";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const inr = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

const AdminMessaging = () => {
  const { showToast } = useToast();
  const [d, setD] = useState(null);
  const [a, setA] = useState(null);
  const [saving, setSaving] = useState(false);
  const [test, setTest] = useState({ channel: "sms", to: "" });
  const [senderList, setSenderList] = useState("");
  const [preview, setPreview] = useState(null);
  const [ptmPreview, setPtmPreview] = useState(null);
  const [busy, setBusy] = useState("");
  const fail = (e) => showToast(apiErrorMessage(e), "error");

  const load = () => api.get("/messaging").then((r) => { setD(r.data.data); setA(r.data.data.alerts); setSenderList((r.data.data.alerts.whatsappNoticeSenders || []).join("\n")); }).catch(fail);
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const save = async () => {
    setSaving(true);
    try { await api.put("/messaging/alerts", { ...a, whatsappNoticeSenders: senderList }); showToast("Alert settings saved", "success"); load(); } catch (e) { fail(e); } finally { setSaving(false); }
  };
  const sendTest = async () => {
    setBusy("test");
    try { const r = await api.post("/messaging/test", test); showToast(r.data.message, r.data.success ? "success" : "error"); load(); } catch (e) { fail(e); } finally { setBusy(""); }
  };
  const refresh = async (id) => {
    setBusy(id);
    try {
      const response = await api.post(`/messaging/deliveries/${id}/refresh`);
      const updated = response.data.data;
      setD((previous) => ({ ...previous, deliveries: previous.deliveries.map((row) => row.id === id ? updated : row) }));
      showToast(response.data.message, "success");
    } catch (e) { fail(e); } finally { setBusy(""); }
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
  const previewPtmReminders = async () => { setBusy("ptm-preview"); try { const r = await api.post("/student-life/ptm/reminders", { dryRun: true }); setPtmPreview(r.data.data); } catch (e) { fail(e); } finally { setBusy(""); } };
  const sendPtmReminders = async () => { if (!window.confirm(`Send reminders for ${ptmPreview.due} meeting(s) scheduled in the next 24 hours?`)) return; setBusy("ptm-send"); try { const r = await api.post("/student-life/ptm/reminders"); showToast(`${r.data.data.sent} meeting reminder(s) sent`, "success"); setPtmPreview(null); } catch (e) { fail(e); } finally { setBusy(""); } };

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
          <label><input type="checkbox" disabled={!d.available} checked={a.parentAbsenceAlerts} onChange={set("parentAbsenceAlerts")} /> Send one daily absence alert after the cutoff (with corrections if attendance changes)</label>
          <label><input type="checkbox" disabled={!d.available} checked={a.parentResultAlerts} onChange={set("parentResultAlerts")} /> Tell parents when mid results are published</label>
          <label><input type="checkbox" disabled={!d.available} checked={a.parentFeeAlerts} onChange={set("parentFeeAlerts")} /> Allow fee reminders to parents</label>
          <label>Daily attendance cutoff (IST) <input type="time" required value={a.absenceCutoff||"17:00"} onChange={set("absenceCutoff")} /></label>
          <label>Late arrivals <select value={a.lateArrivalPolicy||"flag"} onChange={set("lateArrivalPolicy")}><option value="flag">Keep absence and flag late arrival</option><option value="auto">Convert to late after cutoff</option><option value="approval">Earlier period teacher approves</option></select></label>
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

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <h3 style={{ marginTop: 0 }}>WhatsApp to college notice board</h3>
        <p>After configuring the Twilio inbound webhook, messages from these approved numbers become college notices. Enter international numbers, one per line. Only admins can configure the sender list.</p>
        <label style={{ display: "grid", gap: 6 }}>Approved sender numbers<textarea rows={4} value={senderList} onChange={(e) => setSenderList(e.target.value)} placeholder="+919876543210" /></label>
        <small>Twilio webhook URL: <code>{window.location.origin.replace(/:\d+$/, "")}/api/messaging/whatsapp/inbound?tenant=&lt;college-slug&gt;</code>. Set TWILIO_AUTH_TOKEN on the backend. Twilio signature verification is required before notices are created.</small>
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

      <section className="card card-pad" style={{ marginTop: 16 }}>
        <h3>Delivery activity</h3>
        {Object.entries(d.providers.phone || {}).map(([channel, config]) => (
          <p key={channel}>{channel === "sms" ? "SMS" : "WhatsApp"} sender {config.senderConfigured ? "configured" : "not configured"}.
            {channel === "whatsapp" && (Object.values(config.templates).every(Boolean)
              ? " All alert templates configured."
              : ` Missing templates: ${Object.entries(config.templates).filter(([, ready]) => !ready).map(([event]) => event).join(", ")}.`)}
          </p>
        ))}
        {!d.deliveries?.length && <p>No phone messages recorded yet.</p>}
        <div style={{ overflowX: "auto" }}><table className="data-table"><thead><tr><th>When</th><th>Activity</th><th>Recipient</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>{d.deliveries?.map((row) => <tr key={row.id}>
            <td>{new Date(row.createdAt).toLocaleString()}</td><td>{row.event || row.channel} · {row.channel}</td><td>{row.recipient}</td>
            <td>{row.status === "sent" ? (row.provider === "twilio" ? "Accepted by Twilio" : row.provider === "msg91" ? "Accepted by MSG91" : "Simulated") : row.status}{row.error && <small> · {row.error}</small>}</td>
            <td><TableActions>{row.canRefresh && <button className="btn btn-secondary btn-sm" disabled={Boolean(busy)} onClick={() => refresh(row.id)}>Check status</button>}</TableActions></td>
          </tr>)}</tbody></table></div>
      </section>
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
      <div className="card card-pad" style={{ marginTop: 16 }}>
        <h3 style={{ marginTop: 0 }}>Parent-teacher meeting reminders</h3>
        <p style={{ marginTop: 0, fontSize: 14 }}>Preview and send SMS reminders for booked meetings in the next 24 hours. For automatic daily delivery, schedule the reminder API as a Render cron job using an admin token.</p>
        <button className="btn btn-secondary" onClick={previewPtmReminders} disabled={Boolean(busy)}>{busy === "ptm-preview" ? "Checking..." : "Preview meeting reminders"}</button>
        {ptmPreview && <span style={{ marginLeft: 10 }}>{ptmPreview.due} meeting(s) due for reminder</span>}
        {ptmPreview?.due > 0 && <button className="btn btn-primary" style={{ marginLeft: 10 }} onClick={sendPtmReminders} disabled={Boolean(busy)}>{busy === "ptm-send" ? "Sending..." : "Send now"}</button>}
      </div>
    </DashboardLayout>
  );
};

export default AdminMessaging;
