import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import { lazy as lazyPage } from "react";
import WorkflowAlerts from "./WorkflowAlerts";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { useAuth } from "../../../context/AuthContext";
import api, { apiErrorMessage } from "../../../services/api";
const AdminExams = lazyPage(() => import("../../admin/pages/AdminExams").then(m => ({ default: m.default })));
const MidResultsManager = lazyPage(() => import("../../shared/pages/MidResultsManager").then(m => ({ default: m.default })));
import "../../../styles/campus-facilities.css";

const prefix = "/campus-operations";
const extended = "/extended-operations";
const button = "btn btn-secondary";
const primary = "btn btn-primary";
const label = (value) => value.replaceAll("_", " ");
const date = (value) => value ? new Date(value).toLocaleDateString("en-IN", { timeZone: "Asia/Kolkata" }) : "—";
const time = (value) => value ? new Date(value).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }) : "—";
const asIndiaTime = (value) => value ? `${value}:00+05:30` : undefined;

function useAction(refresh) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function run(request, form) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      const reply = await request();
      setMessage(reply.data.message);
      form?.reset();
      refresh?.();
    } catch (failure) {
      setError(apiErrorMessage(failure));
    } finally {
      setBusy(false);
    }
  }
  return { run, busy, message, error };
}

function Status({ message, error }) {
  return <>{message && <p role="status">{message}</p>}{error && <p role="alert">{error}</p>}</>;
}

function useList(path, invalidation) {
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setError("");
    api.get(path, { params: { offset }, signal: controller.signal })
      .then(({ data }) => setResult(data.data))
      .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); });
    return () => controller.abort();
  }, [path, offset, revision, invalidation]);
  return {
    items: result?.items, hasMore: result?.hasMore, offset, setOffset, error,
    refresh: () => setRevision((value) => value + 1),
  };
}

function List({ data, render, empty = "No records found." }) {
  if (data.error) return <Status error={data.error} />;
  if (!data.items) return <p role="status"><UiText>Loading…</UiText></p>;
  return <>
    {data.items.length === 0 && <p>{empty}</p>}
    {data.items.map(render)}
    {(data.offset > 0 || data.hasMore) && <div className="campus-actions">
      <button className={button} disabled={data.offset === 0} onClick={() => data.setOffset(data.offset - 25)}><UiText>Previous</UiText></button>
      <button className={button} disabled={!data.hasMore} onClick={() => data.setOffset(data.offset + 25)}><UiText>Next</UiText></button>
    </div>}
  </>;
}

function Input({ title, name, type = "text", maxLength, required = true }) {
  return <label>{title}<input name={name} type={type} maxLength={maxLength} required={required} /></label>;
}

function submit(event, action) {
  event.preventDefault();
  const form = event.currentTarget;
  action(Object.fromEntries(new FormData(form)), form);
}

function Panel({ title, children, embedded = false }) {
  if(embedded) return <div className="campus-facility"><h3>{title}</h3>{children}</div>;
  return <DashboardLayout title={title}>
    <div className="campus-facility"><div className="page-header"><h2>{title}</h2></div>{children}</div>
  </DashboardLayout>;
}

export function ExaminationCell() {
  useUiLocale();
  const [view, setView] = useState("schedule");
  const tabs = [["schedule", "Exam schedule"], ["seating", "Seating and invigilation"], ["mid", "Mid results"], ["semester", "Semester results"]];
  const nav = <nav className="campus-actions" aria-label={uiTranslate("Examination Cell")}>
    <Link className={button} to="/staff/advanced/exam-office"><UiText>Registration and revaluation</UiText></Link>
    <Link className={button} to="/academic-progress"><UiText>Academic progress</UiText></Link>
    {tabs.map(([key, title]) => <button key={key} className={view === key ? primary : button}
      type="button" aria-pressed={view === key} onClick={() => setView(key)}>{title}</button>)}
  </nav>;
  if (view === "schedule") return <AdminExams delegated navigation={nav} title={uiTranslate("Examination Cell")} />;
  if (view === "mid") return <MidResultsManager delegated navigation={nav} />;
  return <Panel title={uiTranslate("Examination Cell")}>{nav}{view === "semester" ? <SemesterReview /> : <ExamSeating />}</Panel>;
}

