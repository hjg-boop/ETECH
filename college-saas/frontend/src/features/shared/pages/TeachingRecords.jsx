import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { useAuth } from "../../../context/AuthContext";
import api, { apiErrorMessage } from "../../../services/api";

const path = "/teaching-records";
const kinds = { lesson_plan: "Lesson plan", teaching_diary: "Teaching diary", syllabus_progress: "Syllabus progress" };

function RecordForm({ assignments, current, busy, onSave }) {
  useUiLocale();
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
        <div className="field"><label htmlFor="teaching-kind"><UiText>Record type</UiText></label>
          <select id="teaching-kind" value={kind} onChange={(event) => setKind(event.target.value)}>
            {Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </select>
        </div>
        <div className="field"><label htmlFor="teaching-assignment"><UiText>Assigned class</UiText></label>
          <select id="teaching-assignment" name="assignmentId" required defaultValue="">
            <option value="">{uiTranslate("Choose a class")}</option>
            {assignments.map((row) => <option key={row._id} value={row._id}>
              {row.subject?.subjectName} · {row.branch?.code}{uiTranslate("· Semester")}{row.semester}{uiTranslate("· Section")}{row.section}
            </option>)}
          </select>
        </div>
      </>}
      <div className="field"><label htmlFor="teaching-date"><UiText>Teaching date</UiText></label><input id="teaching-date" name="date" type="date" required defaultValue={payload?.date} /></div>
      <div className="field"><label htmlFor="teaching-title"><UiText>Topic or unit</UiText></label><input id="teaching-title" name="title" required maxLength={150} defaultValue={current?.title} /></div>
      {kind === "syllabus_progress" && <div className="field"><label htmlFor="teaching-percent"><UiText>Completion percentage</UiText></label>
        <input id="teaching-percent" name="percentage" type="number" min="0" max="100" step="1" required defaultValue={payload?.percentage} />
      </div>}
      <div className="field"><label htmlFor="teaching-details">{kind === "lesson_plan" ? uiTranslate("Objectives and lesson activities") : uiTranslate("Topics covered and follow-up")}</label>
        <textarea id="teaching-details" name="details" rows={4} maxLength={2000} required defaultValue={current?.details} />
      </div>
      <button type="submit" className="btn btn-primary">{current ? uiTranslate("Resubmit record") : uiTranslate("Submit record")}</button>
    </fieldset>
  </form>;
}

export default function TeachingRecords() {
  useUiLocale();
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

  return <DashboardLayout title={uiTranslate("Teaching Records")}>
    <header className="page-header"><div><h2><UiText>Teaching Records</UiText></h2><p><UiText>Lesson plans, teaching diary entries, and syllabus progress.</UiText></p></div>
      {faculty && !!assignments?.length && <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setEditor(editor === "new" ? "" : "new")}>
        {editor === "new" ? uiTranslate("Cancel") : uiTranslate("New teaching record")}
      </button>}
    </header>
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {faculty && assignments?.length === 0 && <p><UiText>Ask your department to assign a class before submitting a teaching record.</UiText></p>}
    {editor === "new" && <section className="card campus-panel"><h3><UiText>New teaching record</UiText></h3>
      <RecordForm assignments={assignments} busy={busy} onSave={(fields) => save(() => api.post(path, fields), "Teaching record submitted.")} />
    </section>}
    <div className="toolbar">
      <label><UiText>Type</UiText>{" "}<select value={kind} onChange={(event) => { setKind(event.target.value); setOffset(0); }}>
        <option value="">{uiTranslate("All types")}</option>{Object.entries(kinds).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
      </select></label>
      <label><UiText>Status</UiText>{" "}<select value={state} onChange={(event) => { setState(event.target.value); setOffset(0); }}>
        <option value="">{uiTranslate("All statuses")}</option><option value="submitted">{uiTranslate("Submitted")}</option>
        <option value="approved">{uiTranslate("Approved")}</option><option value="returned">{uiTranslate("Returned")}</option>
      </select></label>
    </div>
    {!list && !error && <p role="status"><UiText>Loading teaching records…</UiText></p>}
    {list?.items.length === 0 && <p><UiText>No teaching records match these filters.</UiText></p>}
    {list?.items.map((row) => <article key={row.id} className="card campus-panel" style={{ marginBottom: 12 }}>
      <h3>{row.title}</h3>
      <p>{kinds[row.kind]} · {row.payload.date} · {row.payload.subjectCode} · {row.payload.branch}{" "}<UiText>· Semester</UiText>{" "}{row.payload.semester}{" "}<UiText>· Section</UiText>{" "}{row.payload.section}</p>
      <p>{row.owner?.name} · <strong>{uiTranslate(row.state)}</strong>{row.kind === "syllabus_progress" && " "+uiMessage("· {0}% complete",[row.payload.percentage])}</p>
      <p>{row.details}</p>
      {row.decisionNote && <p><strong><UiText>Review note</UiText></strong> {row.decisionNote}</p>}
      {(faculty ? row.state === "returned" : row.state === "submitted") && <button type="button"
        className="btn btn-secondary" disabled={busy} onClick={() => setEditor(editor === row.id ? "" : row.id)}>
        {editor === row.id ? uiTranslate("Cancel") : faculty ? uiTranslate("Revise record") : uiTranslate("Review record")}
      </button>}
      {editor === row.id && faculty && <RecordForm current={row} busy={busy} onSave={(fields) =>
        save(() => api.patch(`${path}/${row.id}/resubmit`, { ...fields, expectedUpdatedAt: row.updatedAt }), "Teaching record resubmitted.")} />}
      {editor === row.id && !faculty && <form onSubmit={(event) => {
        event.preventDefault();
        const { decision, note } = Object.fromEntries(new FormData(event.currentTarget));
        save(() => api.patch(`${path}/${row.id}/review`, { decision, note, expectedUpdatedAt: row.updatedAt }), "Review saved.");
      }}>
        <fieldset disabled={busy}>
          <div className="field"><label htmlFor="teaching-decision"><UiText>Decision</UiText></label>
            <select id="teaching-decision" name="decision" required defaultValue=""><option value="">{uiTranslate("Choose")}</option><option value="approved">{uiTranslate("Approve")}</option><option value="returned">{uiTranslate("Return for revision")}</option></select>
          </div>
          <div className="field"><label htmlFor="teaching-note"><UiText>Review note required when returning</UiText></label><textarea id="teaching-note" name="note" maxLength={500} /></div>
          <button type="submit" className="btn btn-primary"><UiText>Save review</UiText></button>
        </fieldset>
      </form>}
    </article>)}
    <div className="campus-actions">
      {offset > 0 && <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset - 25)}><UiText>Previous</UiText></button>}
      {list?.hasMore && <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset + 25)}><UiText>Next</UiText></button>}
    </div>
  </DashboardLayout>;
}
