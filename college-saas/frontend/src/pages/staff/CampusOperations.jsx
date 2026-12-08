import WorkflowAlerts from "./WorkflowAlerts";
import { Link } from "react-router-dom";
import { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import { useAuth } from "../../context/AuthContext";
import api, { apiErrorMessage } from "../../services/api";
import AdminExams from "../admin/AdminExams";
import MidResultsManager from "../shared/MidResultsManager";
import "../../styles/campus-facilities.css";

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
  if (!data.items) return <p role="status">Loading…</p>;
  return <>
    {data.items.length === 0 && <p>{empty}</p>}
    {data.items.map(render)}
    {(data.offset > 0 || data.hasMore) && <div className="campus-actions">
      <button className={button} disabled={data.offset === 0} onClick={() => data.setOffset(data.offset - 25)}>Previous</button>
      <button className={button} disabled={!data.hasMore} onClick={() => data.setOffset(data.offset + 25)}>Next</button>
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

function Panel({ title, children }) {
  return <DashboardLayout title={title}>
    <div className="campus-facility"><div className="page-header"><h2>{title}</h2></div>{children}</div>
  </DashboardLayout>;
}

export function ExaminationCell() {
  const [view, setView] = useState("schedule");
  const tabs = [["schedule", "Exam schedule"], ["seating", "Seating and invigilation"], ["mid", "Mid results"], ["semester", "Semester results"]];
  const nav = <nav className="campus-actions" aria-label="Examination Cell">
    <Link className={button} to="/staff/advanced/exam-office">Registration and revaluation</Link>
    {tabs.map(([key, title]) => <button key={key} className={view === key ? primary : button}
      type="button" aria-pressed={view === key} onClick={() => setView(key)}>{title}</button>)}
  </nav>;
  if (view === "schedule") return <AdminExams delegated navigation={nav} title="Examination Cell" />;
  if (view === "mid") return <MidResultsManager delegated navigation={nav} />;
  return <Panel title="Examination Cell">{nav}{view === "semester" ? <SemesterReview /> : <ExamSeating />}</Panel>;
}

export function StaffRequests() {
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
  return <Panel title="My Requests">
    <section><h3>Submit a request</h3>
      <form onSubmit={(event) => submit(event, (fields, form) => action.run(() => api.post(`${prefix}/requests`, { ...fields, kind, halfDay: fields.halfDay === "on" }), form))}>
        <label>Type<select value={kind} onChange={(event) => setKind(event.target.value)}>
          {user.role !== "student" && <option value="leave">Leave</option>}
          <option value="grievance">Grievance</option><option value="maintenance">IT or maintenance support</option>
        </select></label>
        {kind === "leave" && <>
          <label>From<input name="startDate" type="date" value={from} onChange={(event) => setFrom(event.target.value)} required /></label>
          <Input title="Through" name="endDate" type="date" />
          {!!policies?.length && <>
            <label>Leave policy<select key={year} name="leavePolicyId" required><option value="">Select policy</option>
              {policies.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.paid ? "Paid" : "Unpaid"} · {item.available === null ? "Unlimited" : `${item.available / 2} days available`}</option>)}
            </select></label>
            <label><span><input name="halfDay" type="checkbox" /> Half-day request</span></label>
          </>}
        </>}
        <Input title="Subject" name="title" maxLength={120} />
        <label>Details<textarea name="details" rows={3} maxLength={2000} required /></label>
        <button className={primary} disabled={action.busy || (kind === "leave" && !policies)}>Submit request</button>
      </form>
      <Status {...action} />
      {kind === "leave" && <WorkflowAlerts type="leave" title="Leave updates" />}
      {kind === "leave" && <Status error={policyError} />}
      {kind === "leave" && !!policies?.length && <ul>{policies.map((item) => <li key={item.id}>
        {item.name} · {item.available === null ? "Unlimited" : `${item.available / 2} days available`} · {item.carried / 2} carried forward · {item.reserved / 2} pending
      </li>)}</ul>}
    </section>
    <section><h3>Request history</h3>
      <List data={requests} render={(row) => <article key={row.id} className="campus-row">
        <strong>{row.title}</strong> · {label(row.kind)} · {label(row.state)}
        {row.startDate && <p>{date(row.startDate)} to {date(row.endDate)}{row.leaveEndorsedAt && " · Endorsed by department head"}</p>}
        {row.leavePolicy && <p>{row.leavePolicy.name} · {row.leaveUnits / 2} days</p>}
        <p>{row.details}</p>{row.response && <p>Response: {row.response}</p>}
        {row.kind === "leave" && ["open", "approved"].includes(row.state) &&
          (row.state === "open" || row.startDate?.slice(0, 10) > new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date())) &&
          <button className={button} disabled={action.busy} onClick={() => action.run(() => api.post(`${prefix}/requests/${row.id}/withdraw`))}>Withdraw leave</button>}
      </article>} />
    </section>
  </Panel>;
}