export function StaffRequests({embedded = false} = {}) {
  useUiLocale();
  const { user } = useAuth();
  const [kind, setKind] = useState(user.role === "student" ? "grievance" : "leave");
  const requests = useList(`${prefix}/requests/mine`);
  const [from, setFrom] = useState("");
  const [policies, setPolicies] = useState(null);
  const [policyError, setPolicyError] = useState("");
  const [revision, refreshPolicies] = useState(0);
  const year = Number(from.slice(0, 4)) || new Date().getFullYear();
  const action = useAction(() => { requests.refresh(); refreshPolicies((value) => value + 1); });
  useEffect(() => {
    if (user.role === "student" || kind !== "leave") return;
    const controller = new AbortController();
    setPolicies(null);
    setPolicyError("");
    api.get(`${prefix}/leave-balances/mine`, { params: { year }, signal: controller.signal }).then(({ data }) => setPolicies(data.data))
      .catch((err) => { if (!controller.signal.aborted) setPolicyError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [user.role, kind, year, revision]);
  return <Panel embedded={embedded} title={uiTranslate("My Requests")}>
    <section><h3><UiText>Submit a request</UiText></h3>
      <form onSubmit={(event) => submit(event, (fields, form) => action.run(() => api.post(`${prefix}/requests`, { ...fields, kind, halfDay: fields.halfDay === "on" }), form))}>
        <label><UiText>Type</UiText><select value={kind} onChange={(event) => setKind(event.target.value)}>
          {user.role !== "student" && <option value="leave">{uiTranslate("Leave")}</option>}
          <option value="grievance">{uiTranslate("Grievance")}</option><option value="maintenance">{uiTranslate("IT or maintenance support")}</option>
        </select></label>
        {kind === "leave" && <>
          <label><UiText>From</UiText><input name="startDate" type="date" value={from} onChange={(event) => setFrom(event.target.value)} required /></label>
          <Input title={uiTranslate("Through")} name="endDate" type="date" />
          {!!policies?.length && <>
            <label><UiText>Leave policy</UiText><select key={year} name="leavePolicyId" required><option value="">{uiTranslate("Select policy")}</option>
              {policies.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.paid ? uiTranslate("Paid") : uiTranslate("Unpaid")} · {item.available === null ? uiTranslate("Unlimited") : uiMessage("{0} days available",[item.available / 2])}</option>)}
            </select></label>
            <label><span><input name="halfDay" type="checkbox" />{" "}<UiText>Half-day request</UiText></span></label>
          </>}
        </>}
        <Input title={uiTranslate("Subject")} name="title" maxLength={120} />
        <label><UiText>Details</UiText><textarea name="details" rows={3} maxLength={2000} required /></label>
        <button className={primary} disabled={action.busy || (kind === "leave" && !policies)}><UiText>Submit request</UiText></button>
      </form>
      <Status {...action} />
      {kind === "leave" && <WorkflowAlerts type="leave" title={uiTranslate("Leave updates")} />}
      {kind === "leave" && <Status error={policyError} />}
      {kind === "leave" && !!policies?.length && <ul>{policies.map((item) => <li key={item.id}>
        {item.name} · {item.available === null ? uiTranslate("Unlimited") : uiMessage("{0} days available",[item.available / 2])} · {item.carried / 2}{" "}<UiText>carried forward ·</UiText>{" "}{item.reserved / 2}{" "}<UiText>pending</UiText>{" "}</li>)}</ul>}
    </section>
    <section><h3><UiText>Request history</UiText></h3>
      <List data={requests} render={(row) => <article key={row.id} className="campus-row">
        <strong>{row.title}</strong> · {label(row.kind)} · {label(row.state)}
        {row.startDate && <p>{date(row.startDate)}{" "}<UiText>to</UiText>{" "}{date(row.endDate)}{row.leaveEndorsedAt && uiTranslate(" · Endorsed by department head")}</p>}
        {row.leavePolicy && <p>{row.leavePolicy.name} · {row.leaveUnits / 2}{" "}<UiText>days</UiText></p>}
        <p>{row.details}</p>{row.response && <p><UiText>Response:</UiText>{" "}{row.response}</p>}
        {row.kind === "leave" && ["open", "approved"].includes(row.state) &&
          (row.state === "open" || row.startDate?.slice(0, 10) > new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date())) &&
          <button className={button} disabled={action.busy} onClick={() => action.run(() => api.post(`${prefix}/requests/${row.id}/withdraw`))}><UiText>Withdraw leave</UiText></button>}
      </article>} />
    </section>
  </Panel>;
}

export function LeaveCalendar({ workspace, revision }) {
  useUiLocale();
  const [month, setMonth] = useState(() => new Intl.DateTimeFormat("sv-SE", {
    year: "numeric", month: "2-digit", timeZone: "Asia/Kolkata",
  }).format(new Date()));
  const path = workspace ? `${prefix}/leadership/${workspace}/leave/calendar` : `${prefix}/leave-calendar`;
  const rows = useList(`${path}?month=${month}`, revision);
  return <section>
    <h3><UiText>Approved leave calendar</UiText></h3>
    <label><UiText>Month</UiText><input type="month" value={month} onChange={(event) => {
      if (event.target.value) {
        setMonth(event.target.value);
        rows.setOffset(0);
      }
    }} /></label>
    <List data={rows} empty="No approved leave overlaps this month." render={(entry) =>
      <p key={entry.id}>{date(entry.startDate)}{" "}<UiText>to</UiText>{" "}{date(entry.endDate)} · {entry.requester.name}
        {entry.leaveUnits != null && " "+uiMessage("· {0} days total",[entry.leaveUnits / 2])}</p>} />
  </section>;
}

export function LeadershipRequests({ workspace, kind }) {
  useUiLocale();
  const path = `${prefix}/leadership/${workspace}/${kind}`;
  const rows = useList(path);
  const [revision, setRevision] = useState(0);
  const action = useAction(() => { rows.refresh(); setRevision((value) => value + 1); });
  return <section>
    {kind === "leave" && !["hr", "hod"].includes(workspace) && <LeaveCalendar workspace={workspace} revision={revision} />}
    <h3>{kind === "leave" ? uiTranslate("Leave applications") : uiTranslate("Grievances")}</h3>
    <Status {...action} />
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.title}</strong> · {row.requester.name} · {label(row.state)}
      {row.startDate && <p>{date(row.startDate)}{" "}<UiText>to</UiText>{" "}{date(row.endDate)}{row.leaveEndorsedAt && uiTranslate(" · Endorsed by department head")}</p>}
      {row.leavePolicy && <p>{row.leavePolicy.name} · {row.leaveUnits / 2}{" "}<UiText>days ·</UiText>{" "}{row.leavePolicy.paid ? uiTranslate("Paid") : uiTranslate("Unpaid")}</p>}
      <p>{row.details}</p>
      {row.response && <p><UiText>Response:</UiText>{" "}{row.response}</p>}
      {row.state === "open" && <form onSubmit={(event) => {
        const state = event.nativeEvent.submitter?.value;
        if (state) submit(event, ({ response }) => action.run(() => api.patch(`${path}/${row.id}`, { state, response })));
        else event.preventDefault();
      }}>
        <label><UiText>Decision note</UiText><textarea name="response" maxLength={1000} rows={2} /></label>
        {kind === "leave" ? <>
          <button className={primary} value={workspace === "hod" ? "endorsed" : "approved"} disabled={action.busy}>
            {workspace === "hod" ? uiTranslate("Endorse for Principal review") : uiTranslate("Approve leave")}</button>
          <button className={button} value="declined" disabled={action.busy}><UiText>Decline leave</UiText></button>
        </> : <button className={primary} value="resolved" disabled={action.busy}><UiText>Resolve grievance</UiText></button>}
      </form>}
    </article>} />
  </section>;
}

