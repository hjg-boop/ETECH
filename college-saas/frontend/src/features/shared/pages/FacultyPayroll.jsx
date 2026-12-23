import { lazy as lazyPage } from "react";
import PayrollBreakdown from "./PayrollBreakdown";
import { Link } from "react-router-dom";
const SalaryStructure = lazyPage(() => import("../../staff/pages/AdvancedCampus").then(m => ({ default: m.SalaryStructure })));
import React, { useEffect, useState } from "react";
const StaffAttendanceRegister = lazyPage(() => import("../../staff/pages/CampusOperations").then(m => ({ default: m.StaffAttendanceRegister })));
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/campus-facilities.css";

const inr = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });
const thisMonth = () => new Intl.DateTimeFormat("sv-SE", { year: "numeric", month: "2-digit" }).format(new Date());

export default function FacultyPayroll({ admin = false, delegated = false, embedded = false } = {}) {
  const canPrepare = admin || delegated;
  const [employee, setEmployee] = useState("faculty");
  const [month, setMonth] = useState(thisMonth);
  const [faculty, setFaculty] = useState([]);
  const [rows, setRows] = useState([]);
  const [revision, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!canPrepare) return;
    const controller = new AbortController();
    setFaculty([]);
    api.get(employee === "staff" ? "/payroll/staff-options" : "/payroll/faculty-options", { signal: controller.signal }).then((response) => setFaculty(response.data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [canPrepare, employee]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setRows([]);
    api.get(admin ? "/payroll" : delegated ? "/payroll/drafts" : "/payroll/mine", { params: canPrepare ? { month, employee } : undefined, signal: controller.signal })
      .then((response) => setRows(response.data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [admin, delegated, canPrepare, employee, month, revision]);

  async function act(request, success, reload = true) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      await request();
      setMessage(success);
      if (reload) refresh((value) => value + 1);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  function download(row) {
    return act(async () => {
      const { data } = await api.get(`/payroll/${row.id}/pdf`, { responseType: "blob" });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = `payslip-${row.month}.pdf`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, "Payslip downloaded.", false);
  }

  const title = delegated ? "HR Manager · Payroll" : admin ? "Employee Payroll" : "My Payslips";
  const editable = !busy && !loading;
  const reviewLabels = { pending: "Awaiting review", approved: "Approved", changes_requested: "Changes requested" };
  const Layout = embedded ? EmbeddedProfileSection : DashboardLayout;
  return <Layout title={title}>
    <div className="campus-facility">
      <h2>{title}</h2>
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {canPrepare && <section>
        <label>Employee group<select value={employee} disabled={busy} onChange={(event) => setEmployee(event.target.value)}>
          <option value="faculty">Faculty</option><option value="staff">Non-teaching staff</option>
        </select></label>
        <h3>Prepare a monthly payslip</h3>
        <form key={employee} onSubmit={(event) => {
          event.preventDefault();
          const fields = Object.fromEntries(new FormData(event.currentTarget));
          act(() => api.put("/payroll/draft", { ...fields, month }), "Draft saved.");
        }}>
          <label>Month<input type="month" value={month} required disabled={busy} onChange={(event) => {
            if (event.target.value) setMonth(event.target.value);
          }} /></label>
          <label>Employee<select name={employee === "staff" ? "staffUserId" : "facultyId"} required defaultValue="">
            <option value="" disabled>Choose employee</option>
            {faculty.map((person) => <option key={person._id} value={person._id}>{person.employeeId ? `${person.employeeId} · ` : ""}{person.user?.name}</option>)}
          </select></label>
          <label>Basic salary (₹)<input name="basic" required type="number" min="0" step="0.01" /></label>
          <label>Allowances (₹)<input name="allowances" required type="number" min="0" step="0.01" defaultValue="0" /></label>
          <label>Deductions (₹)<input name="deductions" required type="number" min="0" step="0.01" defaultValue="0" /></label>
          <button className="btn btn-primary" disabled={!editable}>Save draft</button>
        </form>
      </section>}
      {canPrepare && employee === "staff" && <>
        <Link className="btn btn-secondary" to="/staff/advanced/shift-office">Shift roster</Link>{" "}
        <Link className="btn btn-secondary" to="/staff/advanced/leave-office">Leave policies</Link>{" "}
        <Link className="btn btn-secondary" to="/staff/exit-office">Employee exit and settlement</Link>{" "}
        <Link className="btn btn-secondary" to="/staff/payroll-filings">Payroll filings</Link>{" "}
        <Link className="btn btn-secondary" to="/staff/hiring">Recruitment and onboarding</Link>{" "}
        <Link className="btn btn-secondary" to="/staff/employment-terms">Probation and contracts</Link>
        <StaffAttendanceRegister />
        <SalaryStructure admin={admin} staff={faculty} month={month} onDraft={() => refresh((value) => value + 1)} />
      </>}
      <section><h3>{delegated ? "Monthly drafts" : admin ? "Monthly records" : "Published payslips"}</h3>
        {loading && <p role="status">Loading…</p>}
        {!loading && !rows.length && <p>No payslips found.</p>}
        {rows.map((row) => <article className="campus-row" key={row.id}>
          <strong>{canPrepare ? `${row.employeeName} · ${row.employeeCode}` : row.month}</strong>
          <p>{canPrepare && `${row.month} · `}{row.publishedAt ? "Published" : "Draft"} · Net pay {inr.format(Number(row.netPay))}</p>
          <p>Basic {inr.format(Number(row.basic))} · Allowances {inr.format(Number(row.allowances))} · Deductions {inr.format(Number(row.deductions))}</p>
          <PayrollBreakdown calculation={row.calculation} showReferences={canPrepare} />
          {canPrepare && !row.publishedAt && <>
            {row.reviewStatus && <p>{reviewLabels[row.reviewStatus]}</p>}
            {row.reviewNote && <p>Review note: {row.reviewNote}</p>}
            {(!row.reviewStatus || row.reviewStatus === "changes_requested") &&
              <button className="btn btn-secondary" disabled={!editable} onClick={() =>
                act(() => api.post(`/payroll/${row.id}/submit-review`), "Draft sent for leadership review.")}>Submit for review</button>}
          </>}
          {row.publishedAt && <p>{row.paidAt ? `Paid · ${row.paymentReference}` : "Payment pending"}</p>}
          {admin && row.publishedAt && !row.paidAt && <form onSubmit={(event) => {
            event.preventDefault();
            const fields = new FormData(event.currentTarget);
            act(() => api.post(`/payroll/${row.id}/payment`, {
              reference: fields.get("reference"), confirmedAmount: fields.get("confirmedAmount"), confirmed: fields.has("confirmed"),
            }), "Payment recorded.");
          }}>
            <label>Payment reference<input name="reference" required maxLength={120} /></label>
            <label>Confirmed amount (₹)<input name="confirmedAmount" required type="number" min="0" step="0.01" /></label>
            <label><input name="confirmed" type="checkbox" required /> I verified the completed payment</label>
            <button className="btn btn-secondary" disabled={!editable}>Record payment</button>
          </form>}
          {row.publishedAt && <button className="btn btn-secondary" disabled={!editable} onClick={() => download(row)}>Download PDF</button>}
          {admin && !row.publishedAt && (!row.reviewStatus || row.reviewStatus === "approved") && <button className="btn btn-primary" disabled={!editable} onClick={() => {
                if (window.confirm(`Publish the ${row.month} payslip for ${row.employeeName}?`)) {
                  act(() => api.post(`/payroll/${row.id}/publish`), "Payslip published.");
                }
              }}>Publish</button>}
        </article>)}
      </section>
    </div>
  </Layout>;
}

function EmbeddedProfileSection({children}) { return children; }