export function LeaveCalendar({ workspace, revision }) {
  const [month, setMonth] = useState(() => new Intl.DateTimeFormat("sv-SE", {
    year: "numeric", month: "2-digit", timeZone: "Asia/Kolkata",
  }).format(new Date()));
  const path = workspace ? `${prefix}/leadership/${workspace}/leave/calendar` : `${prefix}/leave-calendar`;
  const rows = useList(`${path}?month=${month}`, revision);
  return <section>
    <h3>Approved leave calendar</h3>
    <label>Month<input type="month" value={month} onChange={(event) => {
      if (event.target.value) {
        setMonth(event.target.value);
        rows.setOffset(0);
      }
    }} /></label>
    <List data={rows} empty="No approved leave overlaps this month." render={(entry) =>
      <p key={entry.id}>{date(entry.startDate)} to {date(entry.endDate)} · {entry.requester.name}
        {entry.leaveUnits != null && ` · ${entry.leaveUnits / 2} days total`}</p>} />
  </section>;
}

export function LeadershipRequests({ workspace, kind }) {
  const path = `${prefix}/leadership/${workspace}/${kind}`;
  const rows = useList(path);
  const [revision, setRevision] = useState(0);
  const action = useAction(() => { rows.refresh(); setRevision((value) => value + 1); });
  return <section>
    {kind === "leave" && !["hr", "hod"].includes(workspace) && <LeaveCalendar workspace={workspace} revision={revision} />}
    <h3>{kind === "leave" ? "Leave applications" : "Grievances"}</h3>
    <Status {...action} />
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.title}</strong> · {row.requester.name} · {label(row.state)}
      {row.startDate && <p>{date(row.startDate)} to {date(row.endDate)}{row.leaveEndorsedAt && " · Endorsed by department head"}</p>}
      {row.leavePolicy && <p>{row.leavePolicy.name} · {row.leaveUnits / 2} days · {row.leavePolicy.paid ? "Paid" : "Unpaid"}</p>}
      <p>{row.details}</p>
      {row.response && <p>Response: {row.response}</p>}
      {row.state === "open" && <form onSubmit={(event) => {
        const state = event.nativeEvent.submitter?.value;
        if (state) submit(event, ({ response }) => action.run(() => api.patch(`${path}/${row.id}`, { state, response })));
        else event.preventDefault();
      }}>
        <label>Decision note<textarea name="response" maxLength={1000} rows={2} /></label>
        {kind === "leave" ? <>
          <button className={primary} value={workspace === "hod" ? "endorsed" : "approved"} disabled={action.busy}>
            {workspace === "hod" ? "Endorse for Principal review" : "Approve leave"}</button>
          <button className={button} value="declined" disabled={action.busy}>Decline leave</button>
        </> : <button className={primary} value="resolved" disabled={action.busy}>Resolve grievance</button>}
      </form>}
    </article>} />
  </section>;
}

export function LeadershipResultReview({ workspace }) {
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

  return <section><h3>Exam result approvals</h3>
    <Status {...action} />
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.branch.code} · Year {row.year} · Sem {row.semester} · Section {row.section} · {row.examType}</strong>{" "}
      <button className={button} disabled={action.busy} onClick={() => open(row.id)}>Review marks</button>
      {row.id === selected && sheet && <>
        <div className="table-wrap" style={{ maxHeight: 350 }}>
          <table className="table"><thead><tr><th scope="col">Roll number</th><th scope="col">Subject</th>{row.examType === "Semester" && <th scope="col">Internal / Assignment / Lab / Exam</th>}<th scope="col">Score</th><th scope="col">Grade</th></tr></thead>
            <tbody>{sheet.marks.map((mark) => <tr key={mark.id}>
              <td>{mark.rollNumber}</td><td>{mark.subject}</td>{row.examType === "Semester" &&
                <td>{mark.internal} / {mark.assignment} / {mark.lab} / {mark.examMarks}</td>}<td>{mark.absent ? "Absent" : `${mark.marks} / ${mark.maxMarks}`}</td><td>{mark.grade || "—"}</td>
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
          <label>Review note<textarea name="note" rows={2} maxLength={500} /></label>
          <button className={primary} value="approved" disabled={action.busy}>Approve marks</button>
          <button className={button} value="changes_requested" disabled={action.busy}>Request changes</button>
        </form>
      </>}
    </article>} />
  </section>;
}

