import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";

const stateLabel = { open: "Waiting for Campus Cloud", waiting_college: "Your reply needed", resolved: "Resolved" };
const when = (value) => new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });

export default function AdminPlatformSupport() {
  const { showToast } = useToast();
  const [tickets, setTickets] = useState([]);
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState({ subject: "", category: "technical", body: "" });
  const [replyText, setReplyText] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = async (preferId) => {
    try {
      const { data } = await api.get("/college-support");
      setTickets(data.data);
      const id = preferId || selected?.id;
      if (id && data.data.some((row) => row.id === id)) await openTicket(id);
      else if (data.data.length && !selected) await openTicket(data.data[0].id);
    } catch (error) { showToast(apiErrorMessage(error), "error"); }
    finally { setLoading(false); }
  };

  const openTicket = async (id) => {
    try { const { data } = await api.get(`/college-support/${id}`); setSelected(data.data); }
    catch (error) { showToast(apiErrorMessage(error), "error"); }
  };

  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const create = async (event) => {
    event.preventDefault(); setBusy(true);
    try {
      const { data } = await api.post("/college-support", form);
      setForm({ subject: "", category: "technical", body: "" });
      showToast("Support request sent", "success"); await load(data.data.id);
    } catch (error) { showToast(apiErrorMessage(error), "error"); }
    finally { setBusy(false); }
  };

  const sendReply = async (event) => {
    event.preventDefault(); if (!selected) return;
    setBusy(true);
    try { await api.post(`/college-support/${selected.id}/messages`, { body: replyText }); setReplyText(""); await load(selected.id); }
    catch (error) { showToast(apiErrorMessage(error), "error"); }
    finally { setBusy(false); }
  };

  const changeState = async (action) => {
    if (!selected) return; setBusy(true);
    try { await api.patch(`/college-support/${selected.id}`, { action }); await load(selected.id); }
    catch (error) { showToast(apiErrorMessage(error), "error"); }
    finally { setBusy(false); }
  };

  return <DashboardLayout title="Campus Cloud Support">
    <div className="page-header"><div><h2>Campus Cloud Support</h2><p>Get help with your ERP account, subscription or technical issues. Your requests are visible only to your college and authorized platform support staff.</p></div></div>
    <div style={{ display: "grid", gridTemplateColumns: "minmax(260px, 0.85fr) minmax(340px, 1.4fr)", gap: 18, alignItems: "start" }}>
      <section className="card card-pad">
        <h3 style={{ marginTop: 0 }}>Open a support request</h3>
        <form onSubmit={create} style={{ display: "grid", gap: 12 }}>
          <label>Subject<input required minLength={4} maxLength={160} value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} /></label>
          <label>Category<select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}><option value="account">Account access</option><option value="billing">Billing and plan</option><option value="technical">Technical issue</option><option value="data">Data and imports</option><option value="other">Other</option></select></label>
          <label>How can we help?<textarea required minLength={10} maxLength={4000} rows={5} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></label>
          <p style={{ margin: 0, fontSize: 13, opacity: .75 }}>Please do not include student records, passwords, payment-card information or private documents in a support request.</p>
          <button className="btn btn-primary" disabled={busy}>{busy ? "Sending…" : "Send to support"}</button>
        </form>
        <hr style={{ margin: "20px 0" }} />
        <h3>Previous requests</h3>
        {loading ? <p>Loading requests…</p> : tickets.length === 0 ? <p>No requests yet.</p> : <div style={{ display: "grid", gap: 8 }}>
          {tickets.map((ticket) => <button type="button" key={ticket.id} className="btn btn-secondary" onClick={() => openTicket(ticket.id)} style={{ textAlign: "left", whiteSpace: "normal", borderColor: selected?.id === ticket.id ? "var(--primary, #0d8b7e)" : undefined }}>
            <strong>{ticket.subject}</strong><br /><small>{stateLabel[ticket.status]} · {when(ticket.updatedAt)}</small>
          </button>)}
        </div>}
      </section>

      <section className="card card-pad" aria-live="polite">
        {!selected ? <><h3 style={{ marginTop: 0 }}>Request conversation</h3><p>Choose a request to see replies from Campus Cloud Support.</p></> : <>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 12, alignItems: "start", flexWrap: "wrap" }}>
            <div><span className="badge badge-info">{stateLabel[selected.status]}</span><h3 style={{ margin: "10px 0 4px" }}>{selected.subject}</h3><small>{selected.category} · Opened {when(selected.createdAt)}</small></div>
            {selected.status === "resolved" ? <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => changeState("reopen")}>Reopen request</button> : <button className="btn btn-secondary btn-sm" disabled={busy} onClick={() => changeState("resolve")}>Mark resolved</button>}
          </div>
          <div style={{ display: "grid", gap: 12, margin: "18px 0", maxHeight: 470, overflowY: "auto" }}>
            {selected.messages.map((message) => <article key={message.id} style={{ padding: 14, borderRadius: 12, background: message.authorType === "platform" ? "rgba(13,139,126,.10)" : "var(--surface-muted, #f4f5f7)", border: "1px solid var(--border, #e5e7eb)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><strong>{message.authorType === "platform" ? "Campus Cloud Support" : message.authorName}</strong><small>{when(message.createdAt)}</small></div>
              <p style={{ whiteSpace: "pre-wrap", marginBottom: 0 }}>{message.body}</p>
            </article>)}
          </div>
          {selected.status !== "resolved" && <form onSubmit={sendReply} style={{ display: "grid", gap: 10 }}><label>Reply<textarea required minLength={2} maxLength={4000} rows={3} value={replyText} onChange={(e) => setReplyText(e.target.value)} /></label><button className="btn btn-primary" disabled={busy || !replyText.trim()}>{busy ? "Sending…" : "Send reply"}</button></form>}
        </>}
      </section>
    </div>
  </DashboardLayout>;
}
