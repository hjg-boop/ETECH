import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import WorkflowAlerts from "./WorkflowAlerts";
import { useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { useAuth } from "../../../context/AuthContext";
import { Rows, useExitList } from "./EmploymentShared";
import "../../../styles/campus-facilities.css";

const base = "/employment-terms";
const labels = { initial: "Initial appointment", renewal: "Contract renewal", probation: "Probation review" };
const outcomes = { confirmed: "Confirmed", extended: "Extended", not_confirmed: "Not confirmed" };
const date = (value) => value?.slice(0, 10) || "—";
const formData = (event) => Object.fromEntries(new FormData(event.currentTarget));

function Summary({ row }) {
  useUiLocale();
  return <>
    <strong>{row.user?.name && `${row.user.name} · `}{labels[row.kind]} · {uiTranslate(row.status)}</strong>
    {row.startsOn && <p>{date(row.startsOn)}{" "}<UiText>to</UiText>{" "}{row.endsOn ? date(row.endsOn) : uiTranslate("Open-ended")}</p>}
    {row.outcome && <p>{outcomes[row.outcome]}</p>}
    {row.probationUntil && <p><UiText>Probation due</UiText>{" "}{date(row.probationUntil)}</p>}
    <p><UiText>Reference</UiText>{" "}{row.reference}</p>
    {row.notes && <p>{row.notes}</p>}
    {row.reviewNote && <p><UiText>Review note</UiText>{" "}{row.reviewNote}</p>}
  </>;
}

export function EmploymentReview({ workspace, revision, onDecision }) {
  useUiLocale();
  const path = `${base}/review/${workspace}`;
  const queue = useExitList(path, revision);
  return <section>
    <h3><UiText>Probation and contract approvals</UiText></h3>
    <Rows records={queue}>{(row) => <article className="campus-row" key={row.id}>
      <Summary row={row} />
      <form onSubmit={async (event) => {
        event.preventDefault();
        if (await queue.change("patch", `${path}/${row.id}`, formData(event))) onDecision?.();
      }}>
        <label><UiText>Decision</UiText><select name="decision"><option value="approved">{uiTranslate("Approve")}</option><option value="returned">{uiTranslate("Return")}</option></select></label>
        <label><UiText>Review note</UiText><textarea name="note" required maxLength={1000} /></label>
        <button className="btn btn-primary" disabled={queue.busy}><UiText>Save decision</UiText></button>
      </form>
    </article>}</Rows>
  </section>;
}

function Office({ admin }) {
  useUiLocale();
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
      <h3><UiText>Prepare an employment proposal</UiText></h3>
      <label><UiText>Find employees</UiText><input value={search} maxLength={120} onChange={(event) => {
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
        <p>{person.name}{current && " "+uiMessage("· Latest appointment {0} to {1}",[date(current.startsOn),current.endsOn ? date(current.endsOn) : "open-ended"])}</p>
        {current ? <label><UiText>Action</UiText><select value={action} onChange={(event) => setKind(event.target.value)}>
          <option value="probation">{uiTranslate("Probation review")}</option>{current.endsOn && <option value="renewal">{uiTranslate("Contract renewal")}</option>}
        </select></label> : <p><UiText>Initial appointment</UiText></p>}
        {action === "probation" ? <>
          <label><UiText>Outcome</UiText><select name="outcome" value={outcome} onChange={(event) => setOutcome(event.target.value)}>
            {Object.entries(outcomes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select></label>
          {outcome === "extended" && <label><UiText>New probation due date</UiText><input name="probationUntil" type="date" required /></label>}
        </> : <>
          <label><UiText>Start date</UiText><input name="startsOn" type="date" required /></label>
          <label>{action === "initial" ? uiTranslate("End date (optional)") : uiTranslate("New contract end")}<input name="endsOn" type="date" required={action === "renewal"} /></label>
          {action === "initial" && <label><UiText>Probation due date (optional)</UiText><input name="probationUntil" type="date" /></label>}
        </>}
        <label><UiText>Signed document or review reference</UiText><input name="reference" maxLength={200} required /></label>
        <label><UiText>Notes for the reviewer</UiText><textarea name="notes" maxLength={2000} required /></label>
        <button className="btn btn-primary" disabled={history.busy}><UiText>Submit for approval</UiText></button>
      </form>}
      {history.notice && <p role="status">{history.notice}</p>}
      {history.error && <p role="alert">{history.error}</p>}
    </section>
    <section>
      <h3><UiText>Overdue and due in the next 30 days</UiText></h3>
      <Rows records={due}>{(row) => <p key={`${row.id}-${row.kind}`}>{row.name} · {row.kind === "contract" ? uiTranslate("Contract ends") : uiTranslate("Probation review")} · {date(row.due)}</p>}</Rows>
    </section>
    {admin && <EmploymentReview workspace="admin" revision={history.revision} onDecision={history.refresh} />}
    <section>
      <h3><UiText>Employment history</UiText></h3>
      <Rows records={{ ...history, notice: "", error: "" }}>{(row) => <article className="campus-row" key={row.id}><Summary row={row} /></article>}</Rows>
    </section>
  </>;
}

function Personal() {
  useUiLocale();
  const history = useExitList(`${base}/mine`);
  const alerts = useExitList("/notifications?type=employment");
  return <>
    <section>
      <h3><UiText>Employment notifications</UiText>{alerts.data?.unreadCount ? " "+uiMessage("({0} unread)",[alerts.data.unreadCount]) : ""}</h3>
      {alerts.error && <p role="alert">{alerts.error}</p>}
      {alerts.data?.notifications.filter(({ read }) => !read).map((alert) => <article className="campus-row" key={alert.id}>
        <strong>{alert.title}</strong><p>{alert.message}</p>
        <button className="btn btn-secondary" type="button" disabled={alerts.busy}
          onClick={() => alerts.change("put", `/notifications/${alert.id}/read`)}><UiText>Mark as read</UiText></button>
      </article>)}
      {alerts.data?.unreadCount === 0 && <p><UiText>No unread employment notifications.</UiText></p>}
    </section>
    <section>
      <h3><UiText>Approved employment history</UiText></h3>
      <Rows records={history}>{(row) => <article key={row.id} className="campus-row"><Summary row={row} /></article>}</Rows>
    </section>
  </>;
}

export default function EmploymentTerms({ personal = false, embedded = false } = {}) {
  useUiLocale();
  const { user } = useAuth();
  const title = personal ? "My Employment Terms" : "Probation and Contract Renewals";
  const Layout = embedded ? EmbeddedProfileSection : DashboardLayout;
  return <Layout title={title}><div className="campus-facility">
    <h2>{title}</h2>{!personal && user?.role === "admin" && <WorkflowAlerts type="employment_reminder" title={uiTranslate("Employment reminders")} />}
    {personal ? <Personal /> : <Office admin={user?.role === "admin"} />}
  </div></Layout>;
}

function EmbeddedProfileSection({children}) { return children; }
