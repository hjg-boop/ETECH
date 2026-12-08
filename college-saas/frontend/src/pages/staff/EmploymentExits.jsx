import { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import { useAuth } from "../../context/AuthContext";
import api, { apiErrorMessage } from "../../services/api";
import "../../styles/campus-facilities.css";

const base = "/employment-exits";
const button = "btn btn-secondary";
const primary = "btn btn-primary";
const money = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const components = {
  outstandingSalary: "Outstanding salary", leaveEncashment: "Approved leave encashment",
  reimbursement: "Approved reimbursement", gratuity: "Gratuity", otherPayable: "Other approved payables",
  noticeDeduction: "Notice deduction", otherDeduction: "Other approved deductions",
};
const caption = (value) => value.replaceAll("_", " ");

export function useExitList(path, externalRevision) {
  const [data, setData] = useState(null);
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { params: { offset }, signal: controller.signal })
      .then(({ data }) => setData(data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [path, offset, revision, externalRevision]);
  async function change(method, url, input) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api[method](url, input);
      setNotice(result.data.message);
      setRevision((value) => value + 1);
      return true;
    } catch (err) {
      setError(apiErrorMessage(err));
      return false;
    } finally { setBusy(false); }
  }
  return { data, offset, setOffset, error, notice, busy, change, revision, refresh: () => setRevision((value) => value + 1) };
}

export function Rows({ records, children }) {
  if (!records.data && !records.error) return <p role="status">Loading…</p>;
  return <>
    {records.notice && <p role="status">{records.notice}</p>}
    {records.error && <p role="alert">{records.error}</p>}
    {records.data?.items.length === 0 && <p>No records to display.</p>}
    {records.data?.items.map(children)}
    {(records.offset > 0 || records.data?.hasMore) && <div className="campus-actions">
      <button className={button} disabled={!records.offset || records.busy} onClick={() => records.setOffset(records.offset - 25)}>Previous</button>
      <button className={button} disabled={!records.data?.hasMore || records.busy} onClick={() => records.setOffset(records.offset + 25)}>Next</button>
    </div>}
  </>;
}

function read(event) {
  event.preventDefault();
  return Object.fromEntries(new FormData(event.currentTarget));
}

function Input({ title, name, type = "text", ...attrs }) {
  return <label>{title}<input type={type} required name={name} {...attrs} /></label>;
}

function ExitSummary({ row }) {
  return <>
    <strong>{row.employeeName} · {caption(row.kind)}</strong>
    <p>{caption(row.state)} · Last working day {row.lastWorkingDay.slice(0, 10)}</p>
    <p>{row.reason}</p>
    {row.clearanceNote && <p>Clearance: {row.clearanceNote}</p>}
    {row.net != null && <details><summary>Settlement · {money.format(row.net)}</summary>
      <dl>{Object.entries(components).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{money.format(row.components[key] ?? 0)}</dd></div>)}</dl>
      <p>{row.components.preparationNote}</p>
      {row.components.gratuityBasis && <p>Gratuity basis · {money.format(row.components.gratuityBasis.wages)} monthly wages ·
        {row.components.gratuityBasis.years} credited years · {money.format(row.components.gratuityBasis.cap)} ceiling ·
        {row.components.gratuityBasis.reference}</p>}
      {row.paymentReference && <p>Transfer or collection reference: {row.paymentReference}</p>}
    </details>}
    {row.decisionNote && <p>{row.decisionNote}</p>}
  </>;
}