export function LeadershipResultReview({ workspace }) {
  useUiLocale();
  const path = `/result-reviews/${workspace}`;
  const rows = useList(path);
  const [selected, setSelected] = useState(null);
  const [sheet, setSheet] = useState(null);
  const action = useAction(rows.refresh);

  function open(id) {
    setSelected(id);
    setSheet(null);
    action.run(async () => {
      const response = await api.get(`${path}/${id}`);
      setSheet(response.data.data);
      return response;
    });
  }

  return <section><h3><UiText>Exam result approvals</UiText></h3>
    <Status {...action} />
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.branch.code}{" "}<UiText>· Year</UiText>{" "}{row.year}{" "}<UiText>· Sem</UiText>{" "}{row.semester}{" "}<UiText>· Section</UiText>{" "}{row.section} · {row.examType}</strong>{" "}
      <button className={button} disabled={action.busy} onClick={() => open(row.id)}><UiText>Review marks</UiText></button>
      {row.id === selected && sheet && <>
        <div className="table-wrap" style={{ maxHeight: 350 }}>
          <table className="table"><thead><tr><th scope="col"><UiText>Roll number</UiText></th><th scope="col"><UiText>Subject</UiText></th>{row.examType === "Semester" && <th scope="col"><UiText>Internal / Assignment / Lab / Exam</UiText></th>}<th scope="col"><UiText>Score</UiText></th><th scope="col"><UiText>Grade</UiText></th></tr></thead>
            <tbody>{sheet.marks.map((mark) => <tr key={mark.id}>
              <td>{mark.rollNumber}</td><td>{mark.subject}</td>{row.examType === "Semester" &&
                <td>{mark.internal} / {mark.assignment} / {mark.lab} / {mark.examMarks}</td>}<td>{mark.absent ? uiTranslate("Absent") : `${mark.marks} / ${mark.maxMarks}`}</td><td>{mark.grade || "—"}</td>
            </tr>)}</tbody></table>
        </div>
        <form onSubmit={(event) => {
          const decision = event.nativeEvent.submitter?.value;
          if (!decision) return event.preventDefault();
          submit(event, ({ note }) => action.run(async () => {
            const response = await api.patch(`${path}/${row.id}`, { decision, note, version: sheet.version });
            setSheet(null);
            return response;
          }));
        }}>
          <label><UiText>Review note</UiText><textarea name="note" rows={2} maxLength={500} /></label>
          <button className={primary} value="approved" disabled={action.busy}><UiText>Approve marks</UiText></button>
          <button className={button} value="changes_requested" disabled={action.busy}><UiText>Request changes</UiText></button>
        </form>
      </>}
    </article>} />
  </section>;
}

function ReceptionLookup() {
  useUiLocale();
  const [matches, setMatches] = useState(null);
  const action = useAction();
  return <section><h3><UiText>Find a student</UiText></h3>
    <form onSubmit={(event) => submit(event, ({ search }) => action.run(async () => {
      const response = await api.get(`${prefix}/visitor-students`, { params: { search } });
      setMatches(response.data.data);
      return response;
    }))}>
      <Input title={uiTranslate("Student name or roll number")} name="search" maxLength={120} />
      <button className={button} disabled={action.busy}><UiText>Find student</UiText></button>
    </form>
    <Status error={action.error} />
    {matches?.length === 0 && <p><UiText>No matching students.</UiText></p>}
    {!!matches?.length && <ul>{matches.map((student) => <li key={student._id}>{student.rollNumber} · {student.user.name}</li>)}</ul>}
  </section>;
}

export function StaffNotices({embedded = false} = {}) {
  useUiLocale();
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.get("/notices", { signal: controller.signal }).then(({ data }) => setRows(data.data))
      .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); });
    return () => controller.abort();
  }, []);
  return <Panel embedded={embedded} title={uiTranslate("College Announcements")}><section>
    <Status error={error} />
    {!rows && !error && <p role="status"><UiText>Loading announcements…</UiText></p>}
    {rows?.length === 0 && <p><UiText>No active announcements.</UiText></p>}
    {rows?.map((row) => <article className="campus-row" key={row._id}>
      <strong>{row.title}</strong> · {date(row.publishDate)}<p>{row.description}</p>
    </article>)}
  </section></Panel>;
}

export function Receptionist() {
  useUiLocale();
  const [search, setSearch] = useState("");
  return <Panel title={uiTranslate("Receptionist")}><label><UiText>Find visitor</UiText>{" "}<input type="search" value={search} maxLength={120}
    onChange={(event) => setSearch(event.target.value)} /></label>
    <VisitorDesk key={search} search={search} />
    <ReceptionLookup />
  </Panel>;
}

