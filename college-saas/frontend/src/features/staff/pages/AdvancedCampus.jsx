import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import { lazy as lazyPage } from "react";
import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { useAuth } from "../../../context/AuthContext";
import WorkflowAlerts from "./WorkflowAlerts";
const LeaveCalendar = lazyPage(() => import("./CampusOperations").then(m => ({ default: m.LeaveCalendar })));
const LeadershipRequests = lazyPage(() => import("./CampusOperations").then(m => ({ default: m.LeadershipRequests })));
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/campus-facilities.css";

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
  useUiLocale();
  return <>
    {data.status && <p role="status">{uiTranslate(data.status)}</p>}
    {data.items.length ? data.items.map(children) : <p><UiText>No records to display.</UiText></p>}
    {(data.offset > 0 || data.hasMore) && <div className="campus-actions">
      <button className="btn btn-secondary" disabled={!data.offset} onClick={() => data.setOffset(data.offset - 25)}><UiText>Previous</UiText></button>
      <button className="btn btn-secondary" disabled={!data.hasMore} onClick={() => data.setOffset(data.offset + 25)}><UiText>Next</UiText></button>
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
  useUiLocale();
  const roster = useData(learner ? `${base}/registrations/mine` : "/exam-cell-exams");
  const [selected, select] = useState("");
  const exam = roster.items.find(({ id }) => id === selected);
  return <section><h3><UiText>Exam registrations</UiText></h3>
    {learner ? <Rows data={roster}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{row.name} · {date(row.date)}</strong>
      <p>{row.registrations.length ? uiTranslate("Registered") : uiMessage("Register by {0}",[date(row.registrationDeadline)])}</p>
      {!row.registrations.length && <button className="btn btn-primary" disabled={roster.busy}
        onClick={() => roster.change("post", `${base}/exams/${row.id}/register`)}><UiText>Register</UiText></button>}
    </article>}</Rows> : <>
      {roster.status && <p role="status">{uiTranslate(roster.status)}</p>}
      <label><UiText>Exam</UiText><select value={selected} onChange={(event) => select(event.target.value)}>
        <option value="">{uiTranslate("Choose an exam")}</option>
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
      <label><UiText>Registration deadline</UiText><input type="date" value={deadline} onChange={(event) => setDeadline(event.target.value)} /></label>
      <Submit data={list}><UiText>Save registration settings</UiText></Submit>
    </form>
    <p><UiText>Clear the deadline and save to close registration.</UiText></p>
    <Rows data={list}>{(row) => <p key={row.id}>{row.student.rollNumber} · {row.student.user.name} · {date(row.createdAt)}</p>}</Rows>
  </>;
}

function Revaluations({ learner }) {
  useUiLocale();
  const list = useData(`${base}/revaluations${learner ? "/mine" : ""}`);
  return <section><h3><UiText>Semester revaluation</UiText></h3>
    <Rows data={list}>{(row) => {
      const mark = learner ? row : row.mark;
      const existing = learner ? row.revaluations[0] : row;
      return <article className="campus-row" key={row.id}>
        <strong>{mark.subject.subjectName}{" "}<UiText>· Semester</UiText>{" "}{mark.semester}</strong>
        <p>{mark.student?.rollNumber} {mark.total === null ? uiTranslate("Awaiting revised result publication") : `${mark.total} / ${mark.maxMarks}`}</p>
        {existing && <p>{uiTranslate(existing.decision)} {existing.note && `· ${existing.note}`}</p>}
        {learner && mark.status === "published" && existing?.markVersion !== mark.updatedAt && <form onSubmit={(event) =>
          list.change("post", `${base}/revaluations/${row.id}`, fields(event))}>
          <Text name="reason" label={uiTranslate("Reason for review")} maxLength={1000} /><Submit data={list}><UiText>Request revaluation</UiText></Submit>
        </form>}
        {!learner && row.decision === "pending" && <>
          <p>{row.reason}</p>
          <form onSubmit={(event) => {
            const data = fields(event);
            list.change("patch", `${base}/revaluations/${row.id}`, { ...data, examMarks: data.examMarks === "" ? null : Number(data.examMarks) });
          }}>
            <label><UiText>Outcome</UiText><select name="decision"><option value="unchanged">{uiTranslate("Keep score")}</option><option value="revised">{uiTranslate("Revise score")}</option>
              <option value="declined">{uiTranslate("Decline request")}</option></select></label>
            <Text name="examMarks" label={uiTranslate("Revised exam score")} type="number" step="any" min={0} required={false} />
            <Text name="note" label={uiTranslate("Decision note")} maxLength={1000} /><Submit data={list}><UiText>Record decision</UiText></Submit>
          </form>
        </>}
      </article>;
    }}</Rows>
  </section>;
}