function Statement({ row }) {
  const [error, setError] = useState("");
  async function download() {
    try {
      const response = await api.get(`${base}/${row.id}/statement.pdf`, { responseType: "blob" });
      const url = URL.createObjectURL(response.data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `settlement-${row.id}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) { setError(apiErrorMessage(err)); }
  }
  return <>
    <button className={button} onClick={download}>Download settlement statement</button>
    {error && <p role="alert">{error}</p>}
  </>;
}

function EmployeeFinder({ search, setSearch }) {
  const employees = useExitList(`${base}/employees?search=${encodeURIComponent(search)}`);
  return <>
    <label>Find employee by name<input type="search" value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} /></label>
    <label>Employee<select name="userId" required><option value="">Choose an employee</option>
      {employees.data?.items.map((row) => <option key={row.id} value={row.id}>{row.name} · {row.email}</option>)}
    </select></label>
    {employees.error && <p role="alert">{employees.error}</p>}
  </>;
}

function ExitForm({ personal, records }) {
  const [search, setSearch] = useState("");
  return <section><h3>{personal ? "Submit a resignation" : "Open a retirement or contract exit"}</h3>
    <form onSubmit={(event) => records.change("post", personal ? `${base}/mine` : base, read(event))}>
      {!personal && <>
        <EmployeeFinder search={search} setSearch={setSearch} />
        <label>Reason type<select name="kind"><option value="retirement">Retirement</option><option value="contract_end">Contract end</option></select></label>
      </>}
      <Input name="lastWorkingDay" title="Last working day" type="date" />
      <Input name="reason" title="Reason" maxLength={1000} />
      <button className={primary} disabled={records.busy}>Submit exit</button>
    </form>
  </section>;
}

function ExitControls({ row, records, admin }) {
  const path = `${base}/${row.id}`;
  return <>
    {["submitted", "accepted"].includes(row.state) && <form onSubmit={(event) =>
      records.change("patch", `${path}/clearance`, read(event))}>
      <label>Action<select name="action">{(row.state === "submitted" ? ["accept", "decline"] : ["clear"]).map((value) =>
        <option key={value} value={value}>{value === "clear" ? "Confirm clearance" : value}</option>)}</select></label>
      <Input name="note" title="Decision or clearance note" maxLength={1000} />
      <button className={primary} disabled={records.busy}>Save decision</button>
    </form>}
    {["cleared", "draft", "returned"].includes(row.state) && <details><summary>Prepare settlement</summary>
      <form onSubmit={(event) => {
        const { note, gratuityWages, gratuityYears, gratuityCap, gratuityReference, ...components } = read(event);
        const gratuity = [gratuityWages, gratuityYears, gratuityCap, gratuityReference].some(Boolean)
          ? { wages: gratuityWages, years: gratuityYears, cap: gratuityCap, reference: gratuityReference } : undefined;
        records.change("put", `${path}/settlement`, { note, components, gratuity });
      }}>
        {Object.entries(components).filter(([key]) => key !== "gratuity").map(([key, label]) => <Input key={key} name={key} title={`${label} (INR)`} type="number" min={0}
          defaultValue={row.components?.[key] || "0"} step="0.01" />)}
        <fieldset><legend>Gratuity for an eligible monthly-rated employee</legend>
          <p>Leave these fields blank if this calculation does not apply. Use the values approved for this employee.</p>
          <Input name="gratuityWages" title="Eligible monthly wages (INR)" type="number" min={0.01} step="0.01" required={false}
            defaultValue={row.components?.gratuityBasis?.wages} />
          <Input name="gratuityYears" title="Credited years of service" type="number" min={0.01} max={80} step="0.01" required={false}
            defaultValue={row.components?.gratuityBasis?.years} />
          <Input name="gratuityCap" title="Applicable ceiling (INR)" type="number" min={0.01} step="0.01" required={false}
            defaultValue={row.components?.gratuityBasis?.cap} />
          <Input name="gratuityReference" title="Approved eligibility reference" maxLength={200} required={false}
            defaultValue={row.components?.gratuityBasis?.reference} />
        </fieldset>
        <Input name="note" title="Preparation note" maxLength={1000} defaultValue={row.components?.preparationNote} />
        <button className={primary} disabled={records.busy}>Prepare draft for review</button>
      </form>
    </details>}
    {row.state === "approved" && admin && <form onSubmit={(event) => {
      const values = read(event);
      records.change("post", `${path}/close`, { ...values, confirmed: values.confirmed === "on" });
    }}>
      <Input name="amount" title="Confirmed absolute amount (INR)" type="number" min={0} step="0.01" />
      <Input name="paymentReference" title="Transfer or collection reference" required={Number(row.net) !== 0} maxLength={120} />
      <label><span><input name="confirmed" type="checkbox" required /> I verified the completed transfer, collection, or zero balance</span></label>
      <button className={primary} disabled={records.busy}>Close settlement</button>
    </form>}
    {row.state === "closed" && admin && <>
      <Statement row={row} />
      {row.accessRevokedAt ? <p>Employee access deactivated</p> : <button className={button} disabled={records.busy}
        onClick={() => {
          if (window.confirm(`Deactivate access for ${row.employeeName} after providing the settlement statement?`)) {
            records.change("post", `${path}/deactivate`, { confirmed: true });
          }
        }}>Deactivate employee access</button>}
    </>}
  </>;
}

export function SettlementReview({ workspace, revision, onDecision }) {
  const path = `${base}/review/${workspace}`;
  const records = useExitList(path, revision);
  return <section><h3>Settlement approval</h3>
    <Rows records={records}>{(row) => <article className="campus-row" key={row.id}>
      <ExitSummary row={row} />
      <form key={row.version} onSubmit={async (event) => {
        if (await records.change("patch", `${path}/${row.id}`, { ...read(event), version: row.version })) onDecision?.();
      }}>
        <label>Decision<select name="decision"><option value="approved">Approve</option><option value="returned">Return for revision</option></select></label>
        <Input name="note" title="Review note" maxLength={1000} />
        <button className={primary} disabled={records.busy}>Record decision</button>
      </form>
    </article>}</Rows>
  </section>;
}

export default function EmploymentExits({ personal = false }) {
  const { user } = useAuth();
  const admin = user.role === "admin";
  const records = useExitList(personal ? `${base}/mine` : base);
  return <DashboardLayout title={personal ? "My Employment Exits" : "Employee Exit and Settlement"}>
    <div className="campus-facility"><h2>{personal ? "My employment exits" : "Employee exit and settlement"}</h2>
      <ExitForm personal={personal} records={records} />
      {admin && !personal && <SettlementReview workspace="admin" revision={records.revision} onDecision={records.refresh} />}
      <section><h3>{personal ? "My exit history" : "Exit register"}</h3>
        <Rows records={records}>{(row) => <article className="campus-row" key={row.id}>
          <ExitSummary row={row} />
          {personal && row.state === "submitted" && row.kind === "resignation" && <button className={button} disabled={records.busy}
            onClick={() => records.change("post", `${base}/mine/${row.id}/withdraw`)}>Withdraw resignation</button>}
          {personal && row.state === "closed" && <Statement row={row} />}
          {!personal && <ExitControls row={row} records={records} admin={admin} />}
        </article>}</Rows>
      </section>
    </div>
  </DashboardLayout>;
}