function VisitorDesk({ search }) {
  useUiLocale();
  const path = `${prefix}/visitors`;
  const rows = useList(`${path}?search=${encodeURIComponent(search)}`);
  const action = useAction(rows.refresh);
  return <>
    <section><h3><UiText>Register a visitor</UiText></h3>
      <form onSubmit={(event) => submit(event, (fields, form) => action.run(() => api.post(path,
        { ...fields, appointmentAt: asIndiaTime(fields.appointmentAt) }), form))}>
        <Input title={uiTranslate("Visitor name")} name="name" maxLength={120} />
        <Input title={uiTranslate("Phone")} name="phone" type="tel" maxLength={30} required={false} />
        <Input title={uiTranslate("Host or office")} name="host" maxLength={120} />
        <Input title={uiTranslate("Purpose")} name="purpose" maxLength={240} />
        <Input title={uiTranslate("Appointment time (IST, optional)")} name="appointmentAt" type="datetime-local" required={false} />
        <button className={primary} disabled={action.busy}><UiText>Register visitor</UiText></button>
      </form>
      <Status {...action} />
    </section>
    <section><h3><UiText>Visitor history</UiText></h3>
      <List data={rows} render={(row) => {
        const state = row.cancelledAt ? "Cancelled" : row.checkedOutAt ? "Checked out" : row.checkedInAt ? "On campus" : "Expected";
        const change = (operation) => action.run(() => api.patch(`${path}/${row.id}`, { action: operation }));
        return <article className="campus-row" key={row.id}>
          <strong>{row.name}</strong> · {state}{" "}<UiText>· Pass</UiText>{" "}{row.id}
          <p>{row.purpose}{" "}<UiText>· Host</UiText>{" "}{row.host}{row.phone && ` · ${row.phone}`}</p>
          {row.appointmentAt && <p><UiText>Appointment</UiText>{" "}{time(row.appointmentAt)}</p>}
          {row.checkedInAt && <p><UiText>Arrived</UiText>{" "}{time(row.checkedInAt)}{" "}<UiText>· Left</UiText>{" "}{time(row.checkedOutAt)}</p>}
          <div className="campus-actions">
            {state === "Expected" && <>
              <button className={primary} disabled={action.busy} onClick={() => change("check_in")}><UiText>Check in</UiText></button>
              <button className={button} disabled={action.busy} onClick={() => change("cancel")}><UiText>Cancel visit</UiText></button>
            </>}
            {["Expected", "On campus"].includes(state) && <button className={button} disabled={action.busy}
              onClick={() => action.run(() => download(`${extended}/visitors/${row.id}/pass`, `visitor-pass-${row.id}.pdf`))}><UiText>Download printable pass</UiText></button>}
            {state === "On campus" && <button className={primary} disabled={action.busy} onClick={() => change("check_out")}><UiText>Check out</UiText></button>}
          </div>
        </article>;
      }} />
    </section>
  </>;
}

export function Maintenance() {
  useUiLocale();
  const [active, setActive] = useState(true);
  const [assets, setAssets] = useState(false);
  return <Panel title={uiTranslate("IT and Maintenance Support")}>
    <nav className="campus-actions" aria-label={uiTranslate("Maintenance workspace")}>
      <Link className={button} to="/staff/advanced/maintenance"><UiText>Maintenance schedule</UiText></Link>
      <button className={assets ? button : primary} aria-pressed={!assets} onClick={() => setAssets(false)}><UiText>Support tickets</UiText></button>
      <button className={assets ? primary : button} aria-pressed={assets} onClick={() => setAssets(true)}><UiText>Asset register</UiText></button>
    </nav>
    {assets ? <AssetRegister /> : <><label><input type="checkbox" checked={active}
    onChange={(event) => setActive(event.target.checked)} />{" "}<UiText>Active tickets only</UiText></label>
    <MaintenanceQueue key={String(active)} active={active} /></>}
  </Panel>;
}

function MaintenanceQueue({ active }) {
  useUiLocale();
  const { user } = useAuth();
  const path = `${prefix}/maintenance`;
  const rows = useList(`${path}?state=${active ? "active" : "all"}`);
  const action = useAction(rows.refresh);
  return <section><h3><UiText>Support tickets</UiText></h3>
    <Status {...action} />
    <List data={rows} render={(row) => {
      const change = (operation, fields) => action.run(() => api.patch(`${path}/${row.id}`, { action: operation, ...fields }));
      return <article className="campus-row" key={row.id}>
        <strong>{row.title}</strong> · {label(row.state)} · {row.requester.name}
        <p>{row.details}</p>
        {row.assignee && <p><UiText>Assigned to</UiText>{" "}{row.assignee.name}</p>}
        {row.response && <p><UiText>Resolution:</UiText>{" "}{row.response}</p>}
        {row.state !== "resolved" && <div className="campus-actions">
          <label><UiText>Priority</UiText><select value={row.priority} disabled={action.busy}
            onChange={(event) => change("prioritize", { priority: event.target.value })}>
            <option value="normal">{uiTranslate("Normal")}</option><option value="high">{uiTranslate("High")}</option><option value="urgent">{uiTranslate("Urgent")}</option>
          </select></label>
          {row.state === "open" && <button className={primary} disabled={action.busy} onClick={() => change("claim")}><UiText>Assign to me</UiText></button>}
        </div>}
        {row.state === "in_progress" && (row.assigneeId === user.id || user.role === "admin") &&
          <form onSubmit={(event) => submit(event, (fields) => change("resolve", fields))}>
            <label><UiText>Resolution</UiText><textarea name="response" required rows={2} maxLength={1000} /></label>
            <button className={primary} disabled={action.busy}><UiText>Resolve ticket</UiText></button>
          </form>}
      </article>;
    }} />
  </section>;
}