function Training({ learner }) {
  useUiLocale();
  const list = useData(`${base}/training${learner ? "/mine" : ""}`);
  return <section><h3><UiText>Placement training</UiText></h3>
    {!learner && <form onSubmit={(event) => {
      const data = fields(event);
      list.change("post", `${base}/training`, { ...data, capacity: Number(data.capacity), startsAt: data.startsAt + ":00+05:30" });
    }}>
      <Text name="title" label={uiTranslate("Session title")} maxLength={120} /><Text name="location" label={uiTranslate("Location")} maxLength={120} />
      <Text name="startsAt" label={uiTranslate("Start time (IST)")} type="datetime-local" /><Text name="capacity" label={uiTranslate("Capacity")} type="number" min={1} max={5000} />
      <Text name="details" label={uiTranslate("Session details")} maxLength={1000} /><Submit data={list}><UiText>Schedule session</UiText></Submit>
    </form>}
    <Rows data={list}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{row.title} · {time(row.startsAt)}</strong><p>{row.location} · {row._count.enrollments}/{row.capacity}{" "}<UiText>enrolled</UiText></p><p>{row.details}</p>
      {learner && (row.enrollments.length ? <p>{row.enrollments[0].attended === null ? uiTranslate("Enrolled") : row.enrollments[0].attended ? uiTranslate("Present") : uiTranslate("Absent")}</p> :
        <button className="btn btn-primary" disabled={list.busy || row._count.enrollments >= row.capacity}
          onClick={() => list.change("post", `${base}/training/${row.id}/enroll`)}><UiText>Enroll</UiText></button>)}
      {!learner && <TrainingRoster session={row} />}
    </article>}</Rows>
  </section>;
}

function TrainingRoster({ session }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}><summary><UiText>Enrollment roster</UiText></summary>
    {open && <TrainingAttendance session={session} />}
  </details>;
}

function TrainingAttendance({ session }) {
  useUiLocale();
  const path = `${base}/training/${session.id}/roster`;
  const list = useData(path);
  return <Rows data={list}>{(row) => <p key={row.id}>
    {row.user.student?.rollNumber} · {row.user.name} · {row.attended === null ? uiTranslate("Unmarked") : row.attended ? uiTranslate("Present") : uiTranslate("Absent")}{" "}
    {new Date(session.startsAt) <= new Date() && [true, false].map((attended) => <button key={String(attended)} className="btn btn-secondary"
      disabled={list.busy} onClick={() => list.change("patch", `${path}/${row.id}`, { attended })}>{attended ? uiTranslate("Present") : uiTranslate("Absent")}</button>)}
  </p>}</Rows>;
}

function dateParams(period) {
  return new URLSearchParams(period).toString();
}

function FilterDates({ period, onUpdate }) {
  useUiLocale();
  return <form onSubmit={(event) => onUpdate(fields(event))}>
    <Text name="from" label={uiTranslate("From (IST)")} type="date" defaultValue={period.from} required={false} />
    <Text name="through" label={uiTranslate("Through (IST)")} type="date" defaultValue={period.through} required={false} />
    <button className="btn btn-secondary"><UiText>Apply date filter</UiText></button>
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
  useUiLocale();
  const [period, setPeriod] = useState({});
  const rows = useData(`${base}/placement-analytics?${dateParams(period)}`);
  const headers = ["Branch", "Active students", "Applicants", "Applications", "Selected", "Accepted offers",
    "Accepted jobs", "Package data", "Highest annual INR", "Average annual INR"];
  const data = rows.items.map((row) => [row.code, row.activeStudents, row.applicants, row.applications,
    row.selected, row.acceptedOffers, row.acceptedJobCount, row.reportedPackages, row.highestPackage ?? "—", row.averagePackage ?? "—"]);
  return <section><h3><UiText>Placement pipeline by branch</UiText></h3>
    <p><UiText>Date filters apply to application dates. Package figures include accepted jobs with a reported annual package.</UiText></p>
    <FilterDates period={period} onUpdate={setPeriod} />
    {rows.status && <p role="status">{uiTranslate(rows.status)}</p>}
    <button type="button" className="btn btn-secondary" disabled={!data.length}
      onClick={() => exportCsv("placement-outcomes.csv", headers, data)}><UiText>Download CSV</UiText></button>
    <div className="table-wrap"><table className="table"><thead><tr>
      {headers.map((header) => <th scope="col" key={header}>{header}</th>)}
    </tr></thead><tbody>{data.map(([branch, ...cells], index) => <tr key={rows.items[index].id}>
      <th scope="row">{branch}</th>{cells.map((value, i) => <td key={headers[i + 1]}>{value}</td>)}
    </tr>)}</tbody></table></div>
  </section>;
}

