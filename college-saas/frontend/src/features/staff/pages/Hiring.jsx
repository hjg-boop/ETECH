import { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { useAuth } from "../../../context/AuthContext";
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/campus-facilities.css";

const base = "/hiring";
const primary = "btn btn-primary";
const secondary = "btn btn-secondary";
const steps = {
  identityVerified: "Identity verified",
  appointmentSigned: "Appointment signed",
  orientationCompleted: "Orientation completed",
};
const headings = { interview: "Schedule interview", offer: "Prepare offer", reject: "Reject application",
  accept: "Record acceptance", decline: "Record decline" };
const actions = { applied: ["interview", "reject"], interviewing: ["offer", "interview", "reject"],
  offered: ["accept", "decline"] };
const clock = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

function useRemote(path, revision = 0) {
  const [state, setState] = useState({ data: null, error: "" });
  const [offset, setOffset] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { params: { offset }, signal: controller.signal }).then(({ data }) => setState({ data: data.data, error: "" }))
      .catch((err) => { if (!controller.signal.aborted) setState({ data: null, error: apiErrorMessage(err) }); });
    return () => controller.abort();
  }, [path, offset, revision]);
  return { ...state, offset, setOffset };
}

function useChanges(complete) {
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function change(method, path, body, form) {
    setStatus("");
    setError("");
    setBusy(true);
    try {
      const { data } = await api[method](path, body);
      setStatus(data.message);
      form?.reset();
      complete();
    } catch (err) { setError(apiErrorMessage(err)); }
    finally { setBusy(false); }
  }
  return { change, status, error, busy };
}

function Messages({ load, mutation }) {
  return <>
    {mutation?.status && <p role="status">{mutation.status}</p>}
    {(load?.error || mutation?.error) && <p role="alert">{load?.error || mutation?.error}</p>}
    {load && !load.error && load.data === null && <p role="status">Loading…</p>}
  </>;
}

function Pagination({ load }) {
  return (load.offset > 0 || load.data?.hasMore) ? <div className="campus-actions">
    <button className={secondary} disabled={!load.offset} onClick={() => load.setOffset(load.offset - 25)}>Previous</button>
    <button className={secondary} disabled={!load.data?.hasMore} onClick={() => load.setOffset(load.offset + 25)}>Next</button>
  </div> : null;
}

function fieldData(event) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}

function Input({ title, name, type = "text", ...options }) {
  return <label>{title}<input type={type} required name={name} {...options} /></label>;
}

function Pdf({ id, type }) {
  const [error, setError] = useState("");
  async function download() {
    try {
      const { data } = await api.get(`${base}/candidates/${id}/${type}.pdf`, { responseType: "blob" });
      const url = URL.createObjectURL(data);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = `${type}-${id}.pdf`;
      anchor.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(apiErrorMessage(err)); }
  }
  return <><button className={secondary} onClick={download}>Download {type} letter</button>{error && <p role="alert">{error}</p>}</>;
}

export default function Hiring({ personal = false, embedded = false } = {}) {
  const title = personal ? "My Onboarding" : "Recruitment and Onboarding";
  const Layout = embedded ? EmbeddedProfileSection : DashboardLayout;
  return <Layout title={title}><div className="campus-facility">
    <h2>{title}</h2>{personal ? <Personal /> : <HiringOffice />}
  </div></Layout>;
}

function HiringOffice() {
  const rows = useRemote(`${base}/requisitions`);
  const [selected, select] = useState("");
  const item = rows.data?.items.find(({ id }) => id === selected);
  return <>
    <section><h3>Approved recruitment requests</h3>
      <Messages load={rows} />
      {rows.data?.items.length === 0 && <p>No approved recruitment requests.</p>}
      {!!rows.data?.items.length && <label>Approved role<select value={item?.id || ""} onChange={(event) => select(event.target.value)}>
        <option value="">Choose a role</option>
        {rows.data.items.map((row) => <option key={row.id} value={row.id}>{row.title} · {row.department?.name}</option>)}
      </select></label>}
      <Pagination load={rows} />
    </section>
    {item && <CandidateRegister key={item.id} item={item} />}
  </>;
}

function CandidateRegister({ item }) {
  const { user } = useAuth();
  const [revision, refresh] = useState(0);
  const path = `${base}/requisitions/${item.id}/candidates`;
  const rows = useRemote(path, revision);
  const changes = useChanges(() => refresh((value) => value + 1));
  const [link, setLink] = useState("");
  const [linkStatus, setLinkStatus] = useState("");
  const [updatingLink, setUpdatingLink] = useState(false);
  async function applicationLink(enabled) {
    setUpdatingLink(true);
    setLinkStatus("");
    try {
      const { data } = await api.put(`${base}/requisitions/${item.id}/application-link`, { enabled });
      const { tenant, token } = data.data;
      setLink(token ? `${window.location.origin}/careers/apply/${tenant}/${item.id}#${token}` : "");
      setLinkStatus(data.message);
    } catch (err) { setLinkStatus(apiErrorMessage(err)); }
    finally { setUpdatingLink(false); }
  }
  return <section><h3>{item.title} · {item.payload.openings} openings</h3>
    <div className="campus-actions">
      <button className={secondary} disabled={updatingLink} onClick={() => applicationLink(true)}>Issue new application link</button>
      <button className={secondary} disabled={updatingLink} onClick={() => applicationLink(false)}>Revoke application link</button>
    </div>
    {linkStatus && <p role="status">{linkStatus}</p>}
    {link && <label>Shareable application link<input readOnly value={link} onFocus={(event) => event.target.select()} /></label>}
    <form onSubmit={(event) => changes.change("post", path, fieldData(event), event.currentTarget)}>
      <Input title="Candidate name" name="name" maxLength={120} />
      <Input title="Candidate email" name="email" type="email" maxLength={254} />
      <Input title="Phone (optional)" name="phone" type="tel" maxLength={32} required={false} />
      <label>Application notes<textarea name="notes" maxLength={2000} required /></label>
      <button className={primary} disabled={changes.busy}>Record application</button>
    </form>
    <Messages load={rows} mutation={changes} />
    {rows.data?.items.length === 0 && <p>No candidates recorded.</p>}
    {rows.data?.items.map((candidate) => <Candidate key={`${candidate.id}/${candidate.state}`}
      row={candidate} admin={user.role === "admin"} changes={changes} />)}
    <Pagination load={rows} />
  </section>;
}