function ReceptionLookup() {
  const [matches, setMatches] = useState(null);
  const action = useAction();
  return <section><h3>Find a student</h3>
    <form onSubmit={(event) => submit(event, ({ search }) => action.run(async () => {
      const response = await api.get(`${prefix}/visitor-students`, { params: { search } });
      setMatches(response.data.data);
      return response;
    }))}>
      <Input title="Student name or roll number" name="search" maxLength={120} />
      <button className={button} disabled={action.busy}>Find student</button>
    </form>
    <Status error={action.error} />
    {matches?.length === 0 && <p>No matching students.</p>}
    {!!matches?.length && <ul>{matches.map((student) => <li key={student._id}>{student.rollNumber} · {student.user.name}</li>)}</ul>}
  </section>;
}

export function StaffNotices() {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.get("/notices", { signal: controller.signal }).then(({ data }) => setRows(data.data))
      .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); });
    return () => controller.abort();
  }, []);
  return <Panel title="College Announcements"><section>
    <Status error={error} />
    {!rows && !error && <p role="status">Loading announcements…</p>}
    {rows?.length === 0 && <p>No active announcements.</p>}
    {rows?.map((row) => <article className="campus-row" key={row._id}>
      <strong>{row.title}</strong> · {date(row.publishDate)}<p>{row.description}</p>
    </article>)}
  </section></Panel>;
}

export function Receptionist() {
  const [search, setSearch] = useState("");
  return <Panel title="Receptionist"><label>Find visitor <input type="search" value={search} maxLength={120}
    onChange={(event) => setSearch(event.target.value)} /></label>
    <VisitorDesk key={search} search={search} />
    <ReceptionLookup />
  </Panel>;
}

function VisitorDesk({ search }) {
  const path = `${prefix}/visitors`;
  const rows = useList(`${path}?search=${encodeURIComponent(search)}`);
  const action = useAction(rows.refresh);
  return <>
    <section><h3>Register a visitor</h3>
      <form onSubmit={(event) => submit(event, (fields, form) => action.run(() => api.post(path,
        { ...fields, appointmentAt: asIndiaTime(fields.appointmentAt) }), form))}>
        <Input title="Visitor name" name="name" maxLength={120} />
        <Input title="Phone" name="phone" type="tel" maxLength={30} required={false} />
        <Input title="Host or office" name="host" maxLength={120} />
        <Input title="Purpose" name="purpose" maxLength={240} />
        <Input title="Appointment time (IST, optional)" name="appointmentAt" type="datetime-local" required={false} />
        <button className={primary} disabled={action.busy}>Register visitor</button>
      </form>
      <Status {...action} />
    </section>
    <section><h3>Visitor history</h3>
      <List data={rows} render={(row) => {
        const state = row.cancelledAt ? "Cancelled" : row.checkedOutAt ? "Checked out" : row.checkedInAt ? "On campus" : "Expected";
        const change = (operation) => action.run(() => api.patch(`${path}/${row.id}`, { action: operation }));
        return <article className="campus-row" key={row.id}>
          <strong>{row.name}</strong> · {state} · Pass {row.id}
          <p>{row.purpose} · Host {row.host}{row.phone && ` · ${row.phone}`}</p>
          {row.appointmentAt && <p>Appointment {time(row.appointmentAt)}</p>}
          {row.checkedInAt && <p>Arrived {time(row.checkedInAt)} · Left {time(row.checkedOutAt)}</p>}
          <div className="campus-actions">
            {state === "Expected" && <>
              <button className={primary} disabled={action.busy} onClick={() => change("check_in")}>Check in</button>
              <button className={button} disabled={action.busy} onClick={() => change("cancel")}>Cancel visit</button>
            </>}
            {["Expected", "On campus"].includes(state) && <button className={button} disabled={action.busy}
              onClick={() => action.run(() => download(`${extended}/visitors/${row.id}/pass`, `visitor-pass-${row.id}.pdf`))}>Download printable pass</button>}
            {state === "On campus" && <button className={primary} disabled={action.busy} onClick={() => change("check_out")}>Check out</button>}
          </div>
        </article>;
      }} />
    </section>
  </>;
}

