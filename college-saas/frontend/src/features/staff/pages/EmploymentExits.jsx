import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { useAuth } from "../../../context/AuthContext";
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/campus-facilities.css";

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

import { Rows, useExitList } from "./EmploymentShared";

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
    <p>{caption(row.state)}{" "}<UiText>· Last working day</UiText>{" "}{row.lastWorkingDay.slice(0, 10)}</p>
    <p>{row.reason}</p>
    {row.clearanceNote && <p><UiText>Clearance:</UiText>{" "}{row.clearanceNote}</p>}
    {row.net != null && <details><summary><UiText>Settlement ·</UiText>{" "}{money.format(row.net)}</summary>
      <dl>{Object.entries(components).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{money.format(row.components[key] ?? 0)}</dd></div>)}</dl>
      <p>{row.components.preparationNote}</p>
      {row.components.gratuityBasis && <p><UiText>Gratuity basis ·</UiText>{" "}{money.format(row.components.gratuityBasis.wages)}{" "}<UiText>monthly wages ·</UiText>{" "}{row.components.gratuityBasis.years}{" "}<UiText>credited years ·</UiText>{" "}{money.format(row.components.gratuityBasis.cap)}{" "}<UiText>ceiling ·</UiText>{" "}{row.components.gratuityBasis.reference}</p>}
      {row.paymentReference && <p><UiText>Transfer or collection reference:</UiText>{" "}{row.paymentReference}</p>}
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
    <button className={button} onClick={download}><UiText>Download settlement statement</UiText></button>
    {error && <p role="alert">{error}</p>}
  </>;
}

function EmployeeFinder({ search, setSearch }) {
  useUiLocale();
  const employees = useExitList(`${base}/employees?search=${encodeURIComponent(search)}`);
  return <>
    <label><UiText>Find employee by name</UiText><input type="search" value={search} maxLength={100} onChange={(event) => setSearch(event.target.value)} /></label>
    <label><UiText>Employee</UiText><select name="userId" required><option value="">{uiTranslate("Choose an employee")}</option>
      {employees.data?.items.map((row) => <option key={row.id} value={row.id}>{row.name} · {row.email}</option>)}
    </select></label>
    {employees.error && <p role="alert">{employees.error}</p>}
  </>;
}

function ExitForm({ personal, records }) {
  useUiLocale();
  const [search, setSearch] = useState("");
  return <section><h3>{personal ? uiTranslate("Submit a resignation") : uiTranslate("Open a retirement or contract exit")}</h3>
    <form onSubmit={(event) => records.change("post", personal ? `${base}/mine` : base, read(event))}>
      {!personal && <>
        <EmployeeFinder search={search} setSearch={setSearch} />
        <label><UiText>Reason type</UiText><select name="kind"><option value="retirement">{uiTranslate("Retirement")}</option><option value="contract_end">{uiTranslate("Contract end")}</option></select></label>
      </>}
      <Input name="lastWorkingDay" title={uiTranslate("Last working day")} type="date" />
      <Input name="reason" title={uiTranslate("Reason")} maxLength={1000} />
      <button className={primary} disabled={records.busy}><UiText>Submit exit</UiText></button>
    </form>
  </section>;
}

