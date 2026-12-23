import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";

const date = (value) => value ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }) : "—";
const titleCase = (value) => String(value || "").replaceAll("_", " ").replace(/^\w/, (char) => char.toUpperCase());

export default function ApprovalCenter() {
  useUiLocale();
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

  return <DashboardLayout title={uiTranslate("Requests and Approvals")}>
    <header className="page-header"><div><h2><UiText>Requests &amp; approvals</UiText></h2><p><UiText>Submit a college request, review requests assigned to your role, and follow each decision.</UiText></p></div></header>
    {error && <p className="form-error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    <section className="card card-pad"><h3><UiText>Submit a request</UiText></h3>
      {!workflows.length ? <p><UiText>There are no active request workflows. Ask your college administrator to configure one.</UiText></p> : <form onSubmit={submit} className="form-grid">
        <label><UiText>Request type</UiText><select required value={form.workflowId} onChange={(e) => setForm({ ...form, workflowId: e.target.value })}>
          <option value="">{uiTranslate("Choose a workflow")}</option>{workflows.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
        <label><UiText>Short title</UiText><input required maxLength={160} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></label>
        <label className="form-grid-full"><UiText>Details</UiText><textarea required maxLength={4000} rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
        <button className="btn btn-primary" disabled={busy || !form.workflowId}><UiText>Submit for approval</UiText></button>
      </form>}
    </section>
    <section className="card card-pad"><h3><UiText>Assigned to me (</UiText>{inbox.length})</h3>
      {!inbox.length && <p><UiText>No requests are waiting for your role.</UiText></p>}
      {inbox.map((item) => <article className="campus-row" key={item.id}>
        <strong>{item.title}</strong> · {item.workflow.name}<p><UiText>Requested by</UiText>{" "}{item.requester.name} · {date(item.submittedAt)}</p>
        <p>{item.description}</p><p><UiText>Step</UiText>{" "}{item.currentStep + 1}: {item.currentApprovalStep.title}</p>
        <label><UiText>Decision note</UiText><textarea maxLength={1000} rows={2} value={notes[item.id] || ""} onChange={(e) => setNotes({ ...notes, [item.id]: e.target.value })} placeholder={uiTranslate("Required for decline or changes requested")} /></label>
        <div className="campus-actions"><button className="btn btn-primary" disabled={busy} onClick={() => decide(item.id, "approve")}><UiText>Approve</UiText></button>
          <button className="btn btn-secondary" disabled={busy || !notes[item.id]?.trim()} onClick={() => decide(item.id, "request_changes")}><UiText>Request changes</UiText></button>
          <button className="btn btn-secondary" disabled={busy || !notes[item.id]?.trim()} onClick={() => decide(item.id, "reject")}><UiText>Decline</UiText></button></div>
        {item.decisions.map((decision) => <small key={decision.id}>{decision.stepIndex + 1}. {titleCase(decision.action)}{" "}<UiText>by</UiText>{" "}{decision.reviewer.name} · {date(decision.createdAt)}{decision.note && ` · ${decision.note}`}</small>)}
      </article>)}
    </section>
    <section className="card card-pad"><h3><UiText>My requests (</UiText>{mine.length})</h3>
      {!mine.length && <p><UiText>You have not submitted any requests.</UiText></p>}
      {mine.map((item) => <article className="campus-row" key={item.id}>
        <strong>{item.title}</strong> · {item.workflow.name} · <span>{titleCase(item.status)}</span>
        <p>{item.description}</p><small><UiText>Submitted</UiText>{" "}{date(item.submittedAt)}{item.completedAt ? " "+uiMessage("· Updated {0}",[date(item.completedAt)]) : ""}</small>
        {item.decisions.map((decision) => <p key={decision.id}>{decision.stepIndex + 1}. {titleCase(decision.action)}{" "}<UiText>by</UiText>{" "}{decision.reviewer.name}{decision.note && ` — ${decision.note}`}</p>)}
      </article>)}
    </section>
  </DashboardLayout>;
}
