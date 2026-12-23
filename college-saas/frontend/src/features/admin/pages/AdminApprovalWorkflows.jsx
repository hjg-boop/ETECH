import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";

const roles = [
  ["admin", "College Admin"], ["principal", "Principal"], ["vice_principal", "Vice Principal"],
  ["hod", "HOD"], ["hr_manager", "HR Manager"], ["accountant", "Accountant"],
  ["examination_cell", "Examination Cell"], ["placement_officer", "Placement Officer"],
  ["admission_officer", "Admission Officer"], ["hostel_warden", "Hostel Warden"],
  ["transport_manager", "Transport Manager"], ["librarian", "Librarian"], ["maintenance_support", "IT / Maintenance"],
  ["faculty", "Faculty"], ["staff", "Non-Teaching Staff"],
];
const blank = () => ({ key: "", name: "", description: "", steps: [{ title: "Review", role: "admin" }] });

export default function AdminApprovalWorkflows() {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(blank);
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    try { const { data } = await api.get("/approval-workflows/workflows"); setRows(data.data); }
    catch (failure) { setError(apiErrorMessage(failure)); }
  }
  useEffect(() => { load(); }, []);

  function setStep(index, field, value) {
    setForm((current) => ({ ...current, steps: current.steps.map((step, i) => i === index ? { ...step, [field]: value } : step) }));
  }
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(""); setMessage("");
    try {
      const url = editing ? `/approval-workflows/workflows/${editing.id}` : "/approval-workflows/workflows";
      const payload = editing ? { name: form.name, description: form.description, steps: form.steps, active: editing.active } : form;
      const { data } = await api[editing ? "put" : "post"](url, payload);
      setMessage(data.message); setForm(blank()); setEditing(null); await load();
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }
  function edit(row) { setEditing(row); setForm({ key: row.key, name: row.name, description: row.description, steps: row.steps }); setMessage(""); }
  async function toggle(row) {
    setBusy(true); setError(""); setMessage("");
    try { const { data } = await api.put(`/approval-workflows/workflows/${row.id}`, { name: row.name, description: row.description, steps: row.steps, active: !row.active }); setMessage(data.message); await load(); }
    catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  return <DashboardLayout title="Approval Workflows">
    <header className="page-header"><div><h2>Approval workflows</h2><p>Choose the reviewer order for college requests. Each step is recorded in the audit history.</p></div></header>
    {error && <p className="form-error" role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    <section className="card card-pad">
      <h3>{editing ? "Edit workflow" : "Create a workflow"}</h3>
      <form onSubmit={submit} className="form-grid">
        <label>Workflow key<input required maxLength={48} disabled={Boolean(editing)} value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder="purchase-request" /></label>
        <label>Display name<input required maxLength={100} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Purchase request" /></label>
        <label className="form-grid-full">Description<textarea maxLength={500} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="What should employees use this workflow for?" /></label>
        <div className="form-grid-full"><h4>Approval steps</h4>
          {form.steps.map((step, index) => <div className="form-grid" key={index}>
            <label>Step {index + 1} name<input required maxLength={80} value={step.title} onChange={(e) => setStep(index, "title", e.target.value)} /></label>
            <label>Reviewer role<select value={step.role} onChange={(e) => setStep(index, "role", e.target.value)}>{roles.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
            {form.steps.length > 1 && <button type="button" className="btn btn-secondary" onClick={() => setForm({ ...form, steps: form.steps.filter((_, i) => i !== index) })}>Remove step</button>}
          </div>)}
          <button type="button" className="btn btn-secondary" disabled={form.steps.length >= 8} onClick={() => setForm({ ...form, steps: [...form.steps, { title: "Review", role: "admin" }] })}>Add approval step</button>
        </div>
        <div className="form-grid-full campus-actions"><button className="btn btn-primary" disabled={busy}>{busy ? "Saving…" : editing ? "Save workflow" : "Create workflow"}</button>
          {editing && <button type="button" className="btn btn-secondary" onClick={() => { setEditing(null); setForm(blank()); }}>Cancel edit</button>}</div>
      </form>
    </section>
    <section className="card card-pad"><h3>College workflows</h3>
      {rows.length ? rows.map((row) => <article className="campus-row" key={row.id}>
        <strong>{row.name}</strong> · <span>{row.active ? "Active" : "Paused"}</span><p>{row.description || "No description"}</p>
        <p>{row.steps.map((step, i) => `${i + 1}. ${step.title} · ${roles.find(([key]) => key === step.role)?.[1] || step.role}`).join(" → ")}</p>
        <small>{row._count?.cases ?? 0} request(s)</small>
        <div className="campus-actions"><button type="button" className="btn btn-secondary" disabled={busy} onClick={() => edit(row)}>Edit</button>
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => toggle(row)}>{row.active ? "Pause" : "Activate"}</button></div>
      </article>) : <p>No workflows yet. Create one above to start collecting approval requests.</p>}
    </section>
  </DashboardLayout>;
}