export function Placement() {
  useUiLocale();
  const companies = useList(`${prefix}/companies`);
  const drives = useList(`${prefix}/drives`);
  const companyAction = useAction(companies.refresh);
  const driveAction = useAction(drives.refresh);
  const [selected, setSelected] = useState(null);
  return <Panel title={uiTranslate("Placement Officer")}>
    <Link className={button} to="/staff/advanced/placement-office"><UiText>Training and analytics</UiText></Link>
    <section><h3><UiText>Companies</UiText></h3>
      <form onSubmit={(event) => submit(event, (fields, form) => companyAction.run(() => api.post(`${prefix}/companies`, fields), form))}>
        <Input title={uiTranslate("Company name")} name="name" maxLength={120} />
        <Input title={uiTranslate("Recruiter email")} name="contactEmail" type="email" required={false} />
        <button className={primary} disabled={companyAction.busy}><UiText>Register company</UiText></button>
      </form>
      <Status {...companyAction} />
      <List data={companies} render={(row) => <article className="campus-row" key={row.id}>
        <strong>{row.name}</strong>{row.contactEmail && ` · ${row.contactEmail}`}{" "}
        <button className={button} onClick={() => setSelected(row)}><UiText>Create drive</UiText></button>
      </article>} />
    </section>
    {selected && <section><h3><UiText>New drive ·</UiText>{" "}{selected.name}</h3>
      <form onSubmit={(event) => submit(event, (fields, form) => driveAction.run(() => api.post(`${prefix}/drives`,
        { ...fields, companyId: selected.id, minYear: Number(fields.minYear) }), form))}>
        <Input title={uiTranslate("Role or drive title")} name="title" maxLength={120} />
        <label><UiText>Type</UiText><select name="kind"><option value="job">{uiTranslate("Job")}</option><option value="internship">{uiTranslate("Internship")}</option></select></label>
        <label><UiText>Minimum study year</UiText><input name="minYear" type="number" min={1} max={5} defaultValue={1} required /></label>
        <Input title={uiTranslate("Application deadline")} name="deadline" type="date" />
        <label><UiText>Details</UiText><textarea name="details" required rows={3} maxLength={2000} /></label>
        <button className={primary} disabled={driveAction.busy}><UiText>List drive</UiText></button>
      </form>
    </section>}
    <section><h3><UiText>Placement drives</UiText></h3>
      <Status {...driveAction} />
      <List data={drives} render={(row) => <Drive key={row.id} row={row} action={driveAction} />} />
    </section>
  </Panel>;
}

function Drive({ row, action }) {
  useUiLocale();
  const [open, setOpen] = useState(false);
  const path = `${prefix}/drives/${row.id}`;
  return <article className="campus-row">
    <strong>{row.title}</strong> · {row.company.name} · {label(row.kind)} · {row._count.applications}{" "}<UiText>applications</UiText>{" "}<p><UiText>Deadline</UiText>{" "}{date(row.deadline)}{" "}<UiText>· Year</UiText>{" "}{row.minYear}+ {row.closedAt && uiTranslate(" · Closed")}</p>
    <div className="campus-actions">
      <button className={button} onClick={() => setOpen((value) => !value)} aria-expanded={open}>{open ? uiTranslate("Hide applicants") : uiTranslate("View applicants")}</button>
      {!row.closedAt && <button className={button} disabled={action.busy} onClick={() => {
        if (window.confirm(uiTranslate("Close this drive to new applications?"))) action.run(() => api.patch(`${path}/close`));
      }}><UiText>Close applications</UiText></button>}
    </div>
    {open && <Applicants path={`${path}/applications`} job={row.kind === "job"} />}
  </article>;
}

function Applicants({ path, job }) {
  useUiLocale();
  const rows = useList(path);
  const action = useAction(rows.refresh);
  return <>
    <Status {...action} />
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.applicant.name}</strong> · {row.applicant.student?.rollNumber} · {row.applicant.student?.branch.code} · {label(row.state)}
      {row.interviewAt && <p><UiText>Interview</UiText>{" "}{time(row.interviewAt)}</p>}
      <PlacementFiles application={row} action={action} job={job} />
      {["applied", "interview"].includes(row.state) && <form onSubmit={(event) => {
        const decision = event.nativeEvent.submitter?.value;
        if (!decision) return event.preventDefault();
        submit(event, ({ interviewAt }) => action.run(() => api.patch(`${prefix}/applications/${row.id}`,
          { action: decision, interviewAt: asIndiaTime(interviewAt) })));
      }}>
        <Input title={uiTranslate("Interview time (IST)")} name="interviewAt" type="datetime-local" required={false} />
        <button className={button} value="interview" disabled={action.busy}><UiText>Schedule interview</UiText></button>
        <button className={primary} value="select" disabled={action.busy}><UiText>Select applicant</UiText></button>
        <button className={button} value="reject" disabled={action.busy}><UiText>Reject applicant</UiText></button>
      </form>}
    </article>} />
  </>;
}

export function StudentPlacement() {
  useUiLocale();
  const path = `${prefix}/opportunities`;
  const rows = useList(path);
  const action = useAction(rows.refresh);
  return <Panel title={uiTranslate("Placements and Internships")}><Link className={button} to="/student/placement-training"><UiText>Placement training</UiText></Link><section>
    <Status {...action} />
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.title}</strong> · {row.company.name} · {label(row.kind)}<p>{row.details}</p>
      <p><UiText>Apply by</UiText>{" "}{date(row.deadline)}</p>
      {row.applications[0] ? <>
        <p><UiText>My application:</UiText>{" "}{label(row.applications[0].state)}</p>
        {row.applications[0].interviewAt && <p><UiText>Interview</UiText>{" "}{time(row.applications[0].interviewAt)}</p>}
        <PlacementFiles studentView application={row.applications[0]} action={action} />
      </> : <button className={primary} disabled={action.busy}
        onClick={() => action.run(() => api.post(`${path}/${row.id}/apply`))}><UiText>Apply</UiText></button>}
    </article>} />
  </section></Panel>;
}

export function CreateStaffAccount({ onCreated }) {
  useUiLocale();
  const action = useAction(onCreated);
  return <section className="campus-facility">
    <h3><UiText>Create a non-teaching staff account</UiText></h3>
    <form onSubmit={(event) => submit(event, (fields, form) => action.run(() => api.post("/users/staff", fields), form))}>
      <Input title={uiTranslate("Full name")} name="name" maxLength={120} />
      <Input title={uiTranslate("Work email")} name="email" type="email" maxLength={200} />
      <label><UiText>Temporary password</UiText><input name="password" type="password" minLength={8} maxLength={72} required autoComplete="new-password" /></label>
      <button className={primary} disabled={action.busy}><UiText>Create staff account</UiText></button>
    </form>
    <Status {...action} />
  </section>;
}