const outcomeLabels = { seeking: "Seeking work", internship: "Internship", placed: "Placed", higher_studies: "Higher studies", entrepreneurship: "Entrepreneurship", not_seeking: "Not seeking" };
function PlacementOutcomeRecords() {
  useUiLocale();
  const list = useData(`${base}/placement-outcomes`);
  const summary = Object.fromEntries((list.summary || []).map((row) => [row.outcome, row]));
  const verifiedCount = Object.values(summary).reduce((total, row) => total + row._count._all, 0);
  const averagePackage = summary.placed?._avg.annualPackage;
  const headers = ["Graduate year", "Roll number", "Student", "Department", "Outcome", "Organization", "Role", "Industry", "Annual package INR", "Verified"];
  const data = list.items.map((row) => [row.graduationYear, row.student.rollNumber, row.student.user.name, row.student.branch.code,
    outcomeLabels[row.outcome] || row.outcome, row.organization || "", row.jobTitle || "", row.industry || "", row.annualPackage || "", row.verifiedAt ? "Yes" : "No"]);
  return <section><h3><UiText>Graduate placement outcomes</UiText></h3>
    <p><UiText>Students can report their job, internship, higher-study, or other career outcome. Verify each report before using it in college placement reports.</UiText></p>
    <div className="campus-kpis" aria-label={uiTranslate("Verified graduate outcomes")}>
      {[["Verified outcomes", verifiedCount], ["Placed", summary.placed?._count._all || 0], ["Internships", summary.internship?._count._all || 0],
        ["Higher studies", summary.higher_studies?._count._all || 0], ["Average annual package", averagePackage == null ? "—" : `₹${Number(averagePackage).toLocaleString("en-IN")}`]].map(([name, value]) =>
        <div className="card campus-kpi" key={name}><div><span>{name}</span><strong>{value}</strong></div></div>)}
    </div>
    <button type="button" className="btn btn-secondary" disabled={!data.length} onClick={() => exportCsv("graduate-placement-outcomes.csv", headers, data)}><UiText>Download CSV</UiText></button>
    {list.status && <p role="status">{uiTranslate(list.status)}</p>}
    <Rows data={list}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{row.student.user.name} · {row.student.rollNumber}</strong><p>{row.student.branch.code}{" "}<UiText>· Graduation year</UiText>{" "}{row.graduationYear} · {outcomeLabels[row.outcome] || row.outcome}</p>
      {(row.organization || row.studyInstitution) && <p>{row.organization || row.studyInstitution}{row.jobTitle ? ` · ${row.jobTitle}` : ""}{row.industry ? ` · ${row.industry}` : ""}</p>}
      {row.annualPackage != null && <p><UiText>Annual package ₹</UiText>{Number(row.annualPackage).toLocaleString("en-IN")}</p>}
      <p>{row.verifiedAt ? uiMessage("Verified {0}",[date(row.verifiedAt)]) : uiTranslate("Awaiting verification")}</p>
      {!row.verifiedAt && <button className="btn btn-primary" disabled={list.busy} onClick={() => list.change("patch", `${base}/placement-outcomes/${row.id}/verify`, {})}><UiText>Verify outcome</UiText></button>}
    </article>}</Rows>
  </section>;
}

