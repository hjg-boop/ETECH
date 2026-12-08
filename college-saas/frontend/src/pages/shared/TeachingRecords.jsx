import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import { useAuth } from "../../context/AuthContext";
import api, { apiErrorMessage } from "../../services/api";

const path = "/teaching-records";
const kinds = { lesson_plan: "Lesson plan", teaching_diary: "Teaching diary", syllabus_progress: "Syllabus progress" };

function RecordForm({ assignments, current, busy, onSave }) {
  const [kind, setKind] = useState(current?.kind || "lesson_plan");
  const payload = current?.payload;
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    onSave({ ...values, kind, ...(kind === "syllabus_progress" && { percentage: Number(values.percentage) }) });
  }
  return <form onSubmit={submit}>
    <fieldset disabled={busy}>
      {!current && <>
        <div className="field"><label htmlFor="teaching-kind">Record type</label>
          <select id="teaching-kind" value={kind} onChange={(event) => setKind(event.target.value)}>
            {Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="teaching-assignment">Assigned class</label>
          <select id="teaching-assignment" name="assignmentId" required defaultValue="">
            <option value="">Choose a class</option>
            {assignments.map((row) => <option key={row._id} value={row._id}>
              {row.subject?.subjectName} · {row.branch?.code} · Semester {row.semester} · Section {row.section}
            </option>)}
          </select>
        </div>
      </>}
      <div className="field"><label htmlFor="teaching-date">Teaching date</label><input id="teaching-date" name="date" type="date" required defaultValue={payload?.date} /></div>
      <div className="field"><label htmlFor="teaching-title">Topic or unit</label><input id="teaching-title" name="title" required maxLength={150} defaultValue={current?.title} /></div>
      {kind === "syllabus_progress" && <div className="field"><label htmlFor="teaching-percent">Completion percentage</label>
        <input id="teaching-percent" name="percentage" type="number" min="0" max="100" step="1" required defaultValue={payload?.percentage} />
      </div>}
      <div className="field"><label htmlFor="teaching-details">{kind === "lesson_plan" ? "Objectives and lesson activities" : "Topics covered and follow-up"}</label>
        <textarea id="teaching-details" name="details" rows={4} maxLength={2000} required defaultValue={current?.details} />
      </div>
      <button type="submit" className="btn btn-primary">{current ? "Resubmit record" : "Submit record"}</button>
    </fieldset>
  </form>;
}

export default function TeachingRecords() {
  const { user } = useAuth();
  const faculty = user.role === "faculty";
  const [assignments, setAssignments] = useState(null);
  const [kind, setKind] = useState("");
  const [state, setState] = useState("");
  const [offset, setOffset] = useState(0);
  const [list, setList] = useState(null);
  const [editor, setEditor] = useState("");
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { params: { kind, state, offset }, signal: controller.signal }).then(({ data }) => setList(data.data))
      .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); });
    return () => controller.abort();
  }, [kind, state, offset, revision]);

  useEffect(() => {
    if (!faculty) return;
    const controller = new AbortController();
    api.get("/faculty-assignments/mine", { signal: controller.signal }).then(({ data }) => setAssignments(data.data))
      .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); });
    return () => controller.abort();
  }, [faculty]);

  async function save(request, confirmation) {
    if (busy) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request();
      setMessage(confirmation);
      setEditor("");
      setOffset(0);
      setRevision((value) => value + 1);
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  return <DashboardLayout title="Teaching Records">
    <header className="page-header"><div><h2>Teaching Records</h2><p>Lesson plans, teaching diary entries, and syllabus progress.</p></div>
      {faculty && !!assignments?.length && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setEditor(editor === "new" ? "" : "new")}>
        {editor === "new" ? "Cancel" : "New teaching record"}
      </button>}
    </header>
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {faculty && assignments?.length === 0 && <p>Ask your department to assign a class before submitting a teaching record.</p>}
    {editor === "new" && <section className="card campus-panel"><h3>New teaching record</h3>
      <RecordForm assignments={assignments} busy={busy} onSave={(fields) => save(() => api.post(path, fields), "Teaching record submitted.")} />
    </section>}
    <div className="toolbar">
      <label>Type <select value={kind} onChange={(event) => { setKind(event.target.value); setOffset(0); }}>
        <option value="">All types</option>{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label>Status <select value={state} onChange={(event) => { setState(event.target.value); setOffset(0); }}>
        <option value="">All statuses</option><option value="submitted">Submitted</option>
        <option value="approved">Approved</option><option value="returned">Returned</option>
      </select></label>
    </div>
    {!list && !error && <p role="status">Loading teaching records…</p>}
    {list?.items.length === 0 && <p>No teaching records match these filters.</p>}
    {list?.items.map((row) => <article key={row.id} className="card campus-panel" style={{ marginBottom: 12 }}>
      <h3>{row.title}</h3>
      <p>{kinds[row.kind]} · {row.payload.date} · {row.payload.subjectCode} · {row.payload.branch} · Semester {row.payload.semester} · Section {row.payload.section}</p>
      <p>{row.owner?.name} · <strong>{row.state}</strong>{row.kind === "syllabus_progress" && ` · ${row.payload.percentage}% complete`}</p>
      <p>{row.details}</p>
      {row.decisionNote && <p><strong>Review note</strong> {row.decisionNote}</p>}
      {(faculty ? row.state === "returned" : row.state === "submitted") && <button type="button"
        className="btn btn-secondary" disabled={busy} onClick={() => setEditor(editor === row.id ? "" : row.id)}>
        {editor === row.id ? "Cancel" : faculty ? "Revise record" : "Review record"}
      </button>}
      {editor === row.id && faculty && <RecordForm current={row} busy={busy} onSave={(fields) =>
        save(() => api.patch(`${path}/${row.id}/resubmit`, { ...fields, expectedUpdatedAt: row.updatedAt }), "Teaching record resubmitted.")} />}
      {editor === row.id && !faculty && <form onSubmit={(event) => {
        event.preventDefault();
        const { decision, note } = Object.fromEntries(new FormData(event.currentTarget));
        save(() => api.patch(`${path}/${row.id}/review`, { decision, note, expectedUpdatedAt: row.updatedAt }), "Review saved.");
      }}>
        <fieldset disabled={busy}>
          <div className="field"><label htmlFor="teaching-decision">Decision</label>
            <select id="teaching-decision" name="decision" required defaultValue=""><option value="">Choose</option><option value="approved">Approve</option><option value="returned">Return for revision</option></select>
          </div>
          <div className="field"><label htmlFor="teaching-note">Review note required when returning</label><textarea id="teaching-note" name="note" maxLength={500} /></div>
          <button type="submit" className="btn btn-primary">Save review</button>
        </fieldset>
      </form>}
    </article>)}
    <div className="campus-actions">
      {offset > 0 && <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset - 25)}>Previous</button>}
      {list?.hasMore && <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset + 25)}>Next</button>}
    </div>
  </DashboardLayout>;
}