export function Maintenance() {
  const [active, setActive] = useState(true);
  const [assets, setAssets] = useState(false);
  return <Panel title="IT and Maintenance Support">
    <nav className="campus-actions" aria-label="Maintenance workspace">
      <Link className={button} to="/staff/advanced/maintenance">Maintenance schedule</Link>
      <button className={assets ? button : primary} aria-pressed={!assets} onClick={() => setAssets(false)}>Support tickets</button>
      <button className={assets ? primary : button} aria-pressed={assets} onClick={() => setAssets(true)}>Asset register</button>
    </nav>
    {assets ? <AssetRegister /> : <><label><input type="checkbox" checked={active}
    onChange={(event) => setActive(event.target.checked)} /> Active tickets only</label>
    <MaintenanceQueue key={String(active)} active={active} /></>}
  </Panel>;
}

function MaintenanceQueue({ active }) {
  const { user } = useAuth();
  const path = `${prefix}/maintenance`;
  const rows = useList(`${path}?state=${active ? "active" : "all"}`);
  const action = useAction(rows.refresh);
  return <section><h3>Support tickets</h3>
    <Status {...action} />
    <List data={rows} render={(row) => {
      const change = (operation, fields) => action.run(() => api.patch(`${path}/${row.id}`, { action: operation, ...fields }));
      return <article className="campus-row" key={row.id}>
        <strong>{row.title}</strong> · {label(row.state)} · {row.requester.name}
        <p>{row.details}</p>
        {row.assignee && <p>Assigned to {row.assignee.name}</p>}
        {row.response && <p>Resolution: {row.response}</p>}
        {row.state !== "resolved" && <div className="campus-actions">
          <label>Priority<select value={row.priority} disabled={action.busy}
            onChange={(event) => change("prioritize", { priority: event.target.value })}>
            <option value="normal">Normal</option><option value="high">High</option><option value="urgent">Urgent</option>
          </select></label>
          {row.state === "open" && <button className={primary} disabled={action.busy} onClick={() => change("claim")}>Assign to me</button>}
        </div>}
        {row.state === "in_progress" && (row.assigneeId === user.id || user.role === "admin") &&
          <form onSubmit={(event) => submit(event, (fields) => change("resolve", fields))}>
            <label>Resolution<textarea name="response" required rows={2} maxLength={1000} /></label>
            <button className={primary} disabled={action.busy}>Resolve ticket</button>
          </form>}
      </article>;
    }} />
  </section>;
}

export function Placement() {
  const companies = useList(`${prefix}/companies`);
  const drives = useList(`${prefix}/drives`);
  const companyAction = useAction(companies.refresh);
  const driveAction = useAction(drives.refresh);
  const [selected, setSelected] = useState(null);
  return <Panel title="Placement Officer">
    <Link className={button} to="/staff/advanced/placement-office">Training and analytics</Link>
    <section><h3>Companies</h3>
      <form onSubmit={(event) => submit(event, (fields, form) => companyAction.run(() => api.post(`${prefix}/companies`, fields), form))}>
        <Input title="Company name" name="name" maxLength={120} />
        <Input title="Recruiter email" name="contactEmail" type="email" required={false} />
        <button className={primary} disabled={companyAction.busy}>Register company</button>
      </form>
      <Status {...companyAction} />
      <List data={companies} render={(row) => <article className="campus-row" key={row.id}>
        <strong>{row.name}</strong>{row.contactEmail && ` · ${row.contactEmail}`}{" "}
        <button className={button} onClick={() => setSelected(row)}>Create drive</button>
      </article>} />
    </section>
    {selected && <section><h3>New drive · {selected.name}</h3>
      <form onSubmit={(event) => submit(event, (fields, form) => driveAction.run(() => api.post(`${prefix}/drives`,
        { ...fields, companyId: selected.id, minYear: Number(fields.minYear) }), form))}>
        <Input title="Role or drive title" name="title" maxLength={120} />
        <label>Type<select name="kind"><option value="job">Job</option><option value="internship">Internship</option></select></label>
        <label>Minimum study year<input name="minYear" type="number" min={1} max={5} defaultValue={1} required /></label>
        <Input title="Application deadline" name="deadline" type="date" />
        <label>Details<textarea name="details" required rows={3} maxLength={2000} /></label>
        <button className={primary} disabled={driveAction.busy}>List drive</button>
      </form>
    </section>}
    <section><h3>Placement drives</h3>
      <Status {...driveAction} />
      <List data={drives} render={(row) => <Drive key={row.id} row={row} action={driveAction} />} />
    </section>
  </Panel>;
}

