import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { useAuth } from "../../../context/AuthContext";
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/campus-facilities.css";

const path = "/academic-duties";
const date = (value) => new Date(value).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" });

export default function AcademicDuties() {
  useUiLocale();
  const { user } = useAuth();
  const manage = user.role === "admin" || user.role === "hod";
  const student = user.role === "student";
  const heading = student ? "My Mentor" : "Mentors and Lab Duties";
  const [kind, setKind] = useState("mentor");
  const [faculty, setFaculty] = useState([]);
  const [facultyId, setFacultyId] = useState("");
  const [search, setSearch] = useState("");
  const [matches, setMatches] = useState([]);
  const [showEnded, setShowEnded] = useState(false);
  const [offset, setOffset] = useState(0);
  const [ending, setEnding] = useState("");
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState(null);
  const [checkins, setCheckins] = useState([]);
  const [checkinDrafts, setCheckinDrafts] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { params: { offset, state: showEnded ? "all" : "active" }, signal: controller.signal })
      .then(({ data }) => setRows(data.data))
      .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); });
    return () => controller.abort();
  }, [offset, showEnded, revision]);

  useEffect(() => {
    api.get("/student-life/mentor/checkins").then(({ data }) => setCheckins(data.data)).catch((failure) => setError(apiErrorMessage(failure)));
  }, [user.role, revision]);

  useEffect(() => {
    if (!manage) return;
    const controller = new AbortController();
    api.get("/faculty", { signal: controller.signal })
      .then(({ data }) => setFaculty(data.data.filter(({ user: account }) => account?.status === "active")))
      .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); });
    return () => controller.abort();
  }, [manage]);

  useEffect(() => {
    if (!manage || kind !== "mentor" || !search.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(() => api.get(`${path}/students`, { params: { search }, signal: controller.signal })
      .then(({ data }) => setMatches(data.data))
      .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); }), 250);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [manage, kind, search]);

  async function save(work, success) {
    if (busy) return;
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await work();
      setMessage(success);
      setEnding("");
      setOffset(0);
      setRevision((value) => value + 1);
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  const department = faculty.find((row) => row._id === facultyId)?.department?._id;
  const choices = matches.filter((candidate) => candidate.branch.departmentId === department);
  return <DashboardLayout title={heading}>
    <div className="campus-facility">
      <header className="page-header"><div><h2>{heading}</h2></div></header>
      {message && <p role="status">{message}</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {manage && <section className="card campus-panel">
        <h3><UiText>Assign a duty</UiText></h3>
        <fieldset disabled={busy}>
          <form className="duty-assignment-form" onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const fields = Object.fromEntries(new FormData(form));
            save(async () => {
              await api.post(path, { ...fields, kind, facultyId });
              form.reset();
              setFacultyId("");
              setSearch("");
              setMatches([]);
            }, "Academic duty assigned.");
          }}>
            <label><UiText>Duty type</UiText><select value={kind} onChange={(event) => setKind(event.target.value)}>
              <option value="mentor">{uiTranslate("Student mentor")}</option><option value="lab">{uiTranslate("Lab responsibility")}</option>
            </select></label>
            <label><UiText>Faculty</UiText><select required value={facultyId} onChange={(event) => setFacultyId(event.target.value)}>
              <option value="">{uiTranslate("Choose a faculty member")}</option>
              {faculty.map((row) => <option key={row._id} value={row._id}>{row.user.name} · {row.department?.code || row.employeeId}</option>)}
            </select></label>
            {kind === "mentor" ? <>
              <label><UiText>Find a student</UiText><input type="search" value={search} maxLength={100} placeholder={uiTranslate("Name or roll number")}
                onChange={(event) => { setSearch(event.target.value); setMatches([]); }} /></label>
              <label><UiText>Student</UiText><select key={`${facultyId}/${search}`} name="studentId" required defaultValue="">
                <option value="">{uiTranslate("Select a student in the same department")}</option>
                {choices.map((row) => <option key={row.id} value={row.id}>{row.rollNumber} · {row.user.name}</option>)}
              </select></label>
            </> : <label><UiText>Lab name or room</UiText><input name="label" required maxLength={120} /></label>}
            <label><UiText>Assignment details</UiText><textarea name="instruction" maxLength={500} rows={1} /></label>
            <div className="duty-assignment-action"><span aria-hidden="true"><UiText>Action</UiText></span><button type="submit" className="btn btn-primary"><UiText>Assign duty</UiText></button></div>
          </form>
        </fieldset>
      </section>}
      <section className="card campus-panel">
        <h3>{student ? uiTranslate("Assigned mentor") : uiTranslate("Assignments")}</h3>
        {!student && <label><span><input type="checkbox" checked={showEnded}
          onChange={(event) => { setShowEnded(event.target.checked); setOffset(0); }} />{" "}<UiText>Include ended duties</UiText></span></label>}
        {!rows && !error && <p role="status"><UiText>Loading assignments…</UiText></p>}
        {rows?.items.length === 0 && <p>{student ? uiTranslate("No mentor is currently assigned.") : uiTranslate("No duties match this view.")}</p>}
        {rows?.items.map((row) => <article key={row.id} className="campus-row">
          <strong>{student ? row.faculty.user.name : row.kind === "lab" ? row.label : `${row.student.rollNumber} · ${row.student.user.name}`}</strong>
          <p>{[row.kind === "lab" ? "Lab responsibility" : "Student mentor", !student && row.faculty.user.name,
            row.department.code, date(row.createdAt), row.endedAt && `Ended ${date(row.endedAt)}`].filter(Boolean).join(" · ")}</p>
          {row.instruction && <p>{row.instruction}</p>}
          {!student && row.kind === "mentor" && !row.endedAt && row.student && <form onSubmit={(event) => {
            event.preventDefault(); const draft = checkinDrafts[row.id] || {};
            save(async () => { await api.post("/student-life/mentor/checkins", { studentId: row.studentId, notes: draft.notes, riskLevel: draft.riskLevel || "normal", followUpOn: draft.followUpOn || undefined }); setCheckinDrafts((state) => ({ ...state, [row.id]: { notes: "", riskLevel: "normal", followUpOn: "" } })); }, "Mentor check-in saved.");
          }} style={{ display: "grid", gap: 8, margin: "12px 0" }}>
            <label><UiText>Meeting notes</UiText><textarea required maxLength={3000} rows={3} value={checkinDrafts[row.id]?.notes || ""} onChange={(event) => setCheckinDrafts((state) => ({ ...state, [row.id]: { ...state[row.id], notes: event.target.value } }))} /></label>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}><label><UiText>Risk</UiText><select value={checkinDrafts[row.id]?.riskLevel || "normal"} onChange={(event) => setCheckinDrafts((state) => ({ ...state, [row.id]: { ...state[row.id], riskLevel: event.target.value } }))}><option value="normal">{uiTranslate("Normal")}</option><option value="watch">{uiTranslate("Needs follow-up")}</option><option value="urgent">{uiTranslate("Urgent")}</option></select></label><label><UiText>Follow-up date</UiText><input type="date" value={checkinDrafts[row.id]?.followUpOn || ""} onChange={(event) => setCheckinDrafts((state) => ({ ...state, [row.id]: { ...state[row.id], followUpOn: event.target.value } }))} /></label><button className="btn btn-primary" disabled={busy}><UiText>Save mentor check-in</UiText></button></div>
          </form>}
          {manage && !row.endedAt && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setEnding(ending === row.id ? "" : row.id)}>
            {ending === row.id ? uiTranslate("Cancel") : uiTranslate("End assignment")}
          </button>}
          {manage && ending === row.id && <form onSubmit={(event) => {
            event.preventDefault();
            const body = Object.fromEntries(new FormData(event.currentTarget));
            save(() => api.patch(`${path}/${row.id}/end`, body), "Academic duty ended.");
          }}>
            <label><UiText>End reason</UiText><input name="reason" maxLength={240} required disabled={busy} /></label>
            <button type="submit" className="btn btn-danger" disabled={busy}><UiText>Confirm end</UiText></button>
          </form>}
        </article>)}
        <div className="campus-actions">
          {offset > 0 && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setOffset(offset - 25)}><UiText>Previous</UiText></button>}
          {rows?.hasMore && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setOffset(offset + 25)}><UiText>Next</UiText></button>}
        </div>
      </section>
      {kind === "mentor" && <section className="card campus-panel"><h3>{student ? uiTranslate("Mentor meeting notes shared with you") : uiTranslate("Recent mentor check-ins")}</h3>{checkins.length ? checkins.map((item) => <article key={item.id} className="campus-row"><strong>{student ? date(item.meetingAt || item.createdAt) : `${item.student.user.name} · ${item.student.rollNumber}`}</strong><p>{item.notes}</p><small>{item.riskLevel} · {item.followUpOn ? uiMessage("follow-up {0}",[date(item.followUpOn)]) : uiTranslate("no follow-up date")} · {date(item.meetingAt || item.createdAt)}</small></article>) : <p><UiText>No mentor check-ins recorded yet.</UiText></p>}</section>}
    </div>
  </DashboardLayout>;
}
