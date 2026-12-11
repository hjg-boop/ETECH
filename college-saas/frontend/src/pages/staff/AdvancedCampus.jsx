import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../../context/AuthContext";
import WorkflowAlerts from "./WorkflowAlerts";
import { LeaveCalendar, LeadershipRequests } from "./CampusOperations";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import "../../styles/campus-facilities.css";

const base = "/advanced-campus";
const india = "Asia/Kolkata";
const date = (value) => value ? new Date(value).toLocaleDateString("en-IN", { timeZone: india }) : "—";
const time = (value) => new Date(value).toLocaleString("en-IN", { timeZone: india });
const fields = (event) => {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
};

function useData(path, invalidation) {
  const [result, setResult] = useState({ items: [], hasMore: false });
  const [offset, setOffset] = useState(0);
  const [revision, refresh] = useState(0);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    api.get(path, { params: { offset }, signal: controller.signal })
      .then(({ data }) => setResult(Array.isArray(data.data) ? { items: data.data } : data.data))
      .catch((error) => { if (!controller.signal.aborted) setStatus(apiErrorMessage(error)); });
    return () => controller.abort();
  }, [path, offset, revision, invalidation]);
  async function change(method, url, body) {
    setBusy(true);
    setStatus("");
    try {
      const { data } = await api[method](url, body);
      setStatus(data.message);
      refresh((value) => value + 1);
    } catch (error) { setStatus(apiErrorMessage(error)); }
    finally { setBusy(false); }
  }
  return { ...result, offset, setOffset, change, status, busy, revision };
}

function Rows({ data, children }) {
  return <>
    {data.status && <p role="status">{data.status}</p>}
    {data.items.length ? data.items.map(children) : <p>No records to display.</p>}
    {(data.offset > 0 || data.hasMore) && <div className="campus-actions">
      <button className="btn btn-secondary" disabled={!data.offset} onClick={() => data.setOffset(data.offset - 25)}>Previous</button>
      <button className="btn btn-secondary" disabled={!data.hasMore} onClick={() => data.setOffset(data.offset + 25)}>Next</button>
    </div>}
  </>;
}

function Text({ name, label, type = "text", required = true, ...props }) {
  return <label>{label}<input type={type} name={name} required={required} {...props} /></label>;
}

function Submit({ data, children }) {
  return <button className="btn btn-primary" disabled={data.busy}>{children}</button>;
}

function Registrations({ learner }) {
  const roster = useData(learner ? `${base}/registrations/mine` : "/exam-cell-exams");
  const [selected, select] = useState("");
  const exam = roster.items.find(({ id }) => id === selected);
  return <section><h3>Exam registrations</h3>
    {learner ? <Rows data={roster}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{row.name} · {date(row.date)}</strong>
      <p>{row.registrations.length ? "Registered" : `Register by ${date(row.registrationDeadline)}`}</p>
      {!row.registrations.length && <button className="btn btn-primary" disabled={roster.busy}
        onClick={() => roster.change("post", `${base}/exams/${row.id}/register`)}>Register</button>}
    </article>}</Rows> : <>
      {roster.status && <p role="status">{roster.status}</p>}
      <label>Exam<select value={selected} onChange={(event) => select(event.target.value)}>
        <option value="">Choose an exam</option>
        {roster.items.map((row) => <option key={row.id} value={row.id}>{row.name} · {date(row.date)} · {row.branch?.code}</option>)}
      </select></label>
      {exam && <ExamRegistrationAdmin key={exam.id} exam={exam} />}
    </>}
  </section>;
}

function ExamRegistrationAdmin({ exam }) {
  const list = useData(`${base}/exams/${exam.id}/registrations`);
  const [deadline, setDeadline] = useState(exam.registrationDeadline?.slice(0, 10) || "");
  return <>
    <form onSubmit={(event) => {
      event.preventDefault();
      list.change("put", `${base}/exams/${exam.id}/registration`, { deadline: deadline || null });
    }}>
      <label>Registration deadline<input type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} /></label>
      <Submit data={list}>Save registration settings</Submit>
    </form>
    <p>Clear the deadline and save to close registration.</p>
    <Rows data={list}>{(row) => <p key={row.id}>{row.student.rollNumber} · {row.student.user.name} · {date(row.createdAt)}</p>}</Rows>
  </>;
}

function Revaluations({ learner }) {
  const list = useData(`${base}/revaluations${learner ? "/mine" : ""}`);
  return <section><h3>Semester revaluation</h3>
    <Rows data={list}>{(row) => {
      const mark = learner ? row : row.mark;
      const existing = learner ? row.revaluations[0] : row;
      return <article className="campus-row" key={row.id}>
        <strong>{mark.subject.subjectName} · Semester {mark.semester}</strong>
        <p>{mark.student?.rollNumber} {mark.total === null ? "Awaiting revised result publication" : `${mark.total} / ${mark.maxMarks}`}</p>
        {existing && <p>{existing.decision} {existing.note && `· ${existing.note}`}</p>}
        {learner && mark.status === "published" && existing?.markVersion !== mark.updatedAt && <form onSubmit={(event) =>
          list.change("post", `${base}/revaluations/${row.id}`, fields(event))}>
          <Text name="reason" label="Reason for review" maxLength={1000} /><Submit data={list}>Request revaluation</Submit>
        </form>}
        {!learner && row.decision === "pending" && <>
          <p>{row.reason}</p>
          <form onSubmit={(event) => {
            const data = fields(event);
            list.change("patch", `${base}/revaluations/${row.id}`, { ...data, examMarks: data.examMarks === "" ? null : Number(data.examMarks) });
          }}>
            <label>Outcome<select name="decision"><option value="unchanged">Keep score</option><option value="revised">Revise score</option>
              <option value="declined">Decline request</option></select></label>
            <Text name="examMarks" label="Revised exam score" type="number" step="any" min={0} required={false} />
            <Text name="note" label="Decision note" maxLength={1000} /><Submit data={list}>Record decision</Submit>
          </form>
        </>}
      </article>;
    }}</Rows>
  </section>;
}