function Drive({ row, action }) {
  const [open, setOpen] = useState(false);
  const path = `${prefix}/drives/${row.id}`;
  return <article className="campus-row">
    <strong>{row.title}</strong> · {row.company.name} · {label(row.kind)} · {row._count.applications} applications
    <p>Deadline {date(row.deadline)} · Year {row.minYear}+ {row.closedAt && " · Closed"}</p>
    <div className="campus-actions">
      <button className={button} onClick={() => setOpen((value) => !value)} aria-expanded={open}>{open ? "Hide applicants" : "View applicants"}</button>
      {!row.closedAt && <button className={button} disabled={action.busy} onClick={() => {
        if (window.confirm("Close this drive to new applications?")) action.run(() => api.patch(`${path}/close`));
      }}>Close applications</button>}
    </div>
    {open && <Applicants path={`${path}/applications`} job={row.kind === "job"} />}
  </article>;
}

function Applicants({ path, job }) {
  const rows = useList(path);
  const action = useAction(rows.refresh);
  return <>
    <Status {...action} />
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.applicant.name}</strong> · {row.applicant.student?.rollNumber} · {row.applicant.student?.branch.code} · {label(row.state)}
      {row.interviewAt && <p>Interview {time(row.interviewAt)}</p>}
      <PlacementFiles application={row} action={action} job={job} />
      {["applied", "interview"].includes(row.state) && <form onSubmit={(event) => {
        const decision = event.nativeEvent.submitter?.value;
        if (!decision) return event.preventDefault();
        submit(event, ({ interviewAt }) => action.run(() => api.patch(`${prefix}/applications/${row.id}`,
          { action: decision, interviewAt: asIndiaTime(interviewAt) })));
      }}>
        <Input title="Interview time (IST)" name="interviewAt" type="datetime-local" required={false} />
        <button className={button} value="interview" disabled={action.busy}>Schedule interview</button>
        <button className={primary} value="select" disabled={action.busy}>Select applicant</button>
        <button className={button} value="reject" disabled={action.busy}>Reject applicant</button>
      </form>}
    </article>} />
  </>;
}

export function StudentPlacement() {
  const path = `${prefix}/opportunities`;
  const rows = useList(path);
  const action = useAction(rows.refresh);
  return <Panel title="Placements and Internships"><Link className={button} to="/student/placement-training">Placement training</Link><section>
    <Status {...action} />
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.title}</strong> · {row.company.name} · {label(row.kind)}<p>{row.details}</p>
      <p>Apply by {date(row.deadline)}</p>
      {row.applications[0] ? <>
        <p>My application: {label(row.applications[0].state)}</p>
        {row.applications[0].interviewAt && <p>Interview {time(row.applications[0].interviewAt)}</p>}
        <PlacementFiles studentView application={row.applications[0]} action={action} />
      </> : <button className={primary} disabled={action.busy}
        onClick={() => action.run(() => api.post(`${path}/${row.id}/apply`))}>Apply</button>}
    </article>} />
  </section></Panel>;
}

