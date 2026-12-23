import { lazy as lazyPage } from "react";
import { EmploymentReview } from "./EmploymentTerms";
import { Link } from "react-router-dom";
const SettlementReview = lazyPage(() => import("./EmploymentExits").then(m => ({ default: m.SettlementReview })));
import PayrollBreakdown from "../../shared/pages/PayrollBreakdown";
const GovernancePanel = lazyPage(() => import("./AdvancedCampus").then(m => ({ default: m.GovernancePanel })));
import { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
const LeadershipRequests = lazyPage(() => import("./CampusOperations").then(m => ({ default: m.LeadershipRequests })));
const LeadershipResultReview = lazyPage(() => import("./CampusOperations").then(m => ({ default: m.LeadershipResultReview })));
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/campus-facilities.css";

const currency = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const date = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeZone: "Asia/Kolkata" });
const percent = (value) => value == null ? "—" : `${Number(value).toFixed(1)}%`;
const formatDate = (value) => value ? date.format(new Date(value)) : "—";
const monthNow = () => new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date());

export const leadershipPermissions = {
  academics: "Academic performance",
  attendance: "Student attendance",
  workload: "Faculty workload",
  fees: "Fee summaries",
  calendar: "Calendar and notices",
  payroll_review: "Payroll review",
  settlements: "Settlement approval",
  employment_terms: "Probation and contract approval",
  result_review: "Exam result approvals",
  leave_review: "Leave approvals",
  grievances: "Grievance management",
  recruitment: "Recruitment approvals",
  appraisals: "Faculty appraisals",
  meetings_tasks: "Meetings and tasks",
  budgets: "Department budgets",
  accreditation: "Accreditation evidence",
};

function ReportTable({ headers, rows, empty = "No records found." }) {
  if (!rows.length) return <p>{empty}</p>;
  return <div className="table-wrap"><table className="table">
    <thead><tr>{headers.map((header) => <th scope="col" key={header}>{header}</th>)}</tr></thead>
    <tbody>{rows.map(([id, ...cells]) => <tr key={id}>
      {cells.map((value, index) => index === 0
        ? <th key={headers[index]} scope="row">{value}</th>
        : <td key={headers[index]}>{value}</td>)}
    </tr>)}</tbody>
  </table></div>;
}