async function download(path, filename) {
  const response = await api.get(path, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { data: { message: "PDF downloaded" } };
}

function PlacementFiles({ application, action, studentView = false, job = false }) {
  useUiLocale();
  const path = `${extended}/applications/${application.id}`;
  const canUpload = studentView ? ["applied", "interview"].includes(application.state)
    : application.state === "selected" && !application.offerDecision;
  const file = studentView ? "resume" : "offer";
  return <>
    <div className="campus-actions">
      {application.resumeUploadedAt && <button className={button} disabled={action.busy}
        onClick={() => action.run(() => download(`${path}/resume`, "resume.pdf"))}><UiText>Download résumé</UiText></button>}
      {application.offerUploadedAt && <button className={button} disabled={action.busy}
        onClick={() => action.run(() => download(`${path}/offer`, "offer-letter.pdf"))}><UiText>Download offer letter</UiText></button>}
      {application.annualPackage && <p><UiText>Annual job package ₹</UiText>{Number(application.annualPackage).toLocaleString("en-IN")}</p>}
      {application.offerDecision && <p><UiText>Offer</UiText>{" "}{application.offerDecision}{application.offerRespondedAt && ` · ${time(application.offerRespondedAt)}`}</p>}
      {studentView && application.offerUploadedAt && !application.offerDecision &&
        ["accepted", "declined"].map((decision) => <button key={decision} className={button} disabled={action.busy}
          onClick={() => {
            if (window.confirm(decision === "accepted" ? "Accept this offer?" : "Decline this offer?")) {
              action.run(() => api.patch(`${path}/offer`, { decision, version: application.offerUploadedAt }));
            }
          }}>{decision === "accepted" ? uiTranslate("Accept offer") : uiTranslate("Decline offer")}</button>)}
    </div>
    {canUpload && <form onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      action.run(() => api.put(`${path}/${file}`, new FormData(form)), form);
    }}>
      <label>{studentView ? uiTranslate("Résumé") : uiTranslate("Offer letter")}{" "}<UiText>(PDF, up to 2 MB)</UiText>{" "}<input name="file" type="file" accept="application/pdf,.pdf" required />
      </label>
      {!studentView && job && <label><UiText>Annual job package in INR (optional)</UiText>{" "}<input name="annualPackage" type="number" min="0.01" step="0.01" defaultValue={application.annualPackage || ""} />
      </label>}
      <button className={button} disabled={action.busy}><UiText>Upload</UiText>{" "}{studentView ? uiTranslate("résumé") : uiTranslate("offer letter")}</button>
    </form>}
  </>;
}

function useOptions(path) {
  const [data, setData] = useState({ rows: [], error: "" });
  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { signal: controller.signal }).then(({ data: response }) => setData({
      rows: response.data.items ?? response.data, error: "",
    })).catch((error) => { if (!controller.signal.aborted) setData({ rows: [], error: apiErrorMessage(error) }); });
    return () => controller.abort();
  }, [path]);
  return data;
}

function SemesterReview() {
  useUiLocale();
  const classes = useOptions("/exam-cell-results/classes");
  const [selected, setSelected] = useState("");
  const item = classes.rows[Number(selected)];
  return <section><h3><UiText>Semester result publication</UiText></h3>
    <p><UiText>Faculty enter semester marks in Faculty Marks. Submit a class for leadership approval before publishing its draft entries.</UiText></p>
    <Status error={classes.error} />
    <label><UiText>Class</UiText><select value={selected} onChange={(event) => setSelected(event.target.value)}>
      <option value="">{uiTranslate("Select a class")}</option>
      {classes.rows.map((row, index) => <option key={`${row.branch._id}/${row.year}/${row.semester}/${row.section}`} value={index}>
        {row.branch.code}{uiTranslate("· Year")}{row.year}{uiTranslate("· Semester")}{row.semester}{uiTranslate("· Section")}{row.section}
      </option>)}
    </select></label>
    {selected && item && <SemesterRelease key={selected} item={item} />}
  </section>;
}

function SemesterRelease({ item }) {
  useUiLocale();
  const [revision, refresh] = useState(0);
  const [review, setReview] = useState(null);
  const params = { branch: item.branch._id, year: item.year, semester: item.semester, section: item.section, examType: "Semester" };
  const action = useAction(() => refresh((value) => value + 1));
  useEffect(() => {
    const controller = new AbortController();
    api.get("/result-reviews/status", { params, signal: controller.signal })
      .then(({ data }) => setReview({ value: data.data }))
      .catch((err) => { if (!controller.signal.aborted) setReview({ error: apiErrorMessage(err) }); });
    return () => controller.abort();
  }, [item, revision]);
  return <div className="campus-row">
    <Status {...action} /><Status error={review?.error} />
    {!!review && !review.error && <>
      <p>{review.value ? (review.value.current ? label(review.value.state) : uiTranslate("Draft changed. Submit it again.")) : uiTranslate("No review submitted")}</p>
      {review.value?.note && <p><UiText>Review note:</UiText>{" "}{review.value.note}</p>}
    </>}
    <div className="campus-actions">
      <button className={button} disabled={action.busy} onClick={() => action.run(() => api.post("/result-reviews/submit", params))}><UiText>Submit draft for approval</UiText></button>
      <button className={primary} disabled={action.busy || review?.value?.state !== "approved" || !review.value.current}
        onClick={() => action.run(() => api.post("/result-reviews/publish-semester", params))}><UiText>Publish approved results</UiText></button>
      <button className={button} disabled={action.busy} onClick={() => refresh((value) => value + 1)}><UiText>Refresh status</UiText></button>
    </div>
  </div>;
}