export function CreateStaffAccount({ onCreated }) {
  const action = useAction(onCreated);
  return <section className="campus-facility">
    <h3>Create a non-teaching staff account</h3>
    <form onSubmit={(event) => submit(event, (fields, form) => action.run(() => api.post("/users/staff", fields), form))}>
      <Input title="Full name" name="name" maxLength={120} />
      <Input title="Work email" name="email" type="email" maxLength={200} />
      <label>Temporary password<input name="password" type="password" minLength={8} maxLength={72} required autoComplete="new-password" /></label>
      <button className={primary} disabled={action.busy}>Create staff account</button>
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
  const path = `${extended}/applications/${application.id}`;
  const canUpload = studentView ? ["applied", "interview"].includes(application.state)
    : application.state === "selected" && !application.offerDecision;
  const file = studentView ? "resume" : "offer";
  return <>
    <div className="campus-actions">
      {application.resumeUploadedAt && <button className={button} disabled={action.busy}
        onClick={() => action.run(() => download(`${path}/resume`, "resume.pdf"))}>Download résumé</button>}
      {application.offerUploadedAt && <button className={button} disabled={action.busy}
        onClick={() => action.run(() => download(`${path}/offer`, "offer-letter.pdf"))}>Download offer letter</button>}
      {application.annualPackage && <p>Annual job package ₹{Number(application.annualPackage).toLocaleString("en-IN")}</p>}
      {application.offerDecision && <p>Offer {application.offerDecision}{application.offerRespondedAt && ` · ${time(application.offerRespondedAt)}`}</p>}
      {studentView && application.offerUploadedAt && !application.offerDecision &&
        ["accepted", "declined"].map((decision) => <button key={decision} className={button} disabled={action.busy}
          onClick={() => {
            if (window.confirm(decision === "accepted" ? "Accept this offer?" : "Decline this offer?")) {
              action.run(() => api.patch(`${path}/offer`, { decision, version: application.offerUploadedAt }));
            }
          }}>{decision === "accepted" ? "Accept offer" : "Decline offer"}</button>)}
    </div>
    {canUpload && <form onSubmit={(event) => {
      event.preventDefault();
      const form = event.currentTarget;
      action.run(() => api.put(`${path}/${file}`, new FormData(form)), form);
    }}>
      <label>{studentView ? "Résumé" : "Offer letter"} (PDF, up to 2 MB)
        <input name="file" type="file" accept="application/pdf,.pdf" required />
      </label>
      {!studentView && job && <label>Annual job package in INR (optional)
        <input name="annualPackage" type="number" min="0.01" step="0.01" defaultValue={application.annualPackage || ""} />
      </label>}
      <button className={button} disabled={action.busy}>Upload {studentView ? "résumé" : "offer letter"}</button>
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
  const classes = useOptions("/exam-cell-results/classes");
  const [selected, setSelected] = useState("");
  const item = classes.rows[Number(selected)];
  return <section><h3>Semester result publication</h3>
    <p>Faculty enter semester marks in Faculty Marks. Submit a class for leadership approval before publishing its draft entries.</p>
    <Status error={classes.error} />
    <label>Class<select value={selected} onChange={(event) => setSelected(event.target.value)}>
      <option value="">Select a class</option>
      {classes.rows.map((row, index) => <option key={`${row.branch._id}/${row.year}/${row.semester}/${row.section}`} value={index}>
        {row.branch.code} · Year {row.year} · Semester {row.semester} · Section {row.section}
      </option>)}
    </select></label>
    {selected && item && <SemesterRelease key={selected} item={item} />}
  </section>;
}

function SemesterRelease({ item }) {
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
      <p>{review.value ? (review.value.current ? label(review.value.state) : "Draft changed. Submit it again.") : "No review submitted"}</p>
      {review.value?.note && <p>Review note: {review.value.note}</p>}
    </>}
    <div className="campus-actions">
      <button className={button} disabled={action.busy} onClick={() => action.run(() => api.post("/result-reviews/submit", params))}>Submit draft for approval</button>
      <button className={primary} disabled={action.busy || review?.value?.state !== "approved" || !review.value.current}
        onClick={() => action.run(() => api.post("/result-reviews/publish-semester", params))}>Publish approved results</button>
      <button className={button} disabled={action.busy} onClick={() => refresh((value) => value + 1)}>Refresh status</button>
    </div>
  </div>;
}

function ExamSeating() {
  const exams = useOptions("/exam-cell-exams");
  const [exam, setExam] = useState("");
  return <section><h3>Exam seating and invigilation</h3><Status error={exams.error} />
    <label>Exam<select value={exam} onChange={(event) => setExam(event.target.value)}>
      <option value="">Select an exam</option>
      {exams.rows.map((row) => <option key={row._id} value={row._id}>{row.name} · {row.branch?.code} · {date(row.date)}</option>)}
    </select></label>
    {exam && <ExamAssignments key={exam} examId={exam} />}
  </section>;
}