function Training({ learner }) {
  const list = useData(`${base}/training${learner ? "/mine" : ""}`);
  return <section><h3>Placement training</h3>
    {!learner && <form onSubmit={(event) => {
      const data = fields(event);
      list.change("post", `${base}/training`, { ...data, capacity: Number(data.capacity), startsAt: data.startsAt + ":00+05:30" });
    }}>
      <Text name="title" label="Session title" maxLength={120} /><Text name="location" label="Location" maxLength={120} />
      <Text name="startsAt" label="Start time (IST)" type="datetime-local" /><Text name="capacity" label="Capacity" type="number" min={1} max={5000} />
      <Text name="details" label="Session details" maxLength={1000} /><Submit data={list}>Schedule session</Submit>
    </form>}
    <Rows data={list}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{row.title} · {time(row.startsAt)}</strong><p>{row.location} · {row._count.enrollments}/{row.capacity} enrolled</p><p>{row.details}</p>
      {learner && (row.enrollments.length ? <p>{row.enrollments[0].attended === null ? "Enrolled" : row.enrollments[0].attended ? "Present" : "Absent"}</p> :
        <button className="btn btn-primary" disabled={list.busy || row._count.enrollments >= row.capacity}
          onClick={() => list.change("post", `${base}/training/${row.id}/enroll`)}>Enroll</button>)}
      {!learner && <TrainingRoster session={row} />}
    </article>}</Rows>
  </section>;
}

function TrainingRoster({ session }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}><summary>Enrollment roster</summary>
    {open && <TrainingAttendance session={session} />}
  </details>;
}

function TrainingAttendance({ session }) {
  const path = `${base}/training/${session.id}/roster`;
  const list = useData(path);
  return <Rows data={list}>{(row) => <p key={row.id}>
    {row.user.student?.rollNumber} · {row.user.name} · {row.attended === null ? "Unmarked" : row.attended ? "Present" : "Absent"}{" "}
    {new Date(session.startsAt) <= new Date() && [true, false].map((attended) => <button key={String(attended)} className="btn btn-secondary"
      disabled={list.busy} onClick={() => list.change("patch", `${path}/${row.id}`, { attended })}>{attended ? "Present" : "Absent"}</button>)}
  </p>}</Rows>;
}

function dateParams(period) {
  return new URLSearchParams(period).toString();
}

function FilterDates({ period, onUpdate }) {
  return <form onSubmit={(event) => onUpdate(fields(event))}>
    <Text name="from" label="From (IST)" type="date" defaultValue={period.from} required={false} />
    <Text name="through" label="Through (IST)" type="date" defaultValue={period.through} required={false} />
    <button className="btn btn-secondary">Apply date filter</button>
  </form>;
}

