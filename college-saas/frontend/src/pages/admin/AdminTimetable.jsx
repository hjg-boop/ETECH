import { useEffect, useRef, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import ConfirmDialog from "../../components/ConfirmDialog";
import api, { apiErrorMessage } from "../../services/api";
import "../../styles/timetable-builder.css";

import WorkspaceIcon from "../../components/WorkspaceIcon";
import { formatClassTime, periodTime, subjectTone, timetableDays as DAYS } from "../../utils/timetableDisplay";

export default function AdminTimetable() {
  const [branches, setBranches] = useState([]);
  const [faculty, setFaculty] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [filters, setFilters] = useState({ branch: "", year: "1", semester: "1", section: "A" });
  const [activeDay, setActiveDay] = useState(DAYS[0]);
  const [draft, setDraft] = useState(null);
  const [published, setPublished] = useState([]);
  const [view, setView] = useState("draft");
  const [history, setHistory] = useState(null);
  const [decision, setDecision] = useState("");
  const [showSchedule, setShowSchedule] = useState(false);
  const [slot, setSlot] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const editor = useRef(null);
  const selectedBranch = branches.find(({ _id }) => _id === filters.branch);

  useEffect(() => {
    const abort = new AbortController();
    Promise.all(["/branches", "/faculty"].map((path) => api.get(path, { signal: abort.signal })))
      .then(([branchList, staffList]) => {
        setBranches(branchList.data.data);
        setFaculty(staffList.data.data);
      }).catch((failure) => { if (!abort.signal.aborted) setError(apiErrorMessage(failure)); });
    return () => abort.abort();
  }, []);

  useEffect(() => {
    if (!filters.branch) return;
    const abort = new AbortController();
    setLoading(true);
    const options = { params: filters, signal: abort.signal };
    Promise.all(["/timetable/draft", "/timetable", "/subjects", "/timetable/publications"].map((path) => api.get(path, options)))
      .then(([draftResult, timetable, list, publications]) => {
        setDraft(draftResult.data.data);
        setPublished(timetable.data.data);
        setSubjects(list.data.data);
        setHistory(publications.data.data);
      })
      .catch((failure) => { if (!abort.signal.aborted) setError(apiErrorMessage(failure)); })
      .finally(() => { if (!abort.signal.aborted) setLoading(false); });
    return () => abort.abort();
  }, [filters, revision]);

  function changeFilter(event) {
    setFilters({ ...filters, [event.target.name]: event.target.value });
    setDraft(null);
    setShowSchedule(false);
    setPublished([]);
    setHistory(null);
    setSlot(null);
    setError("");
    setNotice("");
  }

  function selectPeriod(day, periodNumber, current) {
    setError("");
    setNotice("");
    setSlot({ id: current && `${day}/${periodNumber}`, day, periodNumber, startTime: current?.startTime || "", endTime: current?.endTime || "",
      subject: current?.subject?._id || "", faculty: current?.faculty?._id || "", room: current?.room || "" });
  }

  useEffect(() => { if (slot) editor.current?.focus(); }, [slot?.day, slot?.periodNumber]);

  async function save(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { day, periodNumber, startTime, endTime, subject, faculty, room } = slot;
      const next = draft.slots.filter((item) => item.day !== day || item.periodNumber !== periodNumber);
      next.push({ day, periodNumber, startTime, endTime, subjectId: subject, facultyId: faculty, room });
      await api.put("/timetable/draft", { slots: next, revision: draft.revision, baseToken: draft.baseToken }, { params: filters });
      setNotice(`${slot.day}, period ${slot.periodNumber} saved to draft.`);
      setSlot(null);
      setRevision((value) => value + 1);
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  async function remove() {
    if (busy || !deleteTarget) return;
    setBusy(true);
    setError("");
    try {
      const next = draft.slots.filter((item) => item.day !== deleteTarget.day || item.periodNumber !== deleteTarget.periodNumber);
      await api.put("/timetable/draft", { slots: next, revision: draft.revision, baseToken: draft.baseToken }, { params: filters });
      setSlot(null);
      setNotice("Period removed.");
      setRevision((value) => value + 1);
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); setDeleteTarget(null); }
  }

  async function applyDecision() {
    if (!draft?.revision || busy) return;
    setBusy(true);
    setError("");
    setNotice("");
    setSlot(null);
    try {
      const body = { revision: draft.revision };
      if (decision === "publish") {
        await api.post("/timetable/draft/publish", body, { params: filters });
        setNotice("Timetable published. Students and faculty can now see the changes.");
      } else {
        await api.delete("/timetable/draft", { params: filters, data: body });
        setNotice("Draft discarded.");
      }
      setRevision((value) => value + 1);
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); setDecision(""); }
  }

  async function changeSchedule(event, cancel = false) {
    event.preventDefault();
    if (!draft?.revision || busy) return;
    const date = cancel ? null : new FormData(event.currentTarget).get("scheduledAt");
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const token = { revision: draft.revision };
      if (cancel) await api.delete("/timetable/draft/schedule", { params: filters, data: token });
      else await api.put("/timetable/draft/schedule", { ...token, scheduledAt: `${date}:00+05:30` }, { params: filters });
      setShowSchedule(false);
      setNotice(cancel ? "Scheduled publication cancelled." : "Publication scheduled.");
      setRevision((value) => value + 1);
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  const slots = view === "published" ? published : (draft?.slots || []).map((row) => ({
    ...row,
    subject: subjects.find((subject) => subject._id === row.subjectId) || { _id: row.subjectId, subjectName: "Unavailable subject" },
    faculty: faculty.find((teacher) => teacher._id === row.facultyId) || { _id: row.facultyId },
  }));
  const slotsByKey = new Map(slots.map((row) => [`${row.day}/${row.periodNumber}`, row]));
  const periodSchedules = new Map();
  for (const row of slots) {
    if (!periodSchedules.has(row.periodNumber)) periodSchedules.set(row.periodNumber, []);
    periodSchedules.get(row.periodNumber).push(row);
  }
  const scheduleTime = new Map([...periodSchedules].map(([period, rows]) => [period, periodTime(rows)]));
  const periods = Math.max(6, ...slots.map(({ periodNumber }) => periodNumber));
  const availableFaculty = faculty.filter((row) => row.department?._id === selectedBranch?.department?._id && row.user?.status === "active");
  function periodButton(day, period) {
    const current = slotsByKey.get(`${day}/${period}`);
    const Cell = view === "published" ? "div" : "button";
    return <Cell type={view === "draft" ? "button" : undefined} className="timetable-cell" data-tone={current ? subjectTone(current.subject) : undefined} disabled={view === "draft" ? busy || loading || draft.liveChanged || Boolean(draft.scheduledAt) : undefined}
      data-empty={!current ? "true" : undefined}
      aria-label={`${current ? "Edit" : "Assign"} ${day}, period ${period}`}
      onClick={view === "draft" ? () => selectPeriod(day, period, current) : undefined}>
      {current ? <>
        <strong>{current.subject?.subjectName || current.subject?.subjectCode}</strong>
        <span>{current.faculty?.user?.name}</span>
        {current.room && <small>{current.room}</small>}
        <small className={scheduleTime.get(period) ? "timetable-cell-time timetable-time-repeated" : "timetable-cell-time"}>{formatClassTime(current.startTime)} – {formatClassTime(current.endTime)}</small>
      </> : <span>{view === "draft" ? "Assign period" : "—"}</span>}
    </Cell>;
  }

  return <DashboardLayout title="Timetable">
    <div className="timetable-builder">
      <header className="page-header"><div><h2>Weekly Timetable</h2><p>{selectedBranch ? `${selectedBranch.code || selectedBranch.name} · Year ${filters.year} · Semester ${filters.semester} · Section ${filters.section}` : "Select a class to view or edit its timetable."}</p></div></header>
      <div className="timetable-print-heading"><h1>Weekly Timetable</h1><p>{selectedBranch ? `${selectedBranch.name} (${selectedBranch.code}) · Year ${filters.year} · Semester ${filters.semester} · Section ${filters.section}` : "College timetable"}</p><small>{view === "published" ? "Published schedule" : "Draft schedule"} · Printed {new Date().toLocaleDateString("en-IN")}</small></div>
      <div className="timetable-toolbar">
      <fieldset className="timetable-fields" disabled={busy || Boolean(deleteTarget)}>
        <legend className="sr-only">Class details</legend>
        <label>Program or branch<select name="branch" value={filters.branch} onChange={changeFilter}>
          <option value="">Choose a branch</option>{branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.name}</option>)}
        </select></label>
        <label>Year<input name="year" type="number" min="1" max={selectedBranch?.totalYears || 5} value={filters.year} onChange={changeFilter} /></label>
        <label>Semester<input name="semester" type="number" min="1" max="10" value={filters.semester} onChange={changeFilter} /></label>
        <label>Section<input name="section" maxLength={30} value={filters.section} onChange={changeFilter} /></label>
      </fieldset>
      {filters.branch && draft && !loading && <div className="timetable-actions timetable-tools">
        <button type="button" className="btn btn-secondary" onClick={() => window.print()}><WorkspaceIcon name="print" /> Print</button>
        {view === "draft" && <button type="button" className="btn btn-primary" onClick={() => selectPeriod(activeDay, periods + 1)} disabled={periods >= 30 || busy || draft.liveChanged || Boolean(draft.scheduledAt)}><WorkspaceIcon name="plus" /> Add Period</button>}
      </div>}
      </div>
      {error && !slot && <p className="form-error" role="alert">{error}</p>}
      {notice && <p role="status">{notice}</p>}
      {!filters.branch && <p>Choose a branch to see its weekly timetable.</p>}
      {filters.branch && loading && <p role="status">Loading the class schedule…</p>}
      {filters.branch && draft && !loading && <>
        <div className="timetable-actions timetable-tools">
          <label>View <select value={view} disabled={busy} onChange={(event) => { setView(event.target.value); setSlot(null); setError(""); }}>
            <option value="draft">Draft workspace</option><option value="published">Published timetable</option>
          </select></label>
          {view === "draft" && draft.revision && <>
            <button type="button" className="btn btn-primary" disabled={busy || draft.liveChanged} onClick={() => setDecision("publish")}>Publish timetable</button>
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setDecision("discard")}>Discard draft</button>
            {draft.scheduledAt ? <button type="button" className="btn btn-secondary" disabled={busy}
              onClick={(event) => changeSchedule(event, true)}>Cancel schedule</button> :
              <button type="button" className="btn btn-secondary" disabled={busy || draft.liveChanged}
                onClick={() => { setShowSchedule(!showSchedule); setSlot(null); }}>Schedule publication</button>}
          </>}
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => { setSlot(null); setError(""); setRevision((value) => value + 1); }}>Reload timetable</button>
        </div>
        {view === "draft" && draft.scheduledAt && <p role="status">
          Scheduled for {new Date(draft.scheduledAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST. Cancel the schedule to edit the draft.
        </p>}
        {view === "draft" && draft.scheduleError && <p className="form-error" role="alert">Scheduled publication stopped. {draft.scheduleError}</p>}
        {view === "draft" && showSchedule && !draft.scheduledAt && <form className="timetable-actions timetable-tools" onSubmit={changeSchedule}>
          <label>Publication date and time (IST)<input name="scheduledAt" type="datetime-local" step="60" required disabled={busy} /></label>
          <button type="submit" className="btn btn-primary" disabled={busy}>Confirm schedule</button>
        </form>}
        {view === "draft" && <p>{draft.liveChanged ? "The published timetable changed. Discard this stale draft to start again from the current timetable." : "Draft changes stay private until you publish this class timetable."}</p>}
        <section className="card timetable-editor" hidden={!slot}>
          {slot && <form onSubmit={save}>
            <h3 tabIndex={-1} ref={editor}>{slot.id ? "Edit" : "Assign"} {slot.day}, period {slot.periodNumber}</h3>
            {error && <p className="form-error" role="alert">{error}</p>}
            <fieldset className="timetable-fields" disabled={busy || Boolean(deleteTarget)}>
              <label>Subject<select required value={slot.subject} onChange={(e) => setSlot({ ...slot, subject: e.target.value })}>
                <option value="">Choose a subject</option>{subjects.map((row) => <option key={row._id} value={row._id}>{row.subjectName}</option>)}
              </select></label>
              <label>Faculty<select required value={slot.faculty} onChange={(e) => setSlot({ ...slot, faculty: e.target.value })}>
                <option value="">Choose a faculty member</option>{availableFaculty.map((row) => <option key={row._id} value={row._id}>{row.user.name}</option>)}
              </select></label>
              <label>Start time<input required type="time" value={slot.startTime} onChange={(e) => setSlot({ ...slot, startTime: e.target.value })} /></label>
              <label>End time<input required type="time" value={slot.endTime} onChange={(e) => setSlot({ ...slot, endTime: e.target.value })} /></label>
              <label>Room (optional)<input maxLength={60} value={slot.room} onChange={(e) => setSlot({ ...slot, room: e.target.value })} /></label>
            </fieldset>
            <div className="timetable-actions">
              <button type="submit" className="btn btn-primary" disabled={busy || Boolean(deleteTarget)}>{busy ? "Saving…" : "Save period"}</button>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => { setSlot(null); setError(""); }}>Cancel</button>
              {slot.id && <button type="button" className="btn btn-danger" disabled={busy} data-confirmation-handled onClick={() => setDeleteTarget(slot)}>Remove period</button>}
            </div>
          </form>}
        </section>
        <div className="table-wrap timetable-week">
          <table className="data-table">
            <caption className="sr-only">{selectedBranch?.name} · Year {filters.year}, semester {filters.semester}, section {filters.section}</caption>
            <thead><tr><th scope="col">Time</th>{DAYS.map((day) => <th key={day} scope="col">{day}</th>)}</tr></thead>
            <tbody>{Array.from({ length: periods }, (_, i) => i + 1).map((period) => <tr key={period}>
              <th scope="row"><strong>{scheduleTime.get(period) || `Period ${period}`}</strong>{scheduleTime.get(period) && <small>Period {period}</small>}</th>{DAYS.map((day) => <td key={day}>{periodButton(day, period)}</td>)}
            </tr>)}</tbody>
          </table>
        </div>
        <section className="timetable-day card">
          <label>Day<select value={activeDay} onChange={(event) => setActiveDay(event.target.value)}>{DAYS.map((day) => <option key={day}>{day}</option>)}</select></label>
          <ol>{Array.from({ length: periods }, (_, i) => <li key={i}>{periodButton(activeDay, i + 1)}</li>)}</ol>
        </section>
        {!!history?.items.length && <details className="card timetable-editor timetable-tools"><summary>Publication history</summary>
          <ol>{history.items.map((item) => <li key={item.id}>
            <strong>{new Date(item.publishedAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</strong> · {item.publishedBy} · {item.slots.length} periods
            <details><summary>View periods</summary>
              <ul>{item.slots.map((period) => <li key={`${period.day}/${period.periodNumber}`}>
                {period.day}, period {period.periodNumber} · {formatClassTime(period.startTime)}–{formatClassTime(period.endTime)} · {subjects.find(({ _id }) => _id === period.subjectId)?.subjectName || "Archived subject"}{period.room && ` · ${period.room}`}
              </li>)}</ul>
            </details>
          </li>)}</ol>
        </details>}
      </>}
      {decision && <ConfirmDialog title={decision === "publish" ? "Publish this timetable?" : "Discard this timetable draft?"}
        message={decision === "publish" ? (draft?.slots.length ? "The draft will replace this class’s published timetable." : "This empty draft will remove every period from the published class timetable.") : "Saved draft changes will be lost."}
        confirmLabel={decision === "publish" ? "Publish timetable" : "Discard draft"} onCancel={() => { if (!busy) setDecision(""); }} onConfirm={applyDecision} />}
      {deleteTarget && <ConfirmDialog title="Remove this period?" message={`${deleteTarget.day}, period ${deleteTarget.periodNumber} will be removed.`}
        confirmLabel="Remove period" onCancel={() => { if (!busy) setDeleteTarget(null); }} onConfirm={remove} />}
    </div>
  </DashboardLayout>;
}
