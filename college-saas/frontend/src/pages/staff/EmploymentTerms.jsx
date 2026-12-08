import WorkflowAlerts from "./WorkflowAlerts";
import { useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import { useAuth } from "../../context/AuthContext";
import { Rows, useExitList } from "./EmploymentExits";
import "../../styles/campus-facilities.css";

const base = "/employment-terms";
const labels = { initial: "Initial appointment", renewal: "Contract renewal", probation: "Probation review" };
const outcomes = { confirmed: "Confirmed", extended: "Extended", not_confirmed: "Not confirmed" };
const date = (value) => value?.slice(0, 10) || "—";
const formData = (event) => Object.fromEntries(new FormData(event.currentTarget));

function Summary({ row }) {
  return <>
    <strong>{row.user?.name && `${row.user.name} · `}{labels[row.kind]} · {row.status}</strong>
    {row.startsOn && <p>{date(row.startsOn)} to {row.endsOn ? date(row.endsOn) : "Open-ended"}</p>}
    {row.outcome && <p>{outcomes[row.outcome]}</p>}
    {row.probationUntil && <p>Probation due {date(row.probationUntil)}</p>}
    <p>Reference {row.reference}</p>
    {row.notes && <p>{row.notes}</p>}
    {row.reviewNote && <p>Review note {row.reviewNote}</p>}
  </>;
}

export function EmploymentReview({ workspace, revision, onDecision }) {
  const path = `${base}/review/${workspace}`;
  const queue = useExitList(path, revision);
  return <section>
    <h3>Probation and contract approvals</h3>
    <Rows records={queue}>{(row) => <article className="campus-row" key={row.id}>
      <Summary row={row} />
      <form onSubmit={async (event) => {
        event.preventDefault();
        if (await queue.change("patch", `${path}/${row.id}`, formData(event))) onDecision?.();
      }}>
        <label>Decision<select name="decision"><option value="approved">Approve</option><option value="returned">Return</option></select></label>
        <label>Review note<textarea name="note" required maxLength={1000} /></label>
        <button className="btn btn-primary" disabled={queue.busy}>Save decision</button>
      </form>
    </article>}</Rows>
  </section>;
}

function Office({ admin }) {
  const history = useExitList(base);
  const due = useExitList(`${base}/due`, history.revision);
  const [search, setSearch] = useState("");
  const people = useExitList(`${base}/employees?search=${encodeURIComponent(search)}`, history.revision);
  const [selected, setSelected] = useState("");
  const [kind, setKind] = useState("initial");
  const [outcome, setOutcome] = useState("confirmed");
  const person = people.data?.items.find(({ id }) => id === selected);
  const current = person?.employmentActions[0];
  const action = current && kind === "initial" ? "probation" : kind;
  return <>
    <section>
      <h3>Prepare an employment proposal</h3>
      <label>Find employees<input value={search} maxLength={120} onChange={(event) => {
        setSearch(event.target.value);
        setSelected("");
        people.setOffset(0);
      }} /></label>
      <Rows records={people}>{(row) => <button key={row.id} type="button" className="btn btn-secondary"
        aria-pressed={selected === row.id} onClick={() => { setSelected(row.id); setKind("initial"); }}>{row.name} · {row.email}</button>}</Rows>
      {person && <form key={selected} onSubmit={async (event) => {
        event.preventDefault();
        const form = event.currentTarget;
        const saved = await history.change("post", base, { ...formData(event), userId: selected, previousId: current?.id, kind: action });
        if (saved) form.reset();
      }}>
        <p>{person.name}{current && ` · Latest appointment ${date(current.startsOn)} to ${current.endsOn ? date(current.endsOn) : "open-ended"}`}</p>
        {current ? <label>Action<select value={action} onChange={(event) => setKind(event.target.value)}>
          <option value="probation">Probation review</option>{current.endsOn && <option value="renewal">Contract renewal</option>}
        </select></label> : <p>Initial appointment</p>}
        {action === "probation" ? <>
          <label>Outcome<select name="outcome" value={outcome} onChange={(event) => setOutcome(event.target.value)}>
            {Object.entries(outcomes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          {outcome === "extended" && <label>New probation due date<input name="probationUntil" type="date" required /></label>}
        </> : <>
          <label>Start date<input name="startsOn" type="date" required /></label>
          <label>{action === "initial" ? "End date (optional)" : "New contract end"}<input name="endsOn" type="date" required={action === "renewal"} /></label>
          {action === "initial" && <label>Probation due date (optional)<input name="probationUntil" type="date" /></label>}
        </>}
        <label>Signed document or review reference<input name="reference" maxLength={200} required /></label>
        <label>Notes for the reviewer<textarea name="notes" maxLength={2000} required /></label>
        <button className="btn btn-primary" disabled={history.busy}>Submit for approval</button>
      </form>}
      {history.notice && <p role="status">{history.notice}</p>}
      {history.error && <p role="alert">{history.error}</p>}
    </section>
    <section>
      <h3>Overdue and due in the next 30 days</h3>
      <Rows records={due}>{(row) => <p key={`${row.id}-${row.kind}`}>{row.name} · {row.kind === "contract" ? "Contract ends" : "Probation review"} · {date(row.due)}</p>}</Rows>
    </section>
    {admin && <EmploymentReview workspace="admin" revision={history.revision} onDecision={history.refresh} />}
    <section>
      <h3>Employment history</h3>
      <Rows records={{ ...history, notice: "", error: "" }}>{(row) => <article className="campus-row" key={row.id}><Summary row={row} /></article>}</Rows>
    </section>
  </>;
}

function Personal() {
  const history = useExitList(`${base}/mine`);
  const alerts = useExitList("/notifications?type=employment");
  return <>
    <section>
      <h3>Employment notifications{alerts.data?.unreadCount ? ` (${alerts.data.unreadCount} unread)` : ""}</h3>
      {alerts.error && <p role="alert">{alerts.error}</p>}
      {alerts.data?.notifications.filter(({ read }) => !read).map((alert) => <article className="campus-row" key={alert.id}>
        <strong>{alert.title}</strong><p>{alert.message}</p>
        <button className="btn btn-secondary" type="button" disabled={alerts.busy}
          onClick={() => alerts.change("put", `/notifications/${alert.id}/read`)}>Mark as read</button>
      </article>)}
      {alerts.data?.unreadCount === 0 && <p>No unread employment notifications.</p>}
    </section>
    <section>
      <h3>Approved employment history</h3>
      <Rows records={history}>{(row) => <article key={row.id} className="campus-row"><Summary row={row} /></article>}</Rows>
    </section>
  </>;
}

export default function EmploymentTerms({ personal = false }) {
  const { user } = useAuth();
  const title = personal ? "My Employment Terms" : "Probation and Contract Renewals";
  return <DashboardLayout title={title}><div className="campus-facility">
    <h2>{title}</h2>{!personal && user?.role === "admin" && <WorkflowAlerts type="employment_reminder" title="Employment reminders" />}
    {personal ? <Personal /> : <Office admin={user?.role === "admin"} />}
  </div></DashboardLayout>;
}