function MyPlacementOutcome() {
  useUiLocale();
  const path = `${base}/placement-outcomes/mine`;
  const list = useData(path);
  return <section><h3><UiText>Share your career outcome</UiText></h3>
    <p><UiText>Tell the placement office about your job, internship, higher studies, or current plans. The college will verify your submission.</UiText></p>
    <form onSubmit={(event) => {
      const data = fields(event);
      list.change("put", path, { ...data, graduationYear: Number(data.graduationYear), annualPackage: data.annualPackage ? Number(data.annualPackage) : null });
    }}>
      <Text name="graduationYear" label={uiTranslate("Graduation year")} type="number" min={2000} max={2200} />
      <label><UiText>Current outcome</UiText><select name="outcome" defaultValue="seeking">{Object.entries(outcomeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <Text name="organization" label={uiTranslate("Company or institution")} maxLength={160} required={false} />
      <Text name="jobTitle" label={uiTranslate("Job title")} maxLength={120} required={false} />
      <Text name="industry" label={uiTranslate("Industry")} maxLength={100} required={false} />
      <Text name="annualPackage" label={uiTranslate("Annual package in INR")} type="number" min={0} step="0.01" required={false} />
      <Text name="outcomeDate" label={uiTranslate("Joining / outcome date")} type="date" required={false} />
      <Text name="studyInstitution" label={uiTranslate("Higher-study institution")} maxLength={160} required={false} />
      <Submit data={list}><UiText>Submit for verification</UiText></Submit>
    </form>
    <Rows data={list}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{row.graduationYear} · {outcomeLabels[row.outcome] || row.outcome}</strong><p>{row.verifiedAt ? uiTranslate("Verified by the placement office") : uiTranslate("Submitted · awaiting placement-office verification")}</p>
    </article>}</Rows>
  </section>;
}

function MaintenanceSchedule() {
  useUiLocale();
  const list = useData(`${base}/maintenance-plans`);
  const [query, setQuery] = useState("");
  const assets = useData(`/extended-operations/assets?search=${encodeURIComponent(query)}`);
  return <section><h3><UiText>Preventive maintenance</UiText></h3>
    <label><UiText>Find asset by name or tag</UiText><input type="search" value={query} maxLength={120} onChange={(event) => setQuery(event.target.value)} /></label>
    {assets.status && <p role="status">{uiTranslate(assets.status)}</p>}
    <form onSubmit={(event) => {
      const data = fields(event);
      list.change("post", `${base}/maintenance-plans`, { ...data, everyDays: data.everyDays ? Number(data.everyDays) : null });
    }}>
      <label><UiText>Asset</UiText><select name="assetId" required><option value="">{uiTranslate("Choose an asset")}</option>
        {assets.items.filter((row) => !row.retiredAt).map((row) => <option key={row.id} value={row.id}>{row.code} · {row.name}</option>)}</select></label>
      <Text name="due" label={uiTranslate("Due date")} type="date" /><Text name="everyDays" label={uiTranslate("Repeat every N days")} type="number" min={1} max={730} required={false} />
      <Text name="instructions" label={uiTranslate("Instructions")} maxLength={1000} /><Submit data={list}><UiText>Schedule maintenance</UiText></Submit>
    </form>
    <Rows data={list}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{row.asset.code} · {row.asset.name}</strong><p><UiText>Due</UiText>{" "}{date(row.due)} {row.everyDays && uiMessage("· Every {0} days",[row.everyDays])}</p><p>{row.instructions}</p>
      {row.finishedAt ? <p><UiText>Completed</UiText>{" "}{date(row.finishedAt)} · {row.completionNote}</p> : <form onSubmit={(event) =>
        list.change("post", `${base}/maintenance-plans/${row.id}/complete`, fields(event))}>
        <Text name="note" label={uiTranslate("Completion notes")} maxLength={1000} /><Submit data={list}><UiText>Complete maintenance</UiText></Submit>
      </form>}
    </article>}</Rows>
  </section>;
}

function ShiftRoster({ employee }) {
  useUiLocale();
  const [day, setDay] = useState("");
  return <section><h3>{employee ? uiTranslate("My upcoming shifts") : uiTranslate("Staff shift roster")}</h3>
    {!employee && <label><UiText>Roster date</UiText><input type="date" value={day} onChange={(event) => setDay(event.target.value)} /></label>}
    <ShiftEntries key={day} employee={employee} day={day} />
  </section>;
}

function ShiftEntries({ employee, day }) {
  useUiLocale();
  const list = useData(`${base}/shifts${employee ? "/mine" : day ? `?day=${day}` : ""}`);
  const staff = useData(employee ? null : "/extended-operations/employee-options");
  return <>
    {!employee && <form onSubmit={(event) => list.change("put", `${base}/shifts`, fields(event))}>
      <label><UiText>Employee</UiText><select name="userId" required><option value="">{uiTranslate("Choose employee")}</option>
        {staff.items.map((row) => <option key={row._id} value={row._id}>{row.user.name}</option>)}</select></label>
      <Text name="day" label={uiTranslate("Shift date")} type="date" defaultValue={day} />
      <Text name="startTime" label={uiTranslate("Starts (IST)")} type="time" /><Text name="endTime" label={uiTranslate("Ends (IST)")} type="time" />
      <Submit data={list}><UiText>Save shift</UiText></Submit>
    </form>}
    <Rows data={list}>{(row) => <p key={row.id}>{row.user?.name} · {date(row.day)} · {row.startTime}–{row.endTime}</p>}</Rows>
  </>;
}

export function SalaryStructure({ admin, staff, month, onDraft }) {
  useUiLocale();
  const [selected, select] = useState("");
  return <section><h3><UiText>Monthly salary structure</UiText></h3>
    <label><UiText>Employee</UiText><select value={selected} onChange={(event) => select(event.target.value)}>
      <option value="">{uiTranslate("Choose employee")}</option>
      {staff.map((row) => <option key={row._id} value={row._id}>{row.user.name}</option>)}
    </select></label>
    {selected && <SalaryEditor key={selected} admin={admin} userId={selected} month={month} onDraft={onDraft} />}
  </section>;
}

