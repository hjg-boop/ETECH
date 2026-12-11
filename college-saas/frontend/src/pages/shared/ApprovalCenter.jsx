import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";

const date = (value) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "—";
const titleCase = (value) => String(value || "").replaceAll("_", " ").replace(/^\w/, (char) => char.toUpperCase());

export default function ApprovalCenter() {
  const [workflows, setWorkflows] = useState([]);
  const [mine, setMine] = useState([]);
  const [inbox, setInbox] = useState([]);
  const [form, setForm] = useState({ workflowId: "", title: "", description: "" });
  const [notes, setNotes] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    setError("");
    try {
      const [available, own, review] = await Promise.all([
        api.get("/approval-workflows/workflows/active"),
        api.get("/approval-workflows/requests/mine"),
        api.get("/approval-workflows/requests/inbox"),
      ]);
      setWorkflows(available.data.data); setMine(own.data.data); setInbox(review.data.data);
    } catch (failure) { setError(apiErrorMessage(failure)); }
  }
  useEffect(() => { load(); }, []);

  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try { const { data } = await api.post("/approval-workflows/requests", form); setMessage(data.message); setForm({ workflowId: "", title: "", description: "" }); await load(); }
    catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }
  async function decide(id, action) {
    setBusy(true); setError(""); setMessage("");
    try { const { data } = await api.post(`/approval-workflows/requests/${id}/decision`, { action, note: notes[id] || "" }); setMessage(data.message); setNotes({ ...notes, [id]: "" }); await load(); }
    catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  return <DashboardLayout title="Requests and Approvals">
    <header className="page-header"><div><h2>Requests &amp; approvals</h2><p>Submit a college request, review requests assigned to your role, and follow each decision.</p></div></header>
    {error && <p className="form-error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    <section className="card card-pad"><h3>Submit a request</h3>
      {!workflows.length ? <p>There are no active request workflows. Ask your college administrator to configure one.</p> : <form onSubmit={submit} className="form-grid">
        <label>Request type<select required value={form.workflowId} onChange={(e) => setForm({ ...form, workflowId: e.target.value })}>
          <option value="">Choose a workflow</option>{workflows.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label>Short title<input required maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label className="form-grid-full">Details<textarea required maxLength={4000} rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <button className="btn btn-primary" disabled={busy || !form.workflowId}>Submit for approval</button>
      </form>}
    </section>
    <section className="card card-pad"><h3>Assigned to me ({inbox.length})</h3>
      {!inbox.length && <p>No requests are waiting for your role.</p>}
      {inbox.map((item) => <article className="campus-row" key={item.id}>
        <strong>{item.title}</strong> · {item.workflow.name}<p>Requested by {item.requester.name} · {date(item.submittedAt)}</p>
        <p>{item.description}</p><p>Step {item.currentStep + 1}: {item.currentApprovalStep.title}</p>
        <label>Decision note<textarea maxLength={1000} rows={2} value={notes[item.id] || ""} onChange={(e) => setNotes({ ...notes, [item.id]: e.target.value })} placeholder="Required for decline or changes requested" /></label>
        <div className="campus-actions"><button className="btn btn-primary" disabled={busy} onClick={() => decide(item.id, "approve")}>Approve</button>
          <button className="btn btn-secondary" disabled={busy || !notes[item.id]?.trim()} onClick={() => decide(item.id, "request_changes")}>Request changes</button>
          <button className="btn btn-secondary" disabled={busy || !notes[item.id]?.trim()} onClick={() => decide(item.id, "reject")}>Decline</button></div>
        {item.decisions.map((decision) => <small key={decision.id}>{decision.stepIndex + 1}. {titleCase(decision.action)} by {decision.reviewer.name} · {date(decision.createdAt)}{decision.note && ` · ${decision.note}`}</small>)}
      </article>)}
    </section>
    <section className="card card-pad"><h3>My requests ({mine.length})</h3>
      {!mine.length && <p>You have not submitted any requests.</p>}
      {mine.map((item) => <article className="campus-row" key={item.id}>
        <strong>{item.title}</strong> · {item.workflow.name} · <span>{titleCase(item.status)}</span>
        <p>{item.description}</p><small>Submitted {date(item.submittedAt)}{item.completedAt ? ` · Updated ${date(item.completedAt)}` : ""}</small>
        {item.decisions.map((decision) => <p key={decision.id}>{decision.stepIndex + 1}. {titleCase(decision.action)} by {decision.reviewer.name}{decision.note && ` — ${decision.note}`}</p>)}
      </article>)}
    </section>
  </DashboardLayout>;
}
