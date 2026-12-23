import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/student-promotion.css";

const endpoint = "/students/promotions";
const initial = { branchId: "", fromYear: "1", fromSemester: "2", academicYearId: "" };

export default function AdminStudentPromotion() {
  const [options, setOptions] = useState(null);
  const [form, setForm] = useState(initial);
  const [preview, setPreview] = useState(null);
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState([]);
  const [section, setSection] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const reviewHeading = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([api.get("/branches", { signal: controller.signal }), api.get("/academic-years", { signal: controller.signal })])
      .then(([branches, years]) => setOptions({ branches: branches.data.data, years: years.data.data }))
      .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (confirming) reviewHeading.current?.focus();
  }, [confirming]);

  const branch = options?.branches.find((row) => row._id === form.branchId);
  const maxYear = Math.max(0, ((branch?.totalYears || 0) - 1));
  const terms = options?.branches.find(b=>b._id===form.branchId)?.termsPerYear || 2;
  const semester = Number(form.fromYear) * terms;
  const eligible = preview?.items.filter((row) => section || !preview.sections.length || preview.sections.includes(row.section)) || [];
  const activeSelection = new Set(selected);
  const selectedRows = eligible.filter((row) => activeSelection.has(row.id));

  function edit(key, value) {
    const resetYear = key === "branchId";
    setForm((old) => ({ ...old, [key]: value, ...(resetYear && { fromYear: "1", fromSemester: String(options?.branches.find(b=>b._id===value)?.termsPerYear || 2) }),
      ...(key === "fromYear" && { fromSemester: String(Number(value) * terms) }) }));
    setPreview(null);
    setSelected([]);
    setConfirming(false);
    setError("");
    setMessage("");
  }

  async function loadStudents(nextOffset = 0) {
    setBusy(true);
    setError("");
    setMessage("");
    setPreview(null);
    setSelected([]);
    setConfirming(false);
    try {
      const response = await api.get(`${endpoint}/preview`, { params: { ...form, offset: nextOffset } });
      setPreview(response.data.data);
      setOffset(nextOffset);
      setSection("");
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  async function save() {
    setBusy(true);
    setError("");
    try {
      const { data } = await api.post(endpoint, { ...form, destinationSection: section,
        students: selectedRows.map(({ id, updatedAt }) => ({ id, updatedAt })) });
      const { count, year, semester: nextSemester } = data.data;
      setMessage(`${count} ${count === 1 ? "student" : "students"} promoted to Year ${year}, Semester ${nextSemester}. The change is visible in their portals.`);
      setPreview(null);
      setSelected([]);
    } catch (failure) {
      setError(apiErrorMessage(failure));
    } finally {
      setConfirming(false);
      setBusy(false);
    }
  }

  return <DashboardLayout title="Promote Students">
    <div className="promotion-page">
      <header className="page-header"><div>
        <h2>Promote students</h2>
        <p>Choose a class, select students who are ready, then confirm their move to the next year.</p>
      </div></header>
      {error && <p className="promotion-feedback promotion-error" role="alert">{error}</p>}
      {message && <p className="promotion-feedback promotion-success" role="status">{message}</p>}
      {!options && !error && <p role="status">Loading programs and academic years…</p>}
      {options && <form className="promotion-panel card" onSubmit={(event) => { event.preventDefault(); loadStudents(); }}>
        <h3>Choose the current class</h3>
        {!options.years.length && <p><Link to="/admin/academic-management">Add an academic year</Link> before promoting students.</p>}
        <fieldset className="promotion-fields" disabled={busy || confirming}>
          <label>Program<select required value={form.branchId} onChange={(event) => edit("branchId", event.target.value)}>
            <option value="">Choose a program</option>
            {options.branches.map((row) => <option value={row._id} key={row._id}>{row.name}</option>)}
          </select></label>
          <label>Current year<select disabled={!maxYear} value={form.fromYear} onChange={(event) => edit("fromYear", event.target.value)}>
            {Array.from({ length: maxYear }, (_, i) => <option key={i + 1} value={i + 1}>Year {i + 1}</option>)}
          </select></label>
          <label>Current semester<select disabled={!maxYear} value={form.fromSemester} onChange={(event) => edit("fromSemester", event.target.value)}>
            {Array.from({length:terms},(_,i)=>semester-terms+i+1).map(t=><option key={t} value={t}>Term {t}</option>)}
          </select></label>
          <label>Academic year they are moving into<select required value={form.academicYearId} onChange={(event) => edit("academicYearId", event.target.value)}>
            <option value="">Choose an academic year</option>
            {options.years.map((row) => <option key={row._id} value={row._id}>{row.label}</option>)}
          </select></label>
        </fieldset>
        {branch && !maxYear && <p>This program has no next year available.</p>}
        <button type="submit" disabled={busy || confirming || !maxYear || !form.academicYearId} className="btn btn-primary">
          {busy && !preview ? "Loading…" : "Find students"}
        </button>
      </form>}
      {preview && <section className="promotion-panel card" aria-labelledby="promotion-select-heading">
        <h3 id="promotion-select-heading">Select students to promote</h3>
        <p>Year {form.fromYear}, Semester {form.fromSemester} → <strong>Year {preview.toYear}, Semester {preview.toSemester}</strong> · {preview.academicYear}</p>
        {!!preview.sections.length && <label className="promotion-section-select">Destination section<select disabled={busy || confirming}
          value={section} onChange={(event) => { setSection(event.target.value); setSelected([]); }}>
          <option value="">Keep each student’s current section</option>
          {preview.sections.map((name) => <option value={name} key={name}>{name}</option>)}
        </select></label>}
        {!preview.items.length && <p>No active students were found for these filters.</p>}
        {!!preview.items.length && <fieldset className="promotion-selection" disabled={busy || confirming}>
          <legend>Students on this page</legend>
          <label className="promotion-choice">
            <input type="checkbox" checked={!!eligible.length && selectedRows.length === eligible.length} disabled={!eligible.length}
              onChange={(event) => setSelected(event.target.checked ? eligible.map(({ id }) => id) : [])} />
            Select all available students on this page
          </label>
          <ul className="promotion-roster">
            {preview.items.map((row) => {
              const available = eligible.includes(row);
              return <li key={row.id}><label className="promotion-choice">
                <input type="checkbox" checked={activeSelection.has(row.id)} disabled={!available} onChange={(event) =>
                  setSelected(event.target.checked ? [...selected, row.id] : selected.filter((id) => id !== row.id))} />
                <span><strong>{row.user.name}</strong><small>{row.rollNumber} · Section {row.section}
                  {!available && " · Choose a destination section to select this student"}</small></span>
              </label></li>;
            })}
          </ul>
        </fieldset>}
        <div className="promotion-actions">
          <span role="status">{selectedRows.length} selected</span>
          <button type="button" className="btn btn-primary" disabled={!selectedRows.length || busy || confirming}
            onClick={() => setConfirming(true)}>Review promotion</button>
          {(offset > 0 || preview.hasMore) && <>
            <button type="button" className="btn btn-secondary" disabled={!offset || busy || confirming}
              onClick={() => loadStudents(offset - 25)}>Previous page</button>
            <button type="button" className="btn btn-secondary" disabled={!preview.hasMore || busy || confirming}
              onClick={() => loadStudents(offset + 25)}>Next page</button>
          </>}
        </div>
        {confirming && <div className="promotion-review">
          <h4 tabIndex={-1} ref={reviewHeading}>Confirm promotion</h4>
          <p>Move {selectedRows.length} selected {selectedRows.length === 1 ? "student" : "students"} to Year {preview.toYear}, Semester {preview.toSemester}
            {section ? `, Section ${section}` : ", keeping their current sections"}?</p>
          <div className="promotion-actions">
            <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setConfirming(false)}>Go back</button>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={save}>{busy ? "Saving…" : "Confirm and promote"}</button>
          </div>
        </div>}
      </section>}
    </div>
  </DashboardLayout>;
}