function ExitControls({ row, records, admin }) {
  useUiLocale();
  const path = `${base}/${row.id}`;
  return <>
    {["submitted", "accepted"].includes(row.state) && <form onSubmit={(event) =>
      records.change("patch", `${path}/clearance`, read(event))}>
      <label><UiText>Action</UiText><select name="action">{(row.state === "submitted" ? ["accept", "decline"] : ["clear"]).map((value) =>
        <option key={value} value={value}>{value === "clear" ? uiTranslate("Confirm clearance") : value}</option>)}</select></label>
      <Input name="note" title={uiTranslate("Decision or clearance note")} maxLength={1000} />
      <button className={primary} disabled={records.busy}><UiText>Save decision</UiText></button>
    </form>}
    {["cleared", "draft", "returned"].includes(row.state) && <details><summary><UiText>Prepare settlement</UiText></summary>
      <form onSubmit={(event) => {
        const { note, gratuityWages, gratuityYears, gratuityCap, gratuityReference, ...components } = read(event);
        const gratuity = [gratuityWages, gratuityYears, gratuityCap, gratuityReference].some(Boolean)
          ? { wages: gratuityWages, years: gratuityYears, cap: gratuityCap, reference: gratuityReference } : undefined;
        records.change("put", `${path}/settlement`, { note, components, gratuity });
      }}>
        {Object.entries(components).filter(([key]) => key !== "gratuity").map(([key, label]) => <Input key={key} name={key} title={uiMessage("{0} (INR)",[label])} type="number" min={0}
          defaultValue={row.components?.[key] || "0"} step="0.01" />)}
        <fieldset><legend><UiText>Gratuity for an eligible monthly-rated employee</UiText></legend>
          <p><UiText>Leave these fields blank if this calculation does not apply. Use the values approved for this employee.</UiText></p>
          <Input name="gratuityWages" title={uiTranslate("Eligible monthly wages (INR)")} type="number" min={0.01} step="0.01" required={false}
            defaultValue={row.components?.gratuityBasis?.wages} />
          <Input name="gratuityYears" title={uiTranslate("Credited years of service")} type="number" min={0.01} max={80} step="0.01" required={false}
            defaultValue={row.components?.gratuityBasis?.years} />
          <Input name="gratuityCap" title={uiTranslate("Applicable ceiling (INR)")} type="number" min={0.01} step="0.01" required={false}
            defaultValue={row.components?.gratuityBasis?.cap} />
          <Input name="gratuityReference" title={uiTranslate("Approved eligibility reference")} maxLength={200} required={false}
            defaultValue={row.components?.gratuityBasis?.reference} />
        </fieldset>
        <Input name="note" title={uiTranslate("Preparation note")} maxLength={1000} defaultValue={row.components?.preparationNote} />
        <button className={primary} disabled={records.busy}><UiText>Prepare draft for review</UiText></button>
      </form>
    </details>}
    {row.state === "approved" && admin && <form onSubmit={(event) => {
      const values = read(event);
      records.change("post", `${path}/close`, { ...values, confirmed: values.confirmed === "on" });
    }}>
      <Input name="amount" title={uiTranslate("Confirmed absolute amount (INR)")} type="number" min={0} step="0.01" />
      <Input name="paymentReference" title={uiTranslate("Transfer or collection reference")} required={Number(row.net) !== 0} maxLength={120} />
      <label><span><input name="confirmed" type="checkbox" required />{" "}<UiText>I verified the completed transfer, collection, or zero balance</UiText></span></label>
      <button className={primary} disabled={records.busy}><UiText>Close settlement</UiText></button>
    </form>}
    {row.state === "closed" && admin && <>
      <Statement row={row} />
      {row.accessRevokedAt ? <p><UiText>Employee access deactivated</UiText></p> : <button className={button} disabled={records.busy}
        onClick={() => {
          if (window.confirm(`Deactivate access for ${row.employeeName} after providing the settlement statement?`)) {
            records.change("post", `${path}/deactivate`, { confirmed: true });
          }
        }}><UiText>Deactivate employee access</UiText></button>}
    </>}
  </>;
}

export function SettlementReview({ workspace, revision, onDecision }) {
  useUiLocale();
  const path = `${base}/review/${workspace}`;
  const records = useExitList(path, revision);
  return <section><h3><UiText>Settlement approval</UiText></h3>
    <Rows records={records}>{(row) => <article className="campus-row" key={row.id}>
      <ExitSummary row={row} />
      <form key={row.version} onSubmit={async (event) => {
        if (await records.change("patch", `${path}/${row.id}`, { ...read(event), version: row.version })) onDecision?.();
      }}>
        <label><UiText>Decision</UiText><select name="decision"><option value="approved">{uiTranslate("Approve")}</option><option value="returned">{uiTranslate("Return for revision")}</option></select></label>
        <Input name="note" title={uiTranslate("Review note")} maxLength={1000} />
        <button className={primary} disabled={records.busy}><UiText>Record decision</UiText></button>
      </form>
    </article>}</Rows>
  </section>;
}

export default function EmploymentExits({ personal = false, embedded = false } = {}) {
  useUiLocale();
  const { user } = useAuth();
  const admin = user.role === "admin";
  const records = useExitList(personal ? `${base}/mine` : base);
  const Layout = embedded ? EmbeddedProfileSection : DashboardLayout;
  return <Layout title={personal ? uiTranslate("My Employment Exits") : uiTranslate("Employee Exit and Settlement")}>
    <div className="campus-facility"><h2>{personal ? uiTranslate("My employment exits") : uiTranslate("Employee exit and settlement")}</h2>
      <ExitForm personal={personal} records={records} />
      {admin && !personal && <SettlementReview workspace="admin" revision={records.revision} onDecision={records.refresh} />}
      <section><h3>{personal ? uiTranslate("My exit history") : uiTranslate("Exit register")}</h3>
        <Rows records={records}>{(row) => <article className="campus-row" key={row.id}>
          <ExitSummary row={row} />
          {personal && row.state === "submitted" && row.kind === "resignation" && <button className={button} disabled={records.busy}
            onClick={() => records.change("post", `${base}/mine/${row.id}/withdraw`)}><UiText>Withdraw resignation</UiText></button>}
          {personal && row.state === "closed" && <Statement row={row} />}
          {!personal && <ExitControls row={row} records={records} admin={admin} />}
        </article>}</Rows>
      </section>
    </div>
  </Layout>;
}

function EmbeddedProfileSection({children}) { return children; }
