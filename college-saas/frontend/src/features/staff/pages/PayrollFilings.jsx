import { useState } from "react";
import api, { apiErrorMessage } from "../../../services/api";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { useAuth } from "../../../context/AuthContext";
import { Rows, useExitList } from "./EmploymentShared";

const path = "/payroll-filings";
const schemes = { epf: "EPF", esi: "ESI", pt: "Professional tax", tds: "TDS" };
const fields = (event) => Object.fromEntries(new FormData(event.currentTarget));

export default function PayrollFilings() {
  const { user } = useAuth();
  const filings = useExitList(path);
  const [downloadError, setDownloadError] = useState("");
  const [busyExport, setBusyExport] = useState(false);
  async function download(url, name, form) {
    setDownloadError("");
    setBusyExport(true);
    try {
      const options = { responseType: "blob" };
      const { data } = form ? await api.post(url, form, options) : await api.get(url, options);
      const objectUrl = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (error) {
      const response = error.response?.data;
      const parsed = response instanceof Blob ? await response.text().then(JSON.parse).catch(() => null) : null;
      setDownloadError(parsed?.message || apiErrorMessage(error));
    } finally { setBusyExport(false); }
  }
  return <DashboardLayout title="Payroll Filing Register"><div className="campus-facility">
    <h2>Payroll filing register</h2>
    <p>Prepare a reconciliation packet from published payroll. After filing through the authorized portal, record the acceptance reference here.</p>
    <form onSubmit={(event) => {
      event.preventDefault();
      const values = fields(event);
      filings.change("post", path, { ...values, deductionLabels: values.deductionLabels.split(",").map((label) => label.trim()).filter(Boolean) });
    }}>
      <label>Scheme<select name="scheme">{Object.entries(schemes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
      <label>Payroll month<input type="month" name="period" required /></label>
      <label>Due date from your filing calendar<input type="date" name="dueOn" required /></label>
      <label>Published deduction labels, separated by commas<input name="deductionLabels" required maxLength={800} /></label>
      <button className="btn btn-primary" disabled={filings.busy}>Prepare packet</button>
    </form>
    {downloadError && <p role="alert">{downloadError}</p>}
    <Rows records={filings}>{(row) => <article className="campus-row" key={row.id}>
      <strong>{schemes[row.scheme]} · {row.period} · {row.state === "accepted" ? "Acceptance recorded" : "Prepared"}</strong>
      <p>Due {row.dueOn.slice(0, 10)}{row.acceptanceReference && ` · Accepted ${row.acceptedOn.slice(0, 10)} · ${row.acceptanceReference}`}</p>
      <button type="button" className="btn btn-secondary" disabled={filings.busy || busyExport} onClick={() => download(`${path}/${row.id}/reconciliation.csv`,
        `payroll-reconciliation-${row.scheme}-${row.period}.csv`)}>Download reconciliation CSV</button>
      {row.scheme === "epf" && row.state === "prepared" && <section>
        <h3>EPF monthly ECR</h3>
        <p>Fill in the portal-linked UAN and approved wages and contributions. Enter zero where appropriate. Review the output against the employer portal’s current instructions.</p>
        <button type="button" className="btn btn-secondary" disabled={busyExport} onClick={() =>
          download(`${path}/${row.id}/ecr-template.xlsx`, `epf-monthly-${row.period}.xlsx`)}>Download ECR workbook</button>
        <form onSubmit={(event) => {
          event.preventDefault();
          const workbook = new FormData(event.currentTarget);
          workbook.set("version", row.preparedAt);
          download(`${path}/${row.id}/ecr-file`, `epf-monthly-${row.period}.txt`, workbook);
        }}>
          <label>Completed workbook<input name="file" type="file" accept=".xlsx" required /></label>
          <button className="btn btn-primary" disabled={busyExport}>Generate ECR text file</button>
        </form>
      </section>}
      {row.state === "prepared" && user?.role === "admin" && <form onSubmit={(event) => {
        event.preventDefault();
        filings.change("patch", `${path}/${row.id}/acceptance`, { ...fields(event), version: row.preparedAt });
      }}>
        <label>Official acceptance reference<input name="reference" required maxLength={150} /></label>
        <label>Acceptance date<input type="date" name="acceptedOn" required /></label>
        <button className="btn btn-primary" disabled={filings.busy}>Record acceptance</button>
      </form>}
    </article>}</Rows>
  </div></DashboardLayout>;
}