function SalaryEditor({ admin, userId, month, onDraft }) {
  useUiLocale();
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
      {["basic", "allowances", "deductions"].map((name) => <Text key={name} name={name} label={uiMessage("{0} (INR)",[name[0].toUpperCase() + name.slice(1)])}
        type="number" min={0} step="0.01" defaultValue={structure?.[name] || 0} />)}
      <button className="btn btn-primary" disabled={busy}><UiText>Save salary structure</UiText></button>
    </form>}
    {admin && structure && <DeductionRules key={JSON.stringify(structure.statutoryRules)}
      rules={structure.statutoryRules} busy={busy} onSave={(rules) => save("put", `${url}/statutory-rules`, { rules })} />}
    {structure && month && <ApprovedOvertime key={month} userId={userId} month={month} admin={admin} />}
    {structure && <CalculatedDraft month={month} busy={busy} hasRules={!!structure.statutoryRules?.length} generate={(inputs) => save("put", "/payroll/draft",
      { staffUserId: userId, month, useStructure: true, ...inputs })} />}

  </>;
}

function DeductionRules({ rules, busy, onSave }) {
  useUiLocale();
  const [entries, update] = useState((rules || []).map((rule, id) => ({ ...rule, id })));
  function edit(id, key, value) {
    update((previous) => previous.map((row) => row.id === id ? { ...row, [key]: value } : row));
  }
  function resetRow() {
    update((previous) => [...previous, { id: Math.max(-1, ...previous.map((row) => row.id)) + 1, type: "fixed" }]);
  }
  return <details><summary><UiText>Configure effective-dated deductions</UiText></summary>
    <p><UiText>Use rates or amounts approved for this employee. This form supplies no default statutory rates.</UiText></p>
    <form onSubmit={(event) => {
      event.preventDefault();
      onSave(entries.map(({ id, ...rule }) => rule));
    }}>
      {entries.map((row) => <fieldset key={row.id}><legend><UiText>Rule</UiText></legend>
        <Text label={uiTranslate("Deduction name")} maxLength={60} value={row.label || ""} onChange={(event) => edit(row.id, "label", event.target.value)} />
        <Text label={uiTranslate("From month")} type="month" value={row.fromMonth || ""} onChange={(event) => edit(row.id, "fromMonth", event.target.value)} />
        <Text label={uiTranslate("Through month (optional)")} type="month" required={false} value={row.throughMonth || ""} onChange={(event) => edit(row.id, "throughMonth", event.target.value)} />
        <label><UiText>Calculation</UiText><select value={row.type} onChange={(event) => edit(row.id, "type", event.target.value)}>
          <option value="fixed">{uiTranslate("Fixed INR")}</option><option value="basic_percent">{uiTranslate("% of payable basic")}</option><option value="gross_percent">{uiTranslate("% of payable gross")}</option>
        </select></label>
        <Text label={uiTranslate("Amount or percentage")} type="number" min={0} step="0.01" value={row.value || ""} onChange={(event) => edit(row.id, "value", event.target.value)} />
        <Text label={uiTranslate("Maximum INR (optional)")} type="number" min={0} step="0.01" required={false} value={row.ceiling || ""} onChange={(event) => edit(row.id, "ceiling", event.target.value)} />
        <Text label={uiTranslate("Approval reference")} maxLength={120} value={row.reference || ""} onChange={(event) => edit(row.id, "reference", event.target.value)} />
        <button type="button" className="btn btn-secondary" onClick={() => update(entries.filter((item) => item.id !== row.id))}><UiText>Remove rule</UiText></button>
      </fieldset>)}
      <button type="button" className="btn btn-secondary" disabled={entries.length >= 60} onClick={resetRow}><UiText>Add rule</UiText></button>
      <button className="btn btn-primary" disabled={busy}><UiText>Save deduction rules</UiText></button>
    </form>
  </details>;
}

function ApprovedOvertime({ userId, month, admin }) {
  useUiLocale();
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
  return <details><summary><UiText>Approved overtime for</UiText>{" "}{month}</summary>
    {status && <p role="status">{status}</p>}
    {row === null && <p><UiText>No approved overtime recorded for this month.</UiText></p>}
    {row && <p>{row.approvedMinutes}{" "}<UiText>minutes · INR</UiText>{" "}{row.hourlyAmount}<UiText>/hour ·</UiText>{" "}{row.reference}</p>}
    {admin && row !== undefined && <form onSubmit={save}>
      <Text name="approvedMinutes" label={uiTranslate("Approved minutes")} defaultValue={row?.approvedMinutes} type="number" min={1} max={44640} />
      <Text name="hourlyAmount" label={uiTranslate("Approved hourly INR")} defaultValue={row?.hourlyAmount} type="number" min="0.01" step="0.01" />
      <Text name="reference" label={uiTranslate("Approval reference")} defaultValue={row?.reference} maxLength={120} />
      <button className="btn btn-primary" disabled={busy}><UiText>Save approved overtime</UiText></button>
    </form>}
  </details>;
}