function ExamAssignments({ examId }) {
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
      <h4>Seat allocation</h4>
      <label>Find student by name or roll number<input type="search" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} /></label>
      <form onSubmit={(event) => submit(event, (fields, form) => put("seats", { ...fields, seat: Number(fields.seat) }, form))}>
        <label>Student<select name="studentId" required><option value="">Select student</option>
          {result?.items.map((row) => <option key={row.id} value={row.id}>{row.rollNumber} · {row.user.name}</option>)}
        </select></label>
        <Input title="Room" name="room" maxLength={60} />
        <label>Seat number<input name="seat" type="number" min={1} max={10000} required /></label>
        <button className={primary} disabled={action.busy}>Allocate seat</button>
      </form>
      <ul>{result?.seats.map((row) => <li key={row.id}>{row.room} · Seat {row.seat} · {row.student.rollNumber} · {row.student.user.name}{" "}
        <button className={button} disabled={action.busy} onClick={() => remove("seats", row.id)}>Remove seat</button></li>)}</ul>
    </div>
    <div className="campus-row">
      <h4>Invigilation</h4>
      <label>Find employee by name<input type="search" value={staffSearch} onChange={(event) => setStaffSearch(event.target.value)} /></label>
      <form onSubmit={(event) => submit(event, (fields, form) => put("invigilators", fields, form))}>
        <label>Invigilator<select name="userId" required><option value="">Select employee</option>
          {staff.rows.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>
        <Input title="Room" name="room" maxLength={60} />
        <button className={primary} disabled={action.busy}>Assign invigilator</button>
      </form>
      <ul>{result?.invigilators.map((row) => <li key={row.id}>{row.room} · {row.user.name}{" "}
        <button className={button} disabled={action.busy} onClick={() => remove("invigilators", row.id)}>Remove duty</button></li>)}</ul>
    </div>
  </>;
}

export function MyExamAssignments() {
  const { user } = useAuth();
  const data = useList(`${extended}/my-exams`);
  return <Panel title={user.role === "student" ? "My Exam Seats" : "My Invigilation Duties"}><section>
    <List data={data} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.exam.name}</strong> · {date(row.exam.date)} · {row.exam.time || "Time to be announced"}
      <p>Room {row.room}{row.seat && ` · Seat ${row.seat}`}</p>
    </article>} />
  </section></Panel>;
}

export function MyStaffAttendance() {
  const path = `${extended}/attendance/mine`;
  const rows = useList(path);
  const action = useAction(rows.refresh);
  const todayKey = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
  const existing = rows.items?.find((row) => row.day.slice(0, 10) === todayKey);
  return <Panel title="My Staff Attendance"><section>
    <Status {...action} />
    {rows.items && rows.offset === 0 && !existing?.checkedOutAt && <button className={primary} disabled={action.busy}
      onClick={() => action.run(() => api.post(path, { action: existing ? "check_out" : "check_in" }))}>
      {existing ? "Check out" : "Check in"}
    </button>}
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{date(row.day)}</strong><p>In {time(row.checkedInAt)} · Out {time(row.checkedOutAt)}</p>
    </article>} />
  </section></Panel>;
}

export function StaffAttendanceRegister() {
  const [day, setDay] = useState("");
  return <section><h3>Non-teaching staff attendance</h3>
    <label>Date (defaults to today)<input type="date" value={day} onChange={(event) => setDay(event.target.value)} /></label>
    <AttendanceDay key={day} day={day} />
  </section>;
}