function Candidate({ row, admin, changes }) {
  const [action, setAction] = useState(actions[row.state]?.[0]);
  const path = `${base}/candidates/${row.id}`;
  return <article className="campus-row">
    <strong>{row.name} · {row.state}</strong><p>{row.email}{row.phone && ` · ${row.phone}`}</p>
    <p>{row.applicationNotes}</p>
    {row.interviewAt && <p>Interview {clock.format(new Date(row.interviewAt))} · {row.interviewLocation}</p>}
    {row.offerSalary && <p>Monthly gross {money.format(row.offerSalary)} · Joining {row.joiningDay.slice(0, 10)}</p>}
    {row.offerResponseNote && <p>{row.offerResponseNote}</p>}
    {["offered", "accepted", "hired"].includes(row.state) && <Pdf id={row.id} type="offer" />}
    {row.state === "hired" && admin && <Pdf id={row.id} type="appointment" />}
    {actions[row.state] && <form onSubmit={(event) => {
      const data = fieldData(event);
      changes.change("patch", path, { ...data, action, ...(action === "interview" && { date: data.date + ":00+05:30" }) }, event.currentTarget);
    }}>
      <label>Next action<select value={action} onChange={(event) => setAction(event.target.value)}>
        {actions[row.state].map((key) => <option key={key} value={key}>{headings[key]}</option>)}
      </select></label>
      {action === "interview" && <><Input title="Interview (IST)" name="date" type="datetime-local" />
        <Input title="Interview location" name="location" maxLength={300} /></>}
      {action === "offer" && <><Input title="Monthly gross salary (INR)" name="salary" type="number" min="0.01" step="0.01" />
        <Input title="Joining day" name="date" type="date" /><label>Offer terms<textarea name="terms" maxLength={2000} required /></label></>}
      <label>{action === "offer" ? "Interview outcome" : "Note or response reference"}
        <textarea name="note" maxLength={1000} required={action !== "interview"} /></label>
      <button className={primary} disabled={changes.busy}>Save recruiting decision</button>
    </form>}
    {admin && row.state === "accepted" && <AccountLink row={row} changes={changes} />}
    {row.state === "hired" && <section><h4>Onboarding</h4>
      {Object.entries(steps).map(([key, title]) => row.onboarding?.[key] ? <p key={key}>{title} · Complete</p> :
        <form key={key} onSubmit={(event) => changes.change("patch", `${path}/onboarding`, { ...fieldData(event), key })}>
          <Input title={`${title} verification note`} name="note" maxLength={500} />
          <button className={secondary} disabled={changes.busy}>Verify</button>
        </form>)}
    </section>}
  </article>;
}

function AccountLink({ row, changes }) {
  const [open, setOpen] = useState(false);
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}><summary>Start employee onboarding</summary>
    {open && <LinkExistingAccount id={row.id} changes={changes} />}
  </details>;
}

function LinkExistingAccount({ id, changes }) {
  const path = `${base}/candidates/${id}`;
  const [revision, refresh] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const account = useRemote(`${path}/employee`, revision);
  useEffect(() => { if (account.data) setLoaded(true); }, [account.data]);
  return <>
    {account.error && <p role="alert">{account.error}</p>}
    {!account.data && !account.error && <p>Create an active employee account with the candidate’s exact email using Staff Access or Faculty Management.</p>}
    {account.data && <p>{account.data.name} · {account.data.email} · {account.data.role}</p>}
    <button className={secondary} onClick={() => refresh((value) => value + 1)}>Refresh matching account</button>
    <button className={primary} disabled={!loaded || !account.data || changes.busy} onClick={() =>
      changes.change("post", `${path}/hire`, { employeeId: account.data.id })}>Link employee account</button>
  </>;
}

function Personal() {
  const result = useRemote(`${base}/mine`);
  return <section>
    {result.error && <p role="alert">{result.error}</p>}
    {!result.error && !result.data && <p>No active onboarding record.</p>}
    {result.data && <>
      <strong>{result.data.requisition.title}</strong><p>Joining day {result.data.joiningDay.slice(0, 10)}</p>
      <ul>{Object.entries(steps).map(([key, title]) => <li key={key}>{title} · {result.data.verified.includes(key) ? "Complete" : "Pending"}</li>)}</ul>
      <Pdf id={result.data.id} type="appointment" />
    </>}
  </section>;
}

function EmbeddedProfileSection({children}) { return children; }