function PayrollReview({ workspace }) {
  const [month, setMonth] = useState(monthNow);
  const [revision, setRevision] = useState(0);
  const [rows, setRows] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const path = `/payroll/review/${workspace}`;

  useEffect(() => {
    const controller = new AbortController();
    setRows(null);
    setError("");
    api.get(path, { params: { month }, signal: controller.signal })
      .then(({ data }) => setRows(data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [path, month, revision]);

  async function decide(event, draft) {
    event.preventDefault();
    const decision = event.nativeEvent.submitter?.value;
    if (!decision) return;
    const note = new FormData(event.currentTarget).get("note");
    if (decision === "changes_requested" && !note.trim()) {
      setError("Enter a reason for requesting changes.");
      return;
    }
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.post(`${path}/${draft.id}`, { decision, note, requestId: draft.reviewRequestId });
      setMessage(decision === "approved" ? "Draft approved. A college admin can now publish it." : "Draft returned for changes.");
      setRevision((value) => value + 1);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  return <section>
    <h3>Payroll review</h3>
    <div className="campus-actions">
      <label>Payroll month<input type="month" value={month} disabled={busy} onChange={(event) => {
        if (event.target.value) { setMonth(event.target.value); setMessage(""); }
      }} /></label>
      <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setRevision((value) => value + 1)}>Refresh requests</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!rows && !error && <p role="status">Loading review requests…</p>}
    {rows?.length === 0 && <p>No drafts awaiting your review for this month.</p>}
    {rows?.map((draft) => <article key={draft.reviewRequestId} className="campus-row">
      <strong>{draft.employeeName} · {draft.employeeCode}</strong>
      <p>Basic {currency.format(draft.basic)} · Allowances {currency.format(draft.allowances)} · Deductions {currency.format(draft.deductions)}</p>
      <p>Net pay {currency.format(draft.netPay)}</p>
      <PayrollBreakdown calculation={draft.calculation} showReferences />
      <form onSubmit={(event) => decide(event, draft)}>
        <label>Review note<textarea name="note" maxLength={500} rows={2} placeholder="Required when requesting changes" /></label>
        <button className="btn btn-primary" value="approved" disabled={busy}>Approve draft</button>
        <button className="btn btn-secondary" value="changes_requested" disabled={busy}>Request changes</button>
      </form>
    </article>)}
  </section>;
}

export default function LeadershipWorkspace({ title, workspace }) {
  const [overview, setOverview] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.get(`/leadership/${workspace}`, { signal: controller.signal })
      .then(({ data }) => setOverview(data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [workspace]);
  const { academics, attendance, workload, fees, calendar, permissions } = overview || {};

  return <DashboardLayout title={title}>
    <div className="campus-facility">
      <div className="page-header"><h2>{title}</h2>{permissions?.includes("fees") && <Link className="btn btn-secondary btn-sm" to="/staff/fee-concessions">Review fee concessions</Link>}</div>
      {error && <p role="alert">{error}</p>}
      {!overview && !error && <p role="status">Loading college overview…</p>}
      {permissions?.length === 0 && <p>Your college admin can enable reports and approvals in Staff Access.</p>}
      {academics && <section>
        <h3>Department academic performance</h3>
        <p>Average percentage across recorded subject marks for active students. Each recorded result counts once.</p>
        <ReportTable headers={["Department", "Active students", "Recorded results", "Average score"]}
          rows={academics.map((department) => [department.id, department.name, department.students, department.marksCount, percent(department.averagePercent)])} />
      </section>}
      {attendance && <section>
        <h3>Student attendance</h3>
        <p>{formatDate(attendance.since)} to {formatDate(attendance.through)}. Counts include recorded periods plus opening balances wholly inside this date range. Undated or partially overlapping balances are listed separately.</p>
        <ReportTable headers={["Department", "Marked classes", "Present", "Absent", "Attendance","Opening held included","Opening held outside/unknown range"]}
          rows={attendance.departments.map(({ id, name, sessions, present, absent,openingHeld,excludedOpeningHeld }) =>
            [id, name, sessions, present, absent, percent(present + absent ? present * 100 / (present + absent) : null),openingHeld||0,excludedOpeningHeld||0])} />
      </section>}
      {workload && <section>
        <h3>Faculty workload</h3>
        <ReportTable headers={["Faculty", "Employee code", "Department", "Subject allocations", "Timetabled periods per week"]}
          rows={workload.map(({ id, name, employeeId, department, allocations, weeklyPeriods }) => [id, name, employeeId, department, allocations, weeklyPeriods])} />
      </section>}
      {fees && <section>
        <h3>Fee summary · {fees.academicYear}</h3>
        <ReportTable headers={["Academic year", "Billed", "Collected", "Pending", "Accounts with balances"]}
          rows={[[fees.academicYear, fees.academicYear, currency.format(fees.billed), currency.format(fees.collected), currency.format(fees.pending), fees.accountsWithBalance]]} />
      </section>}
      {calendar && <section>
        <h3>Academic calendar</h3>
        <ReportTable headers={["Academic year", "Starts", "Ends", "Status"]}
          rows={calendar.years.map(({ id, label, startDate, endDate, isCurrent }) => [id, label, formatDate(startDate), formatDate(endDate), isCurrent ? "Current" : "—"])} />
        <h4>Scheduled exams in the next 30 days</h4>
        <ReportTable headers={["Exam", "Branch", "Date", "Time", "Room"]}
          rows={calendar.exams.map(({ id, name, branch, date, time, room }) => [id, name, branch.code, formatDate(date), time || "—", room || "—"])} />
        <h4>Active college notices</h4>
        {!calendar.notices.length && <p>No active notices.</p>}
        {calendar.notices.map(({ id, title, description, publishDate }) => <article className="campus-row" key={id}>
          <strong>{title}</strong> · {formatDate(publishDate)}<p>{description}</p>
        </article>)}
      </section>}
      {permissions?.includes("result_review") && <LeadershipResultReview key={workspace} workspace={workspace} />}
      {permissions?.includes("leave_review") && <LeadershipRequests key={`${workspace}/leave`} workspace={workspace} kind="leave" />}
      {permissions?.includes("grievances") && <LeadershipRequests key={`${workspace}/grievance`} workspace={workspace} kind="grievance" />}
      {permissions?.includes("employment_terms") && <EmploymentReview workspace={workspace} />}
      {permissions?.includes("settlements") && <SettlementReview workspace={workspace} />}
      {permissions?.includes("payroll_review") && <PayrollReview key={workspace} workspace={workspace} />}
      {permissions && <GovernancePanel workspace={workspace} permissions={permissions} />}
    </div>
  </DashboardLayout>;
}
