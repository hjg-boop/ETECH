import React, { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";

const STATUS = { created: "Started", processing: "Confirming", paid: "Paid", failed: "Needs attention" };

const AdminOnlinePayments = () => {
  const { showToast } = useToast();
  const [cfg, setCfg] = useState(null);
  const [orders, setOrders] = useState([]);
  const [f, setF] = useState({ keyId: "", keySecret: "", webhookSecret: "", enabled: false });
  const [saving, setSaving] = useState(false);
  const fail = (e) => showToast(apiErrorMessage(e), "error");

  const load = useCallback(async () => {
    try {
      const [c, o] = await Promise.all([api.get("/online-fees/config"), api.get("/online-fees/orders")]);
      setCfg(c.data.data); setOrders(o.data.data);
      setF((x) => ({ ...x, enabled: c.data.data.enabled }));
    } catch (e) { fail(e); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  const save = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const r = await api.put("/online-fees/config", { keyId: f.keyId || undefined, keySecret: f.keySecret || undefined, webhookSecret: f.webhookSecret || undefined, enabled: f.enabled });
      showToast(r.data.message, "success");
      setF((x) => ({ ...x, keySecret: "", webhookSecret: "" }));
      load();
    } catch (err) { fail(err); } finally { setSaving(false); }
  };
  const retry = async (o) => {
    try { const r = await api.post(`/online-fees/orders/${o._id}/retry`); showToast(r.data.message, r.data.success ? "success" : "error"); load(); } catch (err) { fail(err); }
  };

  if (!cfg) return <DashboardLayout title="Online Payments"><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;
  const attention = orders.filter((o) => o.status === "failed").length;

  return (
    <DashboardLayout title="Online Payments">
      <div className="page-header"><div><h2>Online Fee Payments</h2><p>Let students and parents pay fees by UPI, card or net banking. The money goes straight to <strong>your college's own Razorpay account</strong>; this portal only records it.</p></div></div>

      {attention > 0 && <div role="alert" style={{ padding: "10px 14px", marginBottom: 14, borderRadius: 10, background: "rgba(220,38,38,.10)", border: "1px solid rgba(220,38,38,.35)" }}><strong>{attention} payment(s) need attention.</strong> The student paid, but it could not be recorded automatically. Use Retry below, or record it at the counter.</div>}

      <form className="card card-pad" onSubmit={save} style={{ marginBottom: 20 }}>
        <h3 style={{ marginTop: 0 }}>Connect Razorpay {cfg.mode && <span className={`badge ${cfg.mode === "live" ? "badge-success" : "badge-warning"}`} style={{ marginLeft: 8 }}>{cfg.mode === "live" ? "LIVE" : "TEST MODE"}</span>}</h3>
        <ol style={{ fontSize: 14, lineHeight: 1.7, paddingLeft: 20, marginTop: 0 }}>
          <li>Create (or use) your college's Razorpay account and complete its KYC.</li>
          <li>In the Razorpay dashboard open <em>Settings → API Keys</em> and copy the Key ID and Key Secret into the boxes below. Start with <strong>Test</strong> keys.</li>
          <li>Open <em>Settings → Webhooks → Add</em>, paste this URL, choose the events <strong>payment.captured</strong> and <strong>order.paid</strong>, set a secret, and enter that same secret below:
            <div style={{ display: "flex", gap: 8, marginTop: 6 }}><input readOnly value={cfg.webhookUrl} style={{ flex: 1 }} onFocus={(e) => e.target.select()} /><button type="button" className="btn btn-secondary btn-sm" onClick={() => { navigator.clipboard?.writeText(cfg.webhookUrl); showToast("Copied", "success"); }}>Copy</button></div></li>
        </ol>
        <div className="grid-2">
          <div className="field"><label>Key ID</label><input value={f.keyId} placeholder={cfg.keyId || "rzp_test_..."} onChange={(e) => setF({ ...f, keyId: e.target.value })} autoComplete="off" /></div>
          <div className="field"><label>Key Secret</label><input type="password" value={f.keySecret} placeholder={cfg.configured ? "saved - leave empty to keep" : ""} onChange={(e) => setF({ ...f, keySecret: e.target.value })} autoComplete="new-password" /></div>
          <div className="field"><label>Webhook secret</label><input type="password" value={f.webhookSecret} placeholder={cfg.hasWebhookSecret ? "saved - leave empty to keep" : ""} onChange={(e) => setF({ ...f, webhookSecret: e.target.value })} autoComplete="new-password" /></div>
        </div>
        <label style={{ display: "block", margin: "8px 0 14px" }}><input type="checkbox" checked={f.enabled} onChange={(e) => setF({ ...f, enabled: e.target.checked })} /> Allow students and parents to pay online</label>
        <button className="btn btn-primary" type="submit" disabled={saving}>{saving ? "Checking keys..." : "Save"}</button>
        <p style={{ fontSize: 12.5, opacity: 0.75, marginBottom: 0 }}>Your keys are checked with Razorpay before saving and stored encrypted. They are never shown again. Test payments move no real money. Switch to Live keys only after testing.</p>
      </form>

      <h3>Recent online payments</h3>
      <div className="table-wrap" style={{ overflowX: "auto" }}>
        <table className="data-table">
          <thead><tr><th>Date</th><th>Student</th><th>Fee</th><th>Amount</th><th>Status</th><th /></tr></thead>
          <tbody>{orders.map((o) => (
            <tr key={o._id}>
              <td>{new Date(o.createdAt).toLocaleString()}</td><td>{o.student} <span style={{ opacity: 0.6 }}>{o.rollNumber}</span></td><td>{o.label}</td><td>₹{Number(o.amount).toLocaleString("en-IN")}</td>
              <td>{STATUS[o.status]}{o.error && <div style={{ fontSize: 12, color: "#b91c1c" }}>{o.error}</div>}</td>
              <td>{o.status === "failed" && o.hasPayment && <button className="btn btn-secondary btn-sm" onClick={() => retry(o)}>Retry</button>}</td>
            </tr>
          ))}</tbody>
        </table>
        {orders.length === 0 && <div className="empty-state">No online payments yet.</div>}
      </div>
    </DashboardLayout>
  );
};

export default AdminOnlinePayments;