function exportCsv(filename, headers, rows) {
  const escape = (value) => {
    const string = String(value ?? "");
    return '"' + (/^[\s]*[=+@-]|^[\t\r]/.test(string) ? "'" + string : string).replaceAll('"', '""') + '"';
  };
  const contents = [headers, ...rows].map((row) => row.map(escape).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob([contents], { type: "text/csv;charset=utf-8" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function PlacementAnalytics() {
  const [period, setPeriod] = useState({});
  const rows = useData(`${base}/placement-analytics?${dateParams(period)}`);
  const headers = ["Branch", "Active students", "Applicants", "Applications", "Selected", "Accepted offers",
    "Accepted jobs", "Package data", "Highest annual INR", "Average annual INR"];
  const data = rows.items.map((row) => [row.code, row.activeStudents, row.applicants, row.applications,
    row.selected, row.acceptedOffers, row.acceptedJobCount, row.reportedPackages, row.highestPackage ?? "—", row.averagePackage ?? "—"]);
  return <section><h3>Placement pipeline by branch</h3>
    <p>Date filters apply to application dates. Package figures include accepted jobs with a reported annual package.</p>
    <FilterDates period={period} onUpdate={setPeriod} />
    {rows.status && <p role="status">{rows.status}</p>}
    <button type="button" className="btn btn-secondary" disabled={!data.length}
      onClick={() => exportCsv("placement-outcomes.csv", headers, data)}>Download CSV</button>
    <div className="table-wrap"><table className="table"><thead><tr>
      {headers.map((header) => <th scope="col" key={header}>{header}</th>)}
    </tr></thead><tbody>{data.map(([branch, ...cells], index) => <tr key={rows.items[index].id}>
      <th scope="row">{branch}</th>{cells.map((value, i) => <td key={headers[i + 1]}>{value}</td>)}
    </tr>)}</tbody></table></div>
  </section>;
}

const outcomeLabels = { seeking: "Seeking work", internship: "Internship", placed: "Placed", higher_studies: "Higher studies", entrepreneurship: "Entrepreneurship", not_seeking: "Not seeking" };
function PlacementOutcomeRecords() {
  const list = useData(`${base}/placement-outcomes`);
  const summary = Object.fromEntries((list.summary || []).map((row) => [row.outcome, row]));
  const verifiedCount = Object.values(summary).reduce((total, row) => total + row._count._all, 0);
  const averagePackage = summary.placed?._avg.annualPackage;
  const headers = ["Graduate year", "Roll number", "Student", "Department", "Outcome", "Organization", "Role", "Industry", "Annual package INR", "Verified"];
  const data = list.items.map((row) => [row.graduationYear, row.student.rollNumber, row.student.user.name, row.student.branch.code,
    outcomeLabels[row.outcome] || row.outcome, row.organization || "", row.jobTitle || "", row.industry || "", row.annualPackage || "", row.verifiedAt ? "Yes" : "No"]);
  return <section><h3>Graduate placement outcomes</h3>
    <p>Students can report their job, internship, higher-study, or other career outcome. Verify each report before using it in college placement reports.</p>
    <div className="campus-kpis" aria-label="Verified graduate outcomes">
      {[["Verified outcomes", verifiedCount], ["Placed", summary.placed?._count._all || 0], ["Internships", summary.internship?._count._all || 0],
        ["Higher studies", summary.higher_studies?._count._all || 0], ["Average annual package", averagePackage == null ? "—" : `₹${Number(averagePackage).toLocaleString("en-IN")}`]].map(([name, value]) =>
        <div className="card campus-kpi" key={name}><div><span>{name}</span><strong>{value}</strong></div></div>)}
    </div>
    <button type="button" className="btn btn-secondary" disabled={!data.length} onClick={() => exportCsv("graduate-placement-outcomes.csv", headers, data)}>Download CSV</button>
    {list.status && <p role="status">{list.status}</p>}
    <Rows data={list}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{row.student.user.name} · {row.student.rollNumber}</strong><p>{row.student.branch.code} · Graduation year {row.graduationYear} · {outcomeLabels[row.outcome] || row.outcome}</p>
      {(row.organization || row.studyInstitution) && <p>{row.organization || row.studyInstitution}{row.jobTitle ? ` · ${row.jobTitle}` : ""}{row.industry ? ` · ${row.industry}` : ""}</p>}
      {row.annualPackage != null && <p>Annual package ₹{Number(row.annualPackage).toLocaleString("en-IN")}</p>}
      <p>{row.verifiedAt ? `Verified ${date(row.verifiedAt)}` : "Awaiting verification"}</p>
      {!row.verifiedAt && <button className="btn btn-primary" disabled={list.busy} onClick={() => list.change("patch", `${base}/placement-outcomes/${row.id}/verify`, {})}>Verify outcome</button>}
    </article>}</Rows>
  </section>;
}

function MyPlacementOutcome() {
  const path = `${base}/placement-outcomes/mine`;
  const list = useData(path);
  return <section><h3>Share your career outcome</h3>
    <p>Tell the placement office about your job, internship, higher studies, or current plans. The college will verify your submission.</p>
    <form onSubmit={(event) => {
      const data = fields(event);
      list.change("put", path, { ...data, graduationYear: Number(data.graduationYear), annualPackage: data.annualPackage ? Number(data.annualPackage) : null });
    }}>
      <Text name="graduationYear" label="Graduation year" type="number" min={2000} max={2200} />
      <label>Current outcome<select name="outcome" defaultValue="seeking">{Object.entries(outcomeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <Text name="organization" label="Company or institution" maxLength={160} required={false} />
      <Text name="jobTitle" label="Job title" maxLength={120} required={false} />
      <Text name="industry" label="Industry" maxLength={100} required={false} />
      <Text name="annualPackage" label="Annual package in INR" type="number" min={0} step="0.01" required={false} />
      <Text name="outcomeDate" label="Joining / outcome date" type="date" required={false} />
      <Text name="studyInstitution" label="Higher-study institution" maxLength={160} required={false} />
      <Submit data={list}>Submit for verification</Submit>
    </form>
    <Rows data={list}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{row.graduationYear} · {outcomeLabels[row.outcome] || row.outcome}</strong><p>{row.verifiedAt ? "Verified by the placement office" : "Submitted · awaiting placement-office verification"}</p>
    </article>}</Rows>
  </section>;
}

function MaintenanceSchedule() {
  const list = useData(`${base}/maintenance-plans`);
  const [query, setQuery] = useState("");
  const assets = useData(`/extended-operations/assets?search=${encodeURIComponent(query)}`);
  return <section><h3>Preventive maintenance</h3>
    <label>Find asset by name or tag<input type="search" value={query} maxLength={120} onChange={(event) => setQuery(event.target.value)} /></label>
    {assets.status && <p role="status">{assets.status}</p>}
    <form onSubmit={(event) => {
      const data = fields(event);
      list.change("post", `${base}/maintenance-plans`, { ...data, everyDays: data.everyDays ? Number(data.everyDays) : null });
    }}>
      <label>Asset<select name="assetId" required><option value="">Choose an asset</option>
        {assets.items.filter((row) => !row.retiredAt).map((row) => <option key={row.id} value={row.id}>{row.code} · {row.name}</option>)}</select></label>
      <Text name="due" label="Due date" type="date" /><Text name="everyDays" label="Repeat every N days" type="number" min={1} max={730} required={false} />
      <Text name="instructions" label="Instructions" maxLength={1000} /><Submit data={list}>Schedule maintenance</Submit>
    </form>
    <Rows data={list}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{row.asset.code} · {row.asset.name}</strong><p>Due {date(row.due)} {row.everyDays && `· Every ${row.everyDays} days`}</p><p>{row.instructions}</p>
      {row.finishedAt ? <p>Completed {date(row.finishedAt)} · {row.completionNote}</p> : <form onSubmit={(event) =>
        list.change("post", `${base}/maintenance-plans/${row.id}/complete`, fields(event))}>
        <Text name="note" label="Completion notes" maxLength={1000} /><Submit data={list}>Complete maintenance</Submit>
      </form>}
    </article>}</Rows>
  </section>;
}

function ShiftRoster({ employee }) {
  const [day, setDay] = useState("");
  return <section><h3>{employee ? "My upcoming shifts" : "Non-teaching shift roster"}</h3>
    {!employee && <label>Roster date<input type="date" value={day} onChange={(event) => setDay(event.target.value)} /></label>}
    <ShiftEntries key={day} employee={employee} day={day} />
  </section>;
}

function ShiftEntries({ employee, day }) {
  const list = useData(`${base}/shifts${employee ? "/mine" : day ? `?day=${day}` : ""}`);
  const staff = useData(employee ? null : "/payroll/staff-options");
  return <>
    {!employee && <form onSubmit={(event) => list.change("put", `${base}/shifts`, fields(event))}>
      <label>Employee<select name="userId" required><option value="">Choose employee</option>
        {staff.items.map((row) => <option key={row._id} value={row._id}>{row.user.name}</option>)}</select></label>
      <Text name="day" label="Shift date" type="date" defaultValue={day} />
      <Text name="startTime" label="Starts (IST)" type="time" /><Text name="endTime" label="Ends (IST)" type="time" />
      <Submit data={list}>Save shift</Submit>
    </form>}
    <Rows data={list}>{(row) => <p key={row.id}>{row.user?.name} · {date(row.day)} · {row.startTime}–{row.endTime}</p>}</Rows>
  </>;
}

export function SalaryStructure({ admin, staff, month, onDraft }) {
  const [selected, select] = useState("");
  return <section><h3>Monthly salary structure</h3>
    <label>Employee<select value={selected} onChange={(event) => select(event.target.value)}>
      <option value="">Choose employee</option>
      {staff.map((row) => <option key={row._id} value={row._id}>{row.user.name}</option>)}
    </select></label>
    {selected && <SalaryEditor key={selected} admin={admin} userId={selected} month={month} onDraft={onDraft} />}
  </section>;
}

function SalaryEditor({ admin, userId, month, onDraft }) {
  const url = `/payroll/staff-structure/${userId}`;
  const [structure, setStructure] = useState(undefined);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.get(url, { signal: controller.signal }).then(({ data }) => setStructure(data.data))
      .catch((error) => { if (!controller.signal.aborted) setStatus(apiErrorMessage(error)); });
    return () => controller.abort();
  }, [url]);
  async function save(method, address, body) {
    setBusy(true);
    setStatus("");
    try {
      const { data } = await api[method](address, body);
      if (address.startsWith(url)) setStructure(data.data);
      else onDraft();
      setStatus(data.message);
    } catch (error) { setStatus(apiErrorMessage(error)); }
    finally { setBusy(false); }
  }
  return <>
    {status && <p role="status">{status}</p>}
    {structure !== undefined && <form onSubmit={(event) => save("put", url, fields(event))}>
      {["basic", "allowances", "deductions"].map((name) => <Text key={name} name={name} label={`${name[0].toUpperCase() + name.slice(1)} (INR)`}
        type="number" min={0} step="0.01" defaultValue={structure?.[name] || 0} />)}
      <button className="btn btn-primary" disabled={busy}>Save salary structure</button>
    </form>}
    {admin && structure && <DeductionRules key={JSON.stringify(structure.statutoryRules)}
      rules={structure.statutoryRules} busy={busy} onSave={(rules) => save("put", `${url}/statutory-rules`, { rules })} />}
    {structure && month && <ApprovedOvertime key={month} userId={userId} month={month} admin={admin} />}
    {structure && <CalculatedDraft month={month} busy={busy} hasRules={!!structure.statutoryRules?.length} generate={(inputs) => save("put", "/payroll/draft",
      { staffUserId: userId, month, useStructure: true, ...inputs })} />}

  </>;
}

function DeductionRules({ rules, busy, onSave }) {
  const [entries, update] = useState((rules || []).map((rule, id) => ({ ...rule, id })));
  function edit(id, key, value) {
    update((previous) => previous.map((row) => row.id === id ? { ...row, [key]: value } : row));
  }
  function resetRow() {
    update((previous) => [...previous, { id: Math.max(-1, ...previous.map((row) => row.id)) + 1, type: "fixed" }]);
  }
  return <details><summary>Configure effective-dated deductions</summary>
    <p>Use rates or amounts approved for this employee. This form supplies no default statutory rates.</p>
    <form onSubmit={(event) => {
      event.preventDefault();
      onSave(entries.map(({ id, ...rule }) => rule));
    }}>
      {entries.map((row) => <fieldset key={row.id}><legend>Rule</legend>
        <Text label="Deduction name" maxLength={60} value={row.label || ""} onChange={(event) => edit(row.id, "label", event.target.value)} />
        <Text label="From month" type="month" value={row.fromMonth || ""} onChange={(event) => edit(row.id, "fromMonth", event.target.value)} />
        <Text label="Through month (optional)" type="month" required={false} value={row.throughMonth || ""} onChange={(event) => edit(row.id, "throughMonth", event.target.value)} />
        <label>Calculation<select value={row.type} onChange={(event) => edit(row.id, "type", event.target.value)}>
          <option value="fixed">Fixed INR</option><option value="basic_percent">% of payable basic</option><option value="gross_percent">% of payable gross</option>
        </select></label>
        <Text label="Amount or percentage" type="number" min={0} step="0.01" value={row.value || ""} onChange={(event) => edit(row.id, "value", event.target.value)} />
        <Text label="Maximum INR (optional)" type="number" min={0} step="0.01" required={false} value={row.ceiling || ""} onChange={(event) => edit(row.id, "ceiling", event.target.value)} />
        <Text label="Approval reference" maxLength={120} value={row.reference || ""} onChange={(event) => edit(row.id, "reference", event.target.value)} />
        <button type="button" className="btn btn-secondary" onClick={() => update(entries.filter((item) => item.id !== row.id))}>Remove rule</button>
      </fieldset>)}
      <button type="button" className="btn btn-secondary" disabled={entries.length >= 60} onClick={resetRow}>Add rule</button>
      <button className="btn btn-primary" disabled={busy}>Save deduction rules</button>
    </form>
  </details>;
}

function ApprovedOvertime({ userId, month, admin }) {
  const endpoint = `/payroll/overtime/${userId}`;
  const [row, setRow] = useState(undefined);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!month) return;
    const controller = new AbortController();
    api.get(endpoint, { params: { month }, signal: controller.signal }).then(({ data }) => setRow(data.data))
      .catch((err) => { if (!controller.signal.aborted) setStatus(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [endpoint, month]);
  async function save(event) {
    const values = fields(event);
    setBusy(true);
    try {
      const response = await api.put(endpoint, { ...values, month, approvedMinutes: Number(values.approvedMinutes) });
      setRow(response.data.data);
      setStatus(response.data.message);
    } catch (err) { setStatus(apiErrorMessage(err)); }
    finally { setBusy(false); }
  }
  return <details><summary>Approved overtime for {month}</summary>
    {status && <p role="status">{status}</p>}
    {row === null && <p>No approved overtime recorded for this month.</p>}
    {row && <p>{row.approvedMinutes} minutes · INR {row.hourlyAmount}/hour · {row.reference}</p>}
    {admin && row !== undefined && <form onSubmit={save}>
      <Text name="approvedMinutes" label="Approved minutes" defaultValue={row?.approvedMinutes} type="number" min={1} max={44640} />
      <Text name="hourlyAmount" label="Approved hourly INR" defaultValue={row?.hourlyAmount} type="number" min="0.01" step="0.01" />
      <Text name="reference" label="Approval reference" defaultValue={row?.reference} maxLength={120} />
      <button className="btn btn-primary" disabled={busy}>Save approved overtime</button>
    </form>}
  </details>;
}

function CalculatedDraft({ month, busy, generate, hasRules }) {
  const [useAttendance, setAttendance] = useState(false);
  const [useThresholds, setThresholds] = useState(false);
  const [rows, setRows] = useState([0]);
  return <form onSubmit={(event) => {
    const input = fields(event);
    const statutoryDeductions = rows.filter((id) => input[`label-${id}`]?.trim() || input[`amount-${id}`] || input[`ref-${id}`]?.trim())
      .map((id) => ({ label: input[`label-${id}`], amount: input[`amount-${id}`], reference: input[`ref-${id}`] }));
    generate({ useAttendance, useOvertime: input.useOvertime === "on",
      ...(useAttendance && useThresholds && { halfDayPercent: Number(input.halfDayPercent), fullDayPercent: Number(input.fullDayPercent) }),
      creditApprovedLeave: input.creditApprovedLeave === "on", useStatutoryRules: input.useStatutoryRules === "on", statutoryDeductions });
  }}>
    <label><span><input type="checkbox" checked={useAttendance} onChange={(event) => setAttendance(event.target.checked)} /> Prorate earnings by complete attendance days</span></label>
    {useAttendance && <>
      <label><span><input type="checkbox" name="creditApprovedLeave" /> Credit approved paid leave</span></label>
      <label><span><input type="checkbox" checked={useThresholds} onChange={(event) => setThresholds(event.target.checked)} /> Use half-day and full-day attendance thresholds</span></label>
      {useThresholds && <>
        <Text name="halfDayPercent" label="Minimum shift % for half pay" type="number" min={1} max={99} />
        <Text name="fullDayPercent" label="Minimum shift % for full pay" type="number" min={2} max={100} />
      </>}
    </>}
    <label><span><input type="checkbox" name="useOvertime" /> Include authorized overtime for this month</span></label>
    {hasRules && <label><span><input type="checkbox" name="useStatutoryRules" defaultChecked /> Apply this month's configured rules</span></label>}
    <fieldset><legend>Other approved statutory deductions (optional)</legend>
      {rows.map((id) => <div className="campus-actions" key={id}>
        <Text name={`label-${id}`} label="Deduction name" maxLength={60} required={false} />
        <Text name={`amount-${id}`} label="INR" type="number" min={0} step="0.01" required={false} />
        <Text name={`ref-${id}`} label="Approval reference" maxLength={120} required={false} />
      </div>)}
      <button type="button" className="btn btn-secondary" disabled={rows.length >= 10} onClick={() => setRows([...rows, rows.length])}>Add deduction</button>
    </fieldset>
    <button className="btn btn-secondary" disabled={busy || !month}>Calculate draft for {month}</button>
  </form>;
}

function AnnualLeavePolicies() {
  const [year, setYear] = useState(new Date().getFullYear());
  return <section><h3>Annual leave policies</h3>
    <label>Calendar year<input type="number" min={2000} max={2200} value={year} onChange={(event) => setYear(Number(event.target.value))} /></label>
    {year >= 2000 && year <= 2200 && <PolicyYear key={year} year={year} />}
  </section>;
}
function PolicyYear({ year }) {
  const path = "/campus-operations/leave-policies";
  const data = useData(`${path}?year=${year}`);
  return <>
    <p>Use the same policy code in consecutive years to carry unused days forward. Policies with requests stay fixed.</p>
    <form onSubmit={(event) => {
      const values = fields(event);
      data.change("put", path, { ...values, year, allowance: Number(values.allowance), carryLimit: Number(values.carryLimit),
        paid: values.paid === "on", unlimited: values.unlimited === "on", excludeWeekends: values.excludeWeekends === "on" });
    }}>
      <Text name="code" label="Policy code" maxLength={30} />
      <Text name="name" label="Policy name" maxLength={80} />
      <Text name="allowance" label="Annual allowance in days" type="number" step="0.5" min={0} max={366} defaultValue={0} />
      <Text name="carryLimit" label="Carry-forward cap in days" type="number" step="0.5" min={0} max={366} defaultValue={0} />
      <label>Approval route<select name="approvalRoute">
        <option value="leadership">Principal or Vice Principal</option>
        <option value="principal">Principal only</option>
        <option value="vice_principal">Vice Principal only</option>
        <option value="hr">HR approval</option>
        <option value="hod_then_principal">Department Head, then Principal</option>
      </select></label>
      <label><span><input type="checkbox" name="paid" /> Paid leave</span></label>
      <label><span><input type="checkbox" name="unlimited" /> Unlimited quota</span></label>
      <label><span><input type="checkbox" name="excludeWeekends" /> Exclude Saturdays and Sundays</span></label>
      <Submit data={data}>Save policy</Submit>
    </form>
    <Rows data={data}>{(row) => <p key={row.id}>{row.code} · {row.name} · {row.paid ? "Paid" : "Unpaid"} ·
      {row.unlimited ? "Unlimited" : ` ${row.allowanceUnits / 2} days + up to ${row.carryLimitUnits / 2} carried`}</p>}</Rows>
  </>;
}

const sections = {
  "exam-office": ["Exam registration and revaluation", <><Registrations /><Revaluations /></>],
  "exam-student": ["Exam registration and revaluation", <><Registrations learner /><Revaluations learner /></>],
  "placement-office": ["Placement outcomes and training", <><Training /><PlacementAnalytics /><PlacementOutcomeRecords /></>],
  "placement-student": ["Placement training and career outcomes", <><Training learner /><MyPlacementOutcome /></>],
  "maintenance": ["Maintenance scheduling", <MaintenanceSchedule />],
  "leave-office": ["Leave Policies", <><AnnualLeavePolicies /><LeaveCalendar /><LeadershipRequests workspace="hr" kind="leave" /></>],
  "shift-office": ["Staff scheduling", <ShiftRoster />],
  "shift-staff": ["My shifts", <ShiftRoster employee />],
};

export default function AdvancedCampus({ section }) {
  const { mode } = useParams();
  const [title, content] = sections[section ?? mode] || ["Campus operations", <p>Choose a workspace from navigation.</p>];
  return <DashboardLayout title={title}><div className="campus-facility"><h2>{title}</h2>{content}</div></DashboardLayout>;
}

const developmentActivities = {
  publication: "Publication", research_project: "Research project", patent: "Patent",
  conference: "Conference", seminar: "Seminar", workshop: "Workshop",
  faculty_development: "Faculty development programme", certification: "Certification",
  doctoral_progress: "Doctoral progress", award: "Award", training: "Training",
  development_goal: "Development goal",
};
const governance = {
  faculty_development: { title: "Faculty development", group: "appraisals", department: true, owner: true,
    initial: "submitted", actions: ["verified", "returned"],
    inputs: [["activity", "Activity"], ["date", "Activity date", "date"], ["reference", "Evidence reference"]] },
  recruitment: { title: "Recruitment approvals", group: "recruitment", department: true, initial: "submitted", actions: ["approved", "declined"],
    inputs: [["openings", "Open positions", "number"]] },
  appraisal: { title: "Faculty appraisals", group: "appraisals", department: true, owner: true, initial: "submitted", actions: ["approved", "returned"],
    inputs: [["period", "Appraisal period"], ["score", "Score (1–5)", "number"]] },
  meeting: { title: "Meetings", group: "meetings_tasks", owner: true, initial: "scheduled", actions: ["completed", "cancelled"],
    inputs: [["startsAt", "Start (IST)", "datetime-local"], ["room", "Room"]] },
  task: { title: "Tasks", group: "meetings_tasks", owner: true, initial: "assigned", actions: ["completed", "cancelled"],
    inputs: [["due", "Due date", "date"]] },
  budget: { title: "Department budgets", group: "budgets", department: true, initial: "submitted", actions: ["approved", "declined"],
    inputs: [["academicYear", "Academic year (YYYY-YY)"], ["amount", "Budget requested (INR)", "number"]] },
  accreditation_target: { title: "Accreditation targets", group: "accreditation", department: true, initial: "active", actions: ["retired"],
    inputs: [["framework", "Framework"], ["criterion", "Criterion"], ["targetCount", "Required verified evidence items", "number"]] },
  accreditation_score: { title: "Accreditation self-assessment", group: "accreditation", department: true, initial: "submitted",
    actions: ["approved", "declined"], inputs: [
      ["framework", "Framework"], ["rubricVersion", "Rubric version"], ["cycle", "Assessment cycle"],
      ["criterion", "Criterion"], ["possible", "Maximum points", "number"], ["awarded", "Awarded points", "number"],
      ["reference", "Rubric and evidence reference"],
    ] },
  accreditation: { title: "Accreditation evidence", group: "accreditation", department: true, initial: "submitted", actions: ["verified", "returned"],
    inputs: [["framework", "Framework"], ["criterion", "Criterion"], ["reference", "Evidence reference"], ["expiresOn", "Evidence expires (optional)", "date"]] },
};

function governanceInput(values) {
  const data = { ...values };
  for (const key of ["openings", "score", "targetCount"]) if (key in data) data[key] = Number(data[key]);
  if (data.startsAt) data.startsAt += ":00+05:30";
  return data;
}

function GovernanceFields({ config, values = {} }) {
  return config.inputs.map(([key, label, type]) => key === "activity"
    ? <label key={key}>{label}<select name={key} defaultValue={values[key] ?? ""} required>
      <option value="">Choose activity</option>
      {Object.entries(developmentActivities).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
    </select></label>
    : <Text key={key} name={key} label={label} type={type}
    required={key !== "expiresOn"} maxLength={1000} {...(type === "number" && { min: 0, step: ["amount", "possible", "awarded"].includes(key) ? "0.01" : "1" })}
    defaultValue={key === "startsAt" ? undefined : values[key]} />);
}

export function GovernancePanel({ workspace, permissions }) {
  const modes = Object.entries(governance).filter(([, config]) => !permissions || permissions.includes(config.group));
  const [selected, setSelected] = useState(modes[0]?.[0] || "");
  if (!modes.length) return null;
  return <section><h3>College governance</h3>
    <label>Workflow<select value={selected} onChange={(event) => setSelected(event.target.value)}>
      {modes.map(([key, config]) => <option key={key} value={key}>{config.title}</option>)}
    </select></label>
    {selected && <GovernanceQueue key={selected} workspace={workspace} kind={selected} />}
  </section>;
}

function GovernanceQueue({ workspace, kind }) {
  const config = governance[kind];
  const path = `/college-governance/${workspace}/${kind}`;
  const records = useData(path);
  const [search, setSearch] = useState("");
  const staff = useData(config.owner ? `${path}/owners?search=${encodeURIComponent(search)}` : null);
  const isScore = kind === "accreditation_score";
  const needsReport = ["budget", "accreditation", "accreditation_score"].includes(kind);
  const [reportOpened, setReportOpened] = useState(false);
  const [period, setPeriod] = useState({});
  const [attendees, setAttendees] = useState([]);
  const report = useData(needsReport && reportOpened ? `${path}/report?${dateParams(period)}` : null, records.revision);
  const columns = kind === "budget" ? ["Department", "Academic year", "Allocated INR", "Spent INR"] :
    isScore ? ["Department", "Framework", "Rubric version", "Assessment cycle", "Approved criteria", "Pending criteria", "Maximum points", "Awarded points", "Approved points %"] :
    ["Department", "Framework", "Criterion", "Evidence", "Verified", "Pending", "Returned", "Expired", "Expires within 30 days", "Verified %", "Target", "Target coverage %"];
  const reportRows = report.items.map((row) => kind === "budget" ?
    [row.code, row.academicYear, row.allocated ?? "0.00", row.spent ?? "0.00"] :
    isScore ? [row.code, row.framework, row.version, row.cycle, row.approvedCriteria, row.pendingCriteria, row.possible, row.awarded, row.percentage ?? "—"] :
    [row.code, row.framework, row.criterion, row.evidence, row.verified, row.pending, row.returned, row.expired, row.expiringSoon, row.verifiedPercent ?? "—", row.targetCount ?? "—", row.targetCoverage ?? "—"]);
  return <>
    <h4>{config.title}</h4>
    {isScore && <p>Use the approved rubric for this assessment cycle. The report totals reviewed criteria entered in the ERP.</p>}
    {config.owner && <label>Find employee<input value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120} /></label>}
    <form onSubmit={(event) => records.change("post", path, { ...governanceInput(fields(event)), ...(kind === "meeting" && { attendeeIds: attendees.map((item) => item.id) }) })}>
      <Text name="title" label="Title" maxLength={150} /><Text name="details" label="Details" maxLength={2000} />
      {config.department && <label>Department<select name="departmentId" required><option value="">Choose department</option>
        {records.departments?.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
      </select></label>}
      {kind === "meeting" && <fieldset>
        <legend>Invited staff ({attendees.length})</legend>
        {staff.items.map((item) => <label key={item.id}><span><input type="checkbox"
          checked={attendees.some(({ id }) => id === item.id)} onChange={(event) => setAttendees(event.target.checked
            ? [...attendees, item] : attendees.filter(({ id }) => id !== item.id))} /> {item.name}</span></label>)}
        {attendees.map((item) => <button className="btn btn-secondary" key={item.id} type="button"
          onClick={() => setAttendees(attendees.filter(({ id }) => id !== item.id))}>Remove {item.name}</button>)}
      </fieldset>}
      {config.owner && kind !== "meeting" && <label>Employee<select name="ownerId" required><option value="">Choose employee</option>
        {staff.items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>}
      <GovernanceFields config={config} />
      <Submit data={{ ...records, busy: records.busy || (kind === "meeting" && !attendees.length) }}>{isScore ? "Submit score for review" : `Create ${kind} record`}</Submit>
    </form>
    {needsReport && <details onToggle={(event) => setReportOpened(event.currentTarget.open)}><summary>{config.title} report</summary>
      {reportOpened && <>
        {kind === "accreditation" && <FilterDates period={period} onUpdate={setPeriod} />}
        <button className="btn btn-secondary" disabled={!reportRows.length}
          onClick={() => exportCsv(`${kind}-report.csv`, columns, reportRows)}>Download CSV</button>
        <div className="table-wrap"><table className="table">
          <thead><tr>{columns.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{reportRows.map(([code, ...cells], index) => <tr key={`${code}-${index}`}>
            <th scope="row">{code}</th>{cells.map((value, i) => <td key={columns[i + 1]}>{value}</td>)}
          </tr>)}</tbody>
        </table></div>
      </>}
      {report.status && <p role="status">{report.status}</p>}
    </details>}
    <Rows data={records}>{(row) => <article key={row.id} className="campus-row">
      <GovernanceSummary row={row} />
      {kind === "meeting" && <ul>{row.attendees.map((attendee) => <li key={attendee.userId}>{attendee.user.name} · {attendee.response}</li>)}</ul>}
      {(row.state === config.initial || ((kind === "budget" || isScore) && row.state === "approved")) && <form onSubmit={(event) =>
        records.change("patch", `${path}/${row.id}`, fields(event))}>
        <label>Decision<select name="state">{(row.state === "approved" ? [isScore ? "retired" : "closed"] : config.actions)
          .map((state) => <option key={state} value={state}>{state}</option>)}</select></label>
        {kind === "budget" && row.state === "approved" && <Text name="spent" label="Actual spend (INR)" type="number" min={0} step="0.01" />}
        <Text name="note" label="Decision note" maxLength={1000} /><Submit data={records}>Record decision</Submit>
      </form>}
      {row.state === "returned" && <form onSubmit={(event) =>
        records.change("put", `${path}/${row.id}/resubmit`, governanceInput(fields(event)))}>
        <Text name="details" label="Revised details" defaultValue={row.details} maxLength={2000} />
        <GovernanceFields config={config} values={row.payload} /><Submit data={records}>Resubmit</Submit>
      </form>}
    </article>}</Rows>
  </>;
}

function GovernanceSummary({ row }) {
  const config = governance[row.kind];
  return <>
    <strong>{row.title} · {row.state}</strong>
    <p>{row.department?.name} {row.owner?.name}</p><p>{row.details}</p>
    {config.inputs.map(([key, label]) => <p key={key}>{label}: {key === "startsAt" ? time(row.payload[key]) : key === "activity" ? developmentActivities[row.payload[key]] : row.payload[key]}</p>)}
    {row.payload.spent != null && <p>Actual spend: INR {row.payload.spent}</p>}
    {row.decisionNote && <p>Note: {row.decisionNote}</p>}
  </>;
}

export function GovernancePage() {
  return <DashboardLayout title="College Governance"><div className="campus-facility">
    <h2>College governance</h2><WorkflowAlerts type="accreditation" title="Accreditation reminders" /><GovernancePanel workspace="admin" />
  </div></DashboardLayout>;
}

export function MyLeadershipRecords() {
  const { user } = useAuth();
  const path = "/college-governance/mine";
  const records = useData(path);
  return <DashboardLayout title="My College Assignments"><div className="campus-facility">
    <h2>My college assignments</h2>
    {user?.role === "faculty" && <section>
      <h3>Submit faculty development evidence</h3>
      <form onSubmit={(event) => records.change("post", `${path}/development`, fields(event))}>
        <Text name="title" label="Activity title" maxLength={150} />
        <Text name="details" label="Activity details" maxLength={2000} />
        <GovernanceFields config={governance.faculty_development} />
        <Submit data={records}>Submit for review</Submit>
      </form>
    </section>}
    <Rows data={records}>{(row) => <section key={row.id}>
      <GovernanceSummary row={row} />
      {row.kind === "meeting" && <>
        <p>Your response: {row.attendees[0]?.response || "invited"}</p>
        {row.state === "scheduled" && ["accepted", "declined"].map((response) => <button key={response} className="btn btn-secondary"
          disabled={records.busy} onClick={() => records.change("put", `${path}/${row.id}/rsvp`, { response })}>
          {response === "accepted" ? "Accept invitation" : "Decline invitation"}
        </button>)}
      </>}
      {row.kind === "faculty_development" && row.state === "returned" && <form onSubmit={(event) =>
        records.change("put", `${path}/development/${row.id}`, fields(event))}>
        <Text name="details" label="Revised details" maxLength={2000} defaultValue={row.details} />
        <GovernanceFields config={governance.faculty_development} values={row.payload} />
        <Submit data={records}>Resubmit evidence</Submit>
      </form>}
      {row.kind === "task" && row.state === "assigned" && <form onSubmit={(event) =>
        records.change("post", `${path}/${row.id}/complete`, fields(event))}>
        <Text name="note" label="Completion notes" maxLength={1000} /><Submit data={records}>Complete task</Submit>
      </form>}
    </section>}</Rows>
  </div></DashboardLayout>;
}
