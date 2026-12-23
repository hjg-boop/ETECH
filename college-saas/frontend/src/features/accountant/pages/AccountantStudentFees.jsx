import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import TableActions from "../../../components/ui/TableActions";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import api, { apiErrorMessage, openReceipt } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import StudentFeeCard from "../../../components/billing/StudentFeeCard";
import { useAuth } from "../../../context/AuthContext";
import "../../../styles/fee-management.css";

const money = (n) => `\u20B9${Number(n || 0).toLocaleString("en-IN")}`;
const CATEGORY_LABEL = { college: "College (mandatory)", hostel: "Hostel", transport: "Transport", other: "Other" };

// One student's fee account: the mandatory college fee, the hostel/transport
// toggles, miscellaneous fees, and a shortcut to collect a payment.
const AccountantStudentFees = () => {
  useLanguage();
  const { studentId } = useParams();
  const { user } = useAuth();
  const collectPath = user.role === "admin" ? "/admin/collect-fees" : "/accountant/collect-fees";
  const backPath = user.role === "admin" ? "/admin/fees" : "/accountant/students";

  const [student, setStudent] = useState(null);
  const [account, setAccount] = useState(null);
  const [payments, setPayments] = useState([]);
  const [relief, setRelief] = useState({ scholarships: [], concessions: [], totals: {} });
  const [installments, setInstallments] = useState({ installments: [], lateFineTotal: 0 });
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState({ label: "", amount: "" });
  const [removeTarget, setRemoveTarget] = useState(null);
  const awardRequest=React.useRef(null);
  const [scholarship, setScholarship] = useState({ schemeName: "", awardedAmount: "", receivedAmount: "", reference: "" });
  const [concession, setConcession] = useState({ amount: "", reason: "" });
  const [plan, setPlan] = useState({ count: "2", firstDueDate: "", intervalDays: "30", lateFinePerDay: "", fineCap: "", graceDays: "" });
  const { showToast } = useToast();

  const load = async () => {
    try {
      const res = await api.get(`/fees/accounts/student/${studentId}`);
      setStudent(res.data.data.student);
      setAccount(res.data.data.account);
      const p = await api.get(`/fees/payments/student/${studentId}`);
      setPayments(p.data.data);
      const r = await api.get(`/fees/accounts/${res.data.data.account._id}/relief`);
      setRelief(r.data.data);
      const i = await api.get(`/fees/accounts/${res.data.data.account._id}/installments`);
      setInstallments(i.data.data);
    } catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [studentId]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (fn, okMessage) => {
    setBusy(true);
    try {
      const res = await fn();
      setAccount(res.data.data);
      showToast(okMessage, "success");
    } catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setBusy(false); }
  };

  const toggle = (field, value) => run(() => api.put(`/fees/accounts/${account._id}/services`, { [field]: value }), "Updated");
  const addOther = (e) => {
    e.preventDefault();
    run(() => api.post(`/fees/accounts/${account._id}/other-fees`, other), "Fee added").then(() => setOther({ label: "", amount: "" }));
  };
  const removeOther = () => {
    const id = removeTarget._id;
    setRemoveTarget(null);
    run(() => api.delete(`/fees/accounts/${account._id}/heads/${id}`), "Fee removed");
  };
  const addScholarship = async (e) => {
    e.preventDefault(); setBusy(true);
    try { const signature=JSON.stringify([account._id,scholarship]); if(awardRequest.current?.signature!==signature) awardRequest.current={signature,key:crypto.randomUUID()}; await api.post(`/fees/accounts/${account._id}/scholarships`, scholarship,{headers:{"Idempotency-Key":awardRequest.current.key}}); awardRequest.current=null; setScholarship({ schemeName: "", awardedAmount: "", receivedAmount: "", reference: "" }); await load(); showToast("Scholarship recorded", "success"); }
    catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setBusy(false); }
  };
  const requestConcession = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post(`/fees/accounts/${account._id}/concessions`, concession); setConcession({ amount: "", reason: "" }); await load(); showToast("Sent for principal approval", "success"); }
    catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setBusy(false); }
  };
  const createPlan = async (e) => {
    e.preventDefault(); setBusy(true);
    try { await api.post(`/fees/accounts/${account._id}/installments`, plan); await load(); showToast("Installment schedule created", "success"); }
    catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setBusy(false); }
  };

  if (loading) return <DashboardLayout title={translate("Student Fees")}><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;
  if (!account) return <DashboardLayout title={translate("Student Fees")}><p><LocalizedText>Fee account not available.</LocalizedText></p></DashboardLayout>;

  const balance = account.balance;

  return (
    <DashboardLayout title={translate("Student Fees")}>
      <div className="page-header">
        <div>
          <h2>{student?.user?.name}</h2>
          <p>{student?.rollNumber} - {student?.branch?.code}{" "}<LocalizedText>- Academic year</LocalizedText>{" "}{account.academicYear}</p>
        </div>
          <div className="fee-detail-actions">
          <Link to={backPath} className="btn btn-ghost btn-sm"><LocalizedText>← All students</LocalizedText></Link>
          <Link to={`${collectPath}?student=${studentId}`} className="btn btn-primary btn-sm">{<LocalizedText>Collect payment</LocalizedText>}</Link>
        </div>
      </div>

      <StudentFeeCard student={student} account={account} />

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 160px), 1fr))", gap: 14, marginBottom: 24 }}>
        <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 22, fontWeight: 700 }}>{money(account.totalAmount)}</div><div style={{ fontSize: 13, color: "var(--grey-700)" }}>{<LocalizedText>Total fees</LocalizedText>}</div></div>
        <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 22, fontWeight: 700 }}>{money(account.paidAmount)}</div><div style={{ fontSize: 13, color: "var(--grey-700)" }}>{<LocalizedText>Paid</LocalizedText>}</div></div>
        <div className="card" style={{ padding: 16 }}><div style={{ fontSize: 22, fontWeight: 700, color: balance > 0 ? "#b42318" : "#15803d" }}>{money(balance)}</div><div style={{ fontSize: 13, color: "var(--grey-700)" }}>{<LocalizedText>Balance</LocalizedText>}</div><div className={`fee-balance-status ${balance > 0 ? "is-due" : "is-clear"}`}>{balance > 0 ? uiTranslate("Payment due") : uiTranslate("Nothing due")}</div></div>
      </div>

      <div className="card" style={{ padding: 20, marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}>{<LocalizedText>Services</LocalizedText>}</h3>
        <div style={{ display: "flex", gap: 32, flexWrap: "wrap" }}>
          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
            <input type="checkbox" disabled={busy} checked={account.hostelOpted} onChange={(e) => toggle("hostel", e.target.checked)} />
            <span>{<LocalizedText>Stays in the hostel</LocalizedText>} <span style={{ color: "var(--grey-500)", fontSize: 12.5 }}><LocalizedText>(adds the hostel fee)</LocalizedText></span></span>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer" }}>
            <input type="checkbox" disabled={busy} checked={account.transportOpted} onChange={(e) => toggle("transport", e.target.checked)} />
            <span>{<LocalizedText>Uses college transport</LocalizedText>} <span style={{ color: "var(--grey-500)", fontSize: 12.5 }}><LocalizedText>(adds the transport fee)</LocalizedText></span></span>
          </label>
        </div>
        <p style={{ fontSize: 12.5, color: "var(--grey-500)", marginBottom: 0 }}><LocalizedText>These follow the student's record (Admin → Students). Changing them here updates the record too. A service can't be switched off once a payment has been made toward it.</LocalizedText></p>
      </div>

      <div className="card" style={{ padding: 20, marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}><LocalizedText>Scholarships and fee concession</LocalizedText></h3>
        <p><LocalizedText>Scholarships are tracked separately from student payments. Pending means the college has not marked the grant as received.</LocalizedText></p>
        <div style={{ display: "flex", gap: 18, flexWrap: "wrap", marginBottom: 16 }}>
          <span><LocalizedText>Awarded:</LocalizedText>{" "}<strong>{money(relief.totals.scholarshipAwarded)}</strong></span>
          <span><LocalizedText>Received:</LocalizedText>{" "}<strong>{money(relief.totals.scholarshipReceived)}</strong></span>
          <span><LocalizedText>Scholarship pending:</LocalizedText>{" "}<strong style={{ color: relief.totals.scholarshipPending > 0 ? "#b42318" : "#15803d" }}>{money(relief.totals.scholarshipPending)}</strong></span>
          <span><LocalizedText>Approved concession:</LocalizedText>{" "}<strong>{money(relief.totals.approvedConcession)}</strong></span>
        </div>
        <form onSubmit={addScholarship} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end", marginBottom: 14 }}>
          <label className="field"><LocalizedText>Scheme</LocalizedText><input required value={scholarship.schemeName} onChange={(e) => setScholarship({ ...scholarship, schemeName: e.target.value })} placeholder={translate("e.g. Jagananna Vidya Deevena")} /></label>
          <label className="field"><LocalizedText>Award amount</LocalizedText><input required type="number" min="0.01" step="0.01" value={scholarship.awardedAmount} onChange={(e) => setScholarship({ ...scholarship, awardedAmount: e.target.value })} /></label>
          <label className="field"><LocalizedText>Received so far</LocalizedText><input type="number" min="0" step="0.01" value={scholarship.receivedAmount} onChange={(e) => setScholarship({ ...scholarship, receivedAmount: e.target.value })} /></label>
          <label className="field"><LocalizedText>Application/reference</LocalizedText><input value={scholarship.reference} onChange={(e) => setScholarship({ ...scholarship, reference: e.target.value })} /></label>
          <button className="btn btn-secondary" disabled={busy}><LocalizedText>Track scholarship</LocalizedText></button>
        </form>
        <form onSubmit={requestConcession} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end", marginBottom: 14 }}>
          <label className="field"><LocalizedText>Concession amount</LocalizedText><input required type="number" min="0.01" step="0.01" value={concession.amount} onChange={(e) => setConcession({ ...concession, amount: e.target.value })} /></label>
          <label className="field" style={{ flex: "1 1 260px" }}><LocalizedText>Reason</LocalizedText><input required value={concession.reason} onChange={(e) => setConcession({ ...concession, reason: e.target.value })} placeholder={translate("Scholarship, merit, hardship…")} /></label>
          <button className="btn btn-secondary" disabled={busy}><LocalizedText>Request concession</LocalizedText></button>
        </form>
        {relief.concessions.length > 0 && <div className="table-wrap"><table className="data-table"><thead><tr><th><LocalizedText>Request</LocalizedText></th><th>{<LocalizedText>Amount</LocalizedText>}</th><th><LocalizedText>Status</LocalizedText></th><th><LocalizedText>Review note</LocalizedText></th></tr></thead><tbody>{relief.concessions.map((c) => <tr key={c._id}><td>{c.reason}</td><td>{money(c.amount)}</td><td>{uiTranslate(c.status)}</td><td>{c.reviewNote || "—"}</td></tr>)}</tbody></table></div>}
      </div>

      <div className="card" style={{ padding: 20, marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}><LocalizedText>Installment plan and late fine</LocalizedText></h3>
        {!installments.installments.length ? <form onSubmit={createPlan} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
          <label className="field">{<LocalizedText>Installments</LocalizedText>}<select value={plan.count} onChange={(e) => setPlan({ ...plan, count: e.target.value })}><option value="2">2</option><option value="3">3</option></select></label>
          <label className="field"><LocalizedText>First due date</LocalizedText><input required type="date" value={plan.firstDueDate} onChange={(e) => setPlan({ ...plan, firstDueDate: e.target.value })} /></label>
          <label className="field"><LocalizedText>Days between</LocalizedText><input type="number" min="14" max="120" value={plan.intervalDays} onChange={(e) => setPlan({ ...plan, intervalDays: e.target.value })} /></label>
          <label className="field"><LocalizedText>Fine per late day (₹)</LocalizedText><input type="number" min="0" max="1000" step="0.01" value={plan.lateFinePerDay} placeholder={translate("Fee Structure default")} onChange={(e) => setPlan({ ...plan, lateFinePerDay: e.target.value })} /></label>
          <label className="field"><LocalizedText>Fine cap per installment (₹)</LocalizedText><input type="number" min="0" max="100000" step="0.01" value={plan.fineCap} placeholder={translate("Fee Structure default")} onChange={(e) => setPlan({ ...plan, fineCap: e.target.value })} /></label>
          <label className="field"><LocalizedText>Grace days</LocalizedText><input type="number" min="0" max="90" value={plan.graceDays} placeholder={translate("Fee Structure default")} onChange={(e) => setPlan({ ...plan, graceDays: e.target.value })} /></label>
          <button className="btn btn-secondary" disabled={busy}><LocalizedText>Create schedule</LocalizedText></button>
        </form> : <div className="table-wrap"><table className="data-table"><thead><tr><th><LocalizedText>Installment</LocalizedText></th><th><LocalizedText>Due date</LocalizedText></th><th>{<LocalizedText>Amount</LocalizedText>}</th><th>{<LocalizedText>Paid</LocalizedText>}</th><th>{<LocalizedText>Balance</LocalizedText>}</th><th><LocalizedText>Fine/day</LocalizedText></th><th><LocalizedText>Grace</LocalizedText></th><th><LocalizedText>Cap</LocalizedText></th><th><LocalizedText>Fine accrued</LocalizedText></th></tr></thead><tbody>{installments.installments.map((i) => <tr key={i._id}><td>{i.sequence}</td><td>{new Date(i.dueDate).toLocaleDateString()}</td><td>{money(i.amount)}</td><td>{money(i.paidAmount)}</td><td>{money(i.balance)}</td><td>{money(i.lateFinePerDay)}</td><td>{i.graceDays || 0}{" "}<LocalizedText>days</LocalizedText></td><td>{money(i.fineCap)}</td><td>{money(i.fineAccrued)}</td></tr>)}</tbody></table></div>}
      </div>

      <h3><LocalizedText>Fee breakdown</LocalizedText></h3>
      <div className="table-wrap" style={{ marginBottom: 24 }}>
        <table className="data-table">
          <thead><tr><th><LocalizedText>Fee</LocalizedText></th><th><LocalizedText>Type</LocalizedText></th><th>{<LocalizedText>Amount</LocalizedText>}</th><th>{<LocalizedText>Paid</LocalizedText>}</th><th>{<LocalizedText>Balance</LocalizedText>}</th><th></th></tr></thead>
          <tbody>
            {account.heads.map((h) => (
              <tr key={h._id}>
                <td>{h.label}</td>
                <td>{CATEGORY_LABEL[h.category]}</td>
                <td>{money(h.amount)}</td>
                <td>{money(h.paid)}</td>
                <td>{money(h.balance)}</td>
                <td><TableActions>{h.category === "other" && h.paid === 0 && <button className="btn btn-ghost btn-sm" data-confirmation-handled onClick={() => setRemoveTarget(h)}><LocalizedText>Remove</LocalizedText></button>}</TableActions></td>
              </tr>
            ))}
            {account.heads.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: "center", padding: 20 }}>{" "}<LocalizedText>No fees on this account yet. The mandatory college fee is added as soon as the admin sets it under Academic Management.</LocalizedText>{" "}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="card" style={{ padding: 20, marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}><LocalizedText>Add another fee</LocalizedText></h3>
        <form onSubmit={addOther} className="fee-other-form">
          <div className="field"><label><LocalizedText>Description</LocalizedText></label><input required value={other.label} onChange={(e) => setOther({ ...other, label: e.target.value })} placeholder={translate("e.g. Lab fine, Fest registration")} /></div>
          <div className="field fee-other-amount"><label>{<LocalizedText>Amount</LocalizedText>}</label><input required type="number" min={1} value={other.amount} onChange={(e) => setOther({ ...other, amount: e.target.value })} placeholder={translate("₹ Amount")} /></div>
          <button className="btn btn-primary fee-add-button" disabled={busy} aria-label={translate("Add fee")}><span aria-hidden="true">+</span><span><LocalizedText>Add fee</LocalizedText></span></button>
        </form>
      </div>

      <h3><LocalizedText>Payment history</LocalizedText></h3>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th><LocalizedText>Receipt</LocalizedText></th><th><LocalizedText>Fee</LocalizedText></th><th>{<LocalizedText>Amount</LocalizedText>}</th><th><LocalizedText>Mode</LocalizedText></th><th>{<LocalizedText>Date</LocalizedText>}</th><th><LocalizedText>Collected by</LocalizedText></th><th></th></tr></thead>
        <tbody>
          {payments.map((p) => (
            <tr key={p._id}>
              <td>{p.receiptNumber}</td><td>{p.feeHeadLabel}</td><td>{money(p.amount)}</td><td>{uiTranslate(p.paymentMode)}</td>
              <td>{new Date(p.paymentDate).toLocaleDateString()}</td><td>{p.collectedBy?.name}</td>
              <td><TableActions><button type="button" className="btn btn-secondary btn-sm" onClick={() => openReceipt(p._id).catch((err) => showToast(apiErrorMessage(err), "error"))}><LocalizedText>Receipt</LocalizedText></button></TableActions></td>
            </tr>
          ))}
          {payments.length === 0 && <tr><td colSpan={7} style={{ textAlign: "center", padding: 20 }}><LocalizedText>No payments yet.</LocalizedText></td></tr>}
        </tbody>
      </table></div>

      {removeTarget && <ConfirmDialog message={uiMessage("Remove \"{0}\" from this student?",[removeTarget.label])} onConfirm={removeOther} onCancel={() => setRemoveTarget(null)} />}
    </DashboardLayout>
  );
};

export default AccountantStudentFees;