function ExamSeating() {
  useUiLocale();
  const exams = useOptions("/exam-cell-exams");
  const [exam, setExam] = useState("");
  return <section><h3><UiText>Exam seating and invigilation</UiText></h3><Status error={exams.error} />
    <label><UiText>Exam</UiText><select value={exam} onChange={(event) => setExam(event.target.value)}>
      <option value="">{uiTranslate("Select an exam")}</option>
      {exams.rows.map((row) => <option key={row._id} value={row._id}>{row.name} · {row.branch?.code} · {date(row.date)}</option>)}
    </select></label>
    {exam && <ExamAssignments key={exam} examId={exam} />}
  </section>;
}

function ExamAssignments({ examId }) {
  useUiLocale();
  const [studentSearch, setStudentSearch] = useState("");
  const [staffSearch, setStaffSearch] = useState("");
  const path = `${extended}/exam/${examId}`;
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const [revision, refresh] = useState(0);
  const action = useAction(() => refresh((value) => value + 1));
  const staff = useOptions(`${extended}/invigilator-options?search=${encodeURIComponent(staffSearch)}`);
  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { params: { search: studentSearch }, signal: controller.signal })
      .then(({ data }) => { setResult(data.data); setError(""); })
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [path, studentSearch, revision]);
  const put = (kind, data, form) => action.run(() => api.post(`${path}/${kind}`, data), form);
  const remove = (kind, id) => action.run(() => api.delete(`${path}/${kind}/${id}`));
  return <>
    <Status {...action} /><Status error={error || staff.error} />
    <div className="campus-row">
      <h4><UiText>Seat allocation</UiText></h4>
      <label><UiText>Find student by name or roll number</UiText><input type="search" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} /></label>
      <form onSubmit={(event) => submit(event, (fields, form) => put("seats", { ...fields, seat: Number(fields.seat) }, form))}>
        <label><UiText>Student</UiText><select name="studentId" required><option value="">{uiTranslate("Select student")}</option>
          {result?.items.map((row) => <option key={row.id} value={row.id}>{row.rollNumber} · {row.user.name}</option>)}
        </select></label>
        <Input title={uiTranslate("Room")} name="room" maxLength={60} />
        <label><UiText>Seat number</UiText><input name="seat" type="number" min={1} max={10000} required /></label>
        <button className={primary} disabled={action.busy}><UiText>Allocate seat</UiText></button>
      </form>
      <ul>{result?.seats.map((row) => <li key={row.id}>{row.room}{" "}<UiText>· Seat</UiText>{" "}{row.seat} · {row.student.rollNumber} · {row.student.user.name}{" "}
        <button className={button} disabled={action.busy} onClick={() => remove("seats", row.id)}><UiText>Remove seat</UiText></button></li>)}</ul>
    </div>
    <div className="campus-row">
      <h4><UiText>Invigilation</UiText></h4>
      <label><UiText>Find employee by name</UiText><input type="search" value={staffSearch} onChange={(event) => setStaffSearch(event.target.value)} /></label>
      <form onSubmit={(event) => submit(event, (fields, form) => put("invigilators", fields, form))}>
        <label><UiText>Invigilator</UiText><select name="userId" required><option value="">{uiTranslate("Select employee")}</option>
          {staff.rows.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>
        <Input title={uiTranslate("Room")} name="room" maxLength={60} />
        <button className={primary} disabled={action.busy}><UiText>Assign invigilator</UiText></button>
      </form>
      <ul>{result?.invigilators.map((row) => <li key={row.id}>{row.room} · {row.user.name}{" "}
        <button className={button} disabled={action.busy} onClick={() => remove("invigilators", row.id)}><UiText>Remove duty</UiText></button></li>)}</ul>
    </div>
  </>;
}

export function MyExamAssignments({embedded = false} = {}) {
  useUiLocale();
  const { user } = useAuth();
  const data = useList(`${extended}/my-exams`);
  return <Panel embedded={embedded} title={user.role === "student" ? uiTranslate("My Exam Seats") : uiTranslate("My Invigilation Duties")}><section>
    <List data={data} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.exam.name}</strong> · {date(row.exam.date)} · {row.exam.time || uiTranslate("Time to be announced")}
      <p><UiText>Room</UiText>{" "}{row.room}{row.seat && " "+uiMessage("· Seat {0}",[row.seat])}</p>
    </article>} />
  </section></Panel>;
}

export function MyStaffAttendance({embedded = false, onChange} = {}) {
  useUiLocale();
  const path = `${extended}/attendance/mine`;
  const rows = useList(path);
  const action = useAction(() => { rows.refresh(); onChange?.(); });
  const todayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
  const existing = rows.items?.find((row) => row.day.slice(0, 10) === todayKey);
  return <Panel embedded={embedded} title={uiTranslate("My Staff Attendance")}><section>
    <Status {...action} />
    {rows.items && rows.offset === 0 && !existing?.checkedOutAt && <button className={primary} disabled={action.busy}
      onClick={() => action.run(() => api.post(path, { action: existing ? "check_out" : "check_in" }))}>
      {existing ? uiTranslate("Check out") : uiTranslate("Check in")}
    </button>}
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{date(row.day)}</strong><p><UiText>In</UiText>{" "}{time(row.checkedInAt)}{" "}<UiText>· Out</UiText>{" "}{time(row.checkedOutAt)}</p>
    </article>} />
  </section></Panel>;
}

export function StaffAttendanceRegister() {
  const [day, setDay] = useState("");
  return <section><h3><UiText>Staff attendance register</UiText></h3>
    <label><UiText>Date (defaults to today)</UiText><input type="date" value={day} onChange={(event) => setDay(event.target.value)} /></label>
    <AttendanceDay key={day} day={day} />
  </section>;
}