function AttendanceDay({ day }) {
  const rows = useList(`${extended}/attendance${day ? `?day=${day}` : ""}`);
  const action = useAction(rows.refresh);
  const staff = useOptions("/payroll/staff-options");
  const dateField = day || new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Kolkata", dateStyle: "short" }).format(new Date());
  return <>
    <Status error={staff.error} /><Status {...action} />
    <details><summary>Correct an attendance punch</summary>
      <form onSubmit={(event) => submit(event, (values, form) => action.run(() => api.put(`${extended}/attendance/correction`, {
        ...values, date: dateField, checkedInAt: asIndiaTime(`${dateField}T${values.checkIn}`),
        checkedOutAt: asIndiaTime(`${dateField}T${values.checkOut}`),
      }), form))}>
        <label>Employee<select name="userId" required><option value="">Choose employee</option>
          {staff.rows.map((person) => <option key={person._id} value={person._id}>{person.user.name}</option>)}
        </select></label>
        <Input name="checkIn" title="Check-in (IST)" type="time" />
        <Input name="checkOut" title="Check-out (IST)" type="time" />
        <Input name="reason" title="Correction reason" maxLength={240} />
        <button className={primary} disabled={action.busy}>Save correction for {dateField}</button>
      </form>
    </details>
    <List data={rows} render={(row) => <article className="campus-row" key={row.id}>
      <strong>{row.user.name}</strong><p>In {time(row.checkedInAt)} · Out {time(row.checkedOutAt)}</p>
    </article>} />
  </>;
}

function AssetRegister() {
  const [search, setSearch] = useState("");
  return <section><h3>Asset register</h3>
    <label>Find asset<input type="search" value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} /></label>
    <Assets key={search} search={search} />
  </section>;
}

function Assets({ search }) {
  const path = `${extended}/assets`;
  const rows = useList(`${path}?search=${encodeURIComponent(search)}`);
  const action = useAction(rows.refresh);
  return <>
    <Status {...action} />
    <form onSubmit={(event) => submit(event, (fields, form) => action.run(() => api.post(path, fields), form))}>
      <Input title="Asset tag" name="code" maxLength={40} />
      <Input title="Asset name" name="name" maxLength={120} />
      <Input title="Storage location" name="location" maxLength={120} />
      <button className={primary} disabled={action.busy}>Register asset</button>
    </form>
    <List data={rows} render={(row) => <Asset key={row.id} row={row} action={action} />} />
  </>;
}

function Asset({ row, action }) {
  const [open, setOpen] = useState(false);
  const path = `${extended}/assets/${row.id}`;
  return <article className="campus-row">
    <strong>{row.code} · {row.name}</strong> · {label(row.condition)}
    <p>{row.location} · {row.retiredAt ? "Retired" : row.holder?.name ? `Assigned to ${row.holder.name}` : "Available"}</p>
    <button className={button} aria-expanded={open} onClick={() => setOpen((value) => !value)}>{open ? "Hide asset details" : "Open asset details"}</button>
    {open && <AssetDetails path={path} row={row} action={action} />}
  </article>;
}

function AssetDetails({ path, row, action }) {
  const history = useList(`${path}/history`);
  const [search, setSearch] = useState("");
  const [operation, setOperation] = useState(row.holder ? "return" : "assign");
  const staff = useOptions(`${extended}/asset-staff?search=${encodeURIComponent(search)}`);
  return <>
    {!row.retiredAt && <form onSubmit={(event) => submit(event, (fields) => action.run(() => api.patch(path, { ...fields, action: operation })))}>
      <label>Action<select value={operation} onChange={(event) => setOperation(event.target.value)}>
        {row.holder ? <option value="return">Return asset</option> : <><option value="assign">Assign asset</option><option value="retire">Retire asset</option></>}
        <option value="condition">Update condition</option>
      </select></label>
      {operation === "assign" && <>
        <label>Find employee<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
        <label>Employee<select name="holderId" required><option value="">Select employee</option>
          {staff.rows.map((person) => <option value={person.id} key={person.id}>{person.name}</option>)}
        </select></label>
        <Status error={staff.error} />
      </>}
      {operation === "return" && <Input name="location" title="Return location" maxLength={120} />}
      {operation === "condition" && <label>Condition<select name="condition" defaultValue={row.condition}>
        {["good", "needs_repair", "under_repair", "unusable"].map((condition) => <option value={condition} key={condition}>{label(condition)}</option>)}
      </select></label>}
      <Input name="note" title="Note" maxLength={500} required={operation === "retire"} />
      <button className={primary} disabled={action.busy}>Save asset change</button>
    </form>}
    <h4>History</h4>
    <List data={history} render={(event) => <p key={event.id}>{time(event.createdAt)} · {event.actorName} · {event.details}</p>} />
  </>;
}

export function DepartmentLeaveReview() {
  return <Panel title="Department Leave Review"><LeadershipRequests workspace="hod" kind="leave" /></Panel>;
}