function CalculatedDraft({ month, busy, generate, hasRules }) {
  useUiLocale();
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
    <label><span><input type="checkbox" checked={useAttendance} onChange={(event) => setAttendance(event.target.checked)} />{" "}<UiText>Prorate earnings by complete attendance days</UiText></span></label>
    {useAttendance && <>
      <label><span><input type="checkbox" name="creditApprovedLeave" />{" "}<UiText>Credit approved paid leave</UiText></span></label>
      <label><span><input type="checkbox" checked={useThresholds} onChange={(event) => setThresholds(event.target.checked)} />{" "}<UiText>Use half-day and full-day attendance thresholds</UiText></span></label>
      {useThresholds && <>
        <Text name="halfDayPercent" label={uiTranslate("Minimum shift % for half pay")} type="number" min={1} max={99} />
        <Text name="fullDayPercent" label={uiTranslate("Minimum shift % for full pay")} type="number" min={2} max={100} />
      </>}
    </>}
    <label><span><input type="checkbox" name="useOvertime" />{" "}<UiText>Include authorized overtime for this month</UiText></span></label>
    {hasRules && <label><span><input type="checkbox" name="useStatutoryRules" defaultChecked />{" "}<UiText>Apply this month's configured rules</UiText></span></label>}
    <fieldset><legend><UiText>Other approved statutory deductions (optional)</UiText></legend>
      {rows.map((id) => <div className="campus-actions" key={id}>
        <Text name={`label-${id}`} label={uiTranslate("Deduction name")} maxLength={60} required={false} />
        <Text name={`amount-${id}`} label={uiTranslate("INR")} type="number" min={0} step="0.01" required={false} />
        <Text name={`ref-${id}`} label={uiTranslate("Approval reference")} maxLength={120} required={false} />
      </div>)}
      <button type="button" className="btn btn-secondary" disabled={rows.length >= 10} onClick={() => setRows([...rows, rows.length])}><UiText>Add deduction</UiText></button>
    </fieldset>
    <button className="btn btn-secondary" disabled={busy || !month}><UiText>Calculate draft for</UiText>{" "}{month}</button>
  </form>;
}

function AnnualLeavePolicies() {
  const [year, setYear] = useState(new Date().getFullYear());
  return <section><h3><UiText>Annual leave policies</UiText></h3>
    <label><UiText>Calendar year</UiText><input type="number" min={2000} max={2200} value={year} onChange={(event) => setYear(Number(event.target.value))} /></label>
    {year >= 2000 && year <= 2200 && <PolicyYear key={year} year={year} />}
  </section>;
}
function PolicyYear({ year }) {
  useUiLocale();
  const path = "/campus-operations/leave-policies";
  const data = useData(`${path}?year=${year}`);
  return <>
    <p><UiText>Use the same policy code in consecutive years to carry unused days forward. Policies with requests stay fixed.</UiText></p>
    <form onSubmit={(event) => {
      const values = fields(event);
      data.change("put", path, { ...values, year, allowance: Number(values.allowance), carryLimit: Number(values.carryLimit),
        paid: values.paid === "on", unlimited: values.unlimited === "on", excludeWeekends: values.excludeWeekends === "on" });
    }}>
      <Text name="code" label={uiTranslate("Policy code")} maxLength={30} />
      <Text name="name" label={uiTranslate("Policy name")} maxLength={80} />
      <Text name="allowance" label={uiTranslate("Annual allowance in days")} type="number" step="0.5" min={0} max={366} defaultValue={0} />
      <Text name="carryLimit" label={uiTranslate("Carry-forward cap in days")} type="number" step="0.5" min={0} max={366} defaultValue={0} />
      <label><UiText>Approval route</UiText><select name="approvalRoute">
        <option value="leadership">{uiTranslate("Principal or Vice Principal")}</option>
        <option value="principal">{uiTranslate("Principal only")}</option>
        <option value="vice_principal">{uiTranslate("Vice Principal only")}</option>
        <option value="hr">{uiTranslate("HR approval")}</option>
        <option value="hod_then_principal">{uiTranslate("Department Head, then Principal")}</option>
      </select></label>
      <label><span><input type="checkbox" name="paid" />{" "}<UiText>Paid leave</UiText></span></label>
      <label><span><input type="checkbox" name="unlimited" />{" "}<UiText>Unlimited quota</UiText></span></label>
      <label><span><input type="checkbox" name="excludeWeekends" />{" "}<UiText>Exclude Saturdays and Sundays</UiText></span></label>
      <Submit data={data}><UiText>Save policy</UiText></Submit>
    </form>
    <Rows data={data}>{(row) => <p key={row.id}>{row.code} · {row.name} · {row.paid ? uiTranslate("Paid") : uiTranslate("Unpaid")} ·
      {row.unlimited ? uiTranslate("Unlimited") : " "+uiMessage("{0} days + up to {1} carried",[row.allowanceUnits / 2,row.carryLimitUnits / 2])}</p>}</Rows>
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
  const [title, content] = sections[section ?? mode] || ["Campus operations", <p><UiText>Choose a workspace from navigation.</UiText></p>];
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
  useUiLocale();
  return config.inputs.map(([key, label, type]) => key === "activity"
    ? <label key={key}>{label}<select name={key} defaultValue={values[key] ?? ""} required>
      <option value="">{uiTranslate("Choose activity")}</option>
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
  return <section><h3><UiText>College governance</UiText></h3>
    <label><UiText>Workflow</UiText><select value={selected} onChange={(event) => setSelected(event.target.value)}>
      {modes.map(([key, config]) => <option key={key} value={key}>{config.title}</option>)}
    </select></label>
    {selected && <GovernanceQueue key={selected} workspace={workspace} kind={selected} />}
  </section>;
}

function GovernanceQueue({ workspace, kind }) {
  useUiLocale();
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
    {isScore && <p><UiText>Use the approved rubric for this assessment cycle. The report totals reviewed criteria entered in the ERP.</UiText></p>}
    {config.owner && <label><UiText>Find employee</UiText><input value={search} onChange={(event) => setSearch(event.target.value)} maxLength={120} /></label>}
    <form onSubmit={(event) => records.change("post", path, { ...governanceInput(fields(event)), ...(kind === "meeting" && { attendeeIds: attendees.map((item) => item.id) }) })}>
      <Text name="title" label={uiTranslate("Title")} maxLength={150} /><Text name="details" label={uiTranslate("Details")} maxLength={2000} />
      {config.department && <label><UiText>Department</UiText><select name="departmentId" required><option value="">{uiTranslate("Choose department")}</option>
        {records.departments?.map((item) => <option key={item.id} value={item.id}>{item.code} · {item.name}</option>)}
      </select></label>}
      {kind === "meeting" && <fieldset>
        <legend><UiText>Invited staff (</UiText>{attendees.length})</legend>
        {staff.items.map((item) => <label key={item.id}><span><input type="checkbox"
          checked={attendees.some(({ id }) => id === item.id)} onChange={(event) => setAttendees(event.target.checked
            ? [...attendees, item] : attendees.filter(({ id }) => id !== item.id))} /> {item.name}</span></label>)}
        {attendees.map((item) => <button className="btn btn-secondary" key={item.id} type="button"
          onClick={() => setAttendees(attendees.filter(({ id }) => id !== item.id))}><UiText>Remove</UiText>{" "}{item.name}</button>)}
      </fieldset>}
      {config.owner && kind !== "meeting" && <label><UiText>Employee</UiText><select name="ownerId" required><option value="">{uiTranslate("Choose employee")}</option>
        {staff.items.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>}
      <GovernanceFields config={config} />
      <Submit data={{ ...records, busy: records.busy || (kind === "meeting" && !attendees.length) }}>{isScore ? uiTranslate("Submit score for review") : uiMessage("Create {0} record",[kind])}</Submit>
    </form>
    {needsReport && <details onToggle={(event) => setReportOpened(event.currentTarget.open)}><summary>{config.title}{" "}<UiText>report</UiText></summary>
      {reportOpened && <>
        {kind === "accreditation" && <FilterDates period={period} onUpdate={setPeriod} />}
        <button className="btn btn-secondary" disabled={!reportRows.length}
          onClick={() => exportCsv(`${kind}-report.csv`, columns, reportRows)}><UiText>Download CSV</UiText></button>
        <div className="table-wrap"><table className="table">
          <thead><tr>{columns.map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
          <tbody>{reportRows.map(([code, ...cells], index) => <tr key={`${code}-${index}`}>
            <th scope="row">{code}</th>{cells.map((value, i) => <td key={columns[i + 1]}>{value}</td>)}
          </tr>)}</tbody>
        </table></div>
      </>}
      {report.status && <p role="status">{uiTranslate(report.status)}</p>}
    </details>}
    <Rows data={records}>{(row) => <article key={row.id} className="campus-row">
      <GovernanceSummary row={row} />
      {kind === "meeting" && <ul>{row.attendees.map((attendee) => <li key={attendee.userId}>{attendee.user.name} · {attendee.response}</li>)}</ul>}
      {(row.state === config.initial || ((kind === "budget" || isScore) && row.state === "approved")) && <form onSubmit={(event) =>
        records.change("patch", `${path}/${row.id}`, fields(event))}>
        <label><UiText>Decision</UiText><select name="state">{(row.state === "approved" ? [isScore ? "retired" : "closed"] : config.actions)
          .map((state) => <option key={state} value={state}>{state}</option>)}</select></label>
        {kind === "budget" && row.state === "approved" && <Text name="spent" label={uiTranslate("Actual spend (INR)")} type="number" min={0} step="0.01" />}
        <Text name="note" label={uiTranslate("Decision note")} maxLength={1000} /><Submit data={records}><UiText>Record decision</UiText></Submit>
      </form>}
      {row.state === "returned" && <form onSubmit={(event) =>
        records.change("put", `${path}/${row.id}/resubmit`, governanceInput(fields(event)))}>
        <Text name="details" label={uiTranslate("Revised details")} defaultValue={row.details} maxLength={2000} />
        <GovernanceFields config={config} values={row.payload} /><Submit data={records}><UiText>Resubmit</UiText></Submit>
      </form>}
    </article>}</Rows>
  </>;
}

function GovernanceSummary({ row }) {
  useUiLocale();
  const config = governance[row.kind];
  return <>
    <strong>{row.title} · {uiTranslate(row.state)}</strong>
    <p>{row.department?.name} {row.owner?.name}</p><p>{row.details}</p>
    {config.inputs.map(([key, label]) => <p key={key}>{label}: {key === "startsAt" ? time(row.payload[key]) : key === "activity" ? developmentActivities[row.payload[key]] : row.payload[key]}</p>)}
    {row.payload.spent != null && <p><UiText>Actual spend: INR</UiText>{" "}{row.payload.spent}</p>}
    {row.decisionNote && <p><UiText>Note:</UiText>{" "}{row.decisionNote}</p>}
  </>;
}

export function GovernancePage() {
  useUiLocale();
  return <DashboardLayout title={uiTranslate("College Governance")}><div className="campus-facility">
    <h2><UiText>College governance</UiText></h2><WorkflowAlerts type="accreditation" title={uiTranslate("Accreditation reminders")} /><GovernancePanel workspace="admin" />
  </div></DashboardLayout>;
}

export function MyLeadershipRecords({ embedded = false } = {}) {
  useUiLocale();
  const { user } = useAuth();
  const path = "/college-governance/mine";
  const records = useData(path);
  const Layout = embedded ? EmbeddedProfileSection : DashboardLayout;
  return <Layout title={uiTranslate("My College Assignments")}><div className="campus-facility">
    <h2><UiText>My college assignments</UiText></h2>
    {user?.role === "faculty" && <section>
      <h3><UiText>Submit faculty development evidence</UiText></h3>
      <form onSubmit={(event) => records.change("post", `${path}/development`, fields(event))}>
        <Text name="title" label={uiTranslate("Activity title")} maxLength={150} />
        <Text name="details" label={uiTranslate("Activity details")} maxLength={2000} />
        <GovernanceFields config={governance.faculty_development} />
        <Submit data={records}><UiText>Submit for review</UiText></Submit>
      </form>
    </section>}
    <Rows data={records}>{(row) => <section key={row.id}>
      <GovernanceSummary row={row} />
      {row.kind === "meeting" && <>
        <p><UiText>Your response:</UiText>{" "}{row.attendees[0]?.response || uiTranslate("invited")}</p>
        {row.state === "scheduled" && ["accepted", "declined"].map((response) => <button key={response} className="btn btn-secondary"
          disabled={records.busy} onClick={() => records.change("put", `${path}/${row.id}/rsvp`, { response })}>
          {response === "accepted" ? uiTranslate("Accept invitation") : uiTranslate("Decline invitation")}
        </button>)}
      </>}
      {row.kind === "faculty_development" && row.state === "returned" && <form onSubmit={(event) =>
        records.change("put", `${path}/development/${row.id}`, fields(event))}>
        <Text name="details" label={uiTranslate("Revised details")} maxLength={2000} defaultValue={row.details} />
        <GovernanceFields config={governance.faculty_development} values={row.payload} />
        <Submit data={records}><UiText>Resubmit evidence</UiText></Submit>
      </form>}
      {row.kind === "task" && row.state === "assigned" && <form onSubmit={(event) =>
        records.change("post", `${path}/${row.id}/complete`, fields(event))}>
        <Text name="note" label={uiTranslate("Completion notes")} maxLength={1000} /><Submit data={records}><UiText>Complete task</UiText></Submit>
      </form>}
    </section>}</Rows>
  </div></Layout>;
}

function EmbeddedProfileSection({children}) { return children; }