function AttendanceDay({ day }) {
  useUiLocale();
  const rows = useList(`${extended}/attendance${day ? `?day=${day}` : ""}`);
  const action = useAction(rows.refresh);
  const staff = useOptions("/extended-operations/employee-options");
  const dateField = day || new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
  return <>
    <Status error={staff.error} /><Status {...action} />
    <details><summary><UiText>Correct an attendance punch</UiText></summary>
      <form onSubmit={(event) => submit(event, (values, form) => action.run(() => api.put(`${extended}/attendance/correction`, {
        ...values, date: dateField, checkedInAt: asIndiaTime(`${dateField}T${values.checkIn}`),
        checkedOutAt: asIndiaTime(`${dateField}T${values.checkOut}`),
      }), form))}>
        <label><UiText>Employee</UiText><select name="userId" required><option value="">{uiTranslate("Choose employee")}</option>
          {staff.rows.map((person) => <option key={person._id} value={person._id}>{person.user.name}</option>)}
        </select></label>
        <Input name="checkIn" title={uiTranslate("Check-in (IST)")} type="time" />
        <Input name="checkOut" title={uiTranslate("Check-out (IST)")} type="time" />
        <Input name="reason" title={uiTranslate("Correction reason")} maxLength={240} />
        <button className={primary} disabled={action.busy}><UiText>Save correction for</UiText>{" "}{dateField}</button>
      </form>
    </details>
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.user.name}</strong><p><UiText>In</UiText>{" "}{time(row.checkedInAt)}{" "}<UiText>· Out</UiText>{" "}{time(row.checkedOutAt)}</p>
    </article>} />
  </>;
}

function AssetRegister() {
  const [search, setSearch] = useState("");
  return <section><h3><UiText>Asset register</UiText></h3>
    <label><UiText>Find asset</UiText><input type="search" value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} /></label>
    <Assets key={search} search={search} />
  </section>;
}

function Assets({ search }) {
  useUiLocale();
  const path = `${extended}/assets`;
  const rows = useList(`${path}?search=${encodeURIComponent(search)}`);
  const action = useAction(rows.refresh);
  return <>
    <Status {...action} />
    <form onSubmit={(event) => submit(event, (fields, form) => action.run(() => api.post(path, fields), form))}>
      <Input title={uiTranslate("Asset tag")} name="code" maxLength={40} />
      <Input title={uiTranslate("Asset name")} name="name" maxLength={120} />
      <Input title={uiTranslate("Storage location")} name="location" maxLength={120} />
      <button className={primary} disabled={action.busy}><UiText>Register asset</UiText></button>
    </form>
    <List data={rows} render={(row) => <Asset key={row.id} row={row} action={action} />} />
  </>;
}

function Asset({ row, action }) {
  useUiLocale();
  const [open, setOpen] = useState(false);
  const path = `${extended}/assets/${row.id}`;
  return <article className="campus-row">
    <strong>{row.code} · {row.name}</strong> · {label(row.condition)}
    <p>{row.location} · {row.retiredAt ? uiTranslate("Retired") : row.holder?.name ? uiMessage("Assigned to {0}",[row.holder.name]) : uiTranslate("Available")}</p>
    <button className={button} aria-expanded={open} onClick={() => setOpen((value) => !value)}>{open ? uiTranslate("Hide asset details") : uiTranslate("Open asset details")}</button>
    {open && <AssetDetails path={path} row={row} action={action} />}
  </article>;
}

function AssetDetails({ path, row, action }) {
  useUiLocale();
  const history = useList(`${path}/history`);
  const [search, setSearch] = useState("");
  const [operation, setOperation] = useState(row.holder ? "return" : "assign");
  const staff = useOptions(`${extended}/asset-staff?search=${encodeURIComponent(search)}`);
  return <>
    {!row.retiredAt && <form onSubmit={(event) => submit(event, (fields) => action.run(() => api.patch(path, { ...fields, action: operation })))}>
      <label><UiText>Action</UiText><select value={operation} onChange={(event) => setOperation(event.target.value)}>
        {row.holder ? <option value="return">{uiTranslate("Return asset")}</option> : <><option value="assign">{uiTranslate("Assign asset")}</option><option value="retire">{uiTranslate("Retire asset")}</option></>}
        <option value="condition">{uiTranslate("Update condition")}</option>
      </select></label>
      {operation === "assign" && <>
        <label><UiText>Find employee</UiText><input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label><UiText>Employee</UiText><select name="holderId" required><option value="">{uiTranslate("Select employee")}</option>
          {staff.rows.map((person) => <option value={person.id} key={person.id}>{person.name}</option>)}
        </select></label>
        <Status error={staff.error} />
      </>}
      {operation === "return" && <Input name="location" title={uiTranslate("Return location")} maxLength={120} />}
      {operation === "condition" && <label><UiText>Condition</UiText><select name="condition" defaultValue={row.condition}>
        {["good", "needs_repair", "under_repair", "unusable"].map((condition) => <option value={condition} key={condition}>{label(condition)}</option>)}
      </select></label>}
      <Input name="note" title={uiTranslate("Note")} maxLength={500} required={operation === "retire"} />
      <button className={primary} disabled={action.busy}><UiText>Save asset change</UiText></button>
    </form>}
    <h4><UiText>History</UiText></h4>
    <List data={history} render={(event) => <p key={event.id}>{time(event.createdAt)} · {event.actorName} · {event.details}</p>} />
  </>;
}

export function DepartmentLeaveReview() {
  useUiLocale();
  return <Panel title={uiTranslate("Department Leave Review")}><LeadershipRequests workspace="hod" kind="leave" /></Panel>;
}
