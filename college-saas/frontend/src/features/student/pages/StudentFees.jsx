import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import PayOnline from "../../../components/billing/PayOnline";

const money = (n) => `\u20B9${Number(n || 0).toLocaleString("en-IN")}`;
const CATEGORY_LABEL = { college: "College fee", hostel: "Hostel", transport: "Transport", other: "Other" };

const StudentFees = () => {
  useLanguage();
  const [accounts, setAccounts] = useState([]);
  const [installments, setInstallments] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const reload = () => Promise.all([api.get("/fees/mine"), api.get("/fees/mine/installments")]).then(([fees, plan]) => { setAccounts(fees.data.data); setInstallments(plan.data.data.installments || []); }).catch((err) => showToast(apiErrorMessage(err), "error")).finally(() => setLoading(false));
  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <DashboardLayout title={translate("Fees")}><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  return (
    <DashboardLayout title={translate("Fees")}>
      <div className="page-header">
        <div><h2>{<LocalizedText>My Fees</LocalizedText>}</h2><p><LocalizedText>Your fee breakdown. Hostel and transport appear only if the accounts office has enabled them for you.</LocalizedText></p></div>
        <Link to="/student/receipts" className="btn btn-secondary btn-sm"><LocalizedText>My receipts</LocalizedText></Link>
      </div>

      <PayOnline onPaid={reload} />

      {accounts.length === 0 && <p><LocalizedText>No fee record yet.</LocalizedText></p>}
      {accounts.map((a) => (
        <div key={a._id} className="card" style={{ padding: 20, marginBottom: 20 }}>
          <h3 style={{ marginTop: 0 }}><LocalizedText>Academic year</LocalizedText>{" "}{a.academicYear}</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 150px), 1fr))", gap: 12, marginBottom: 16 }}>
            <div><div style={{ fontSize: 20, fontWeight: 700 }}>{money(a.totalAmount)}</div><div style={{ fontSize: 13, color: "var(--grey-700)" }}><LocalizedText>Total</LocalizedText></div></div>
            <div><div style={{ fontSize: 20, fontWeight: 700 }}>{money(a.paidAmount)}</div><div style={{ fontSize: 13, color: "var(--grey-700)" }}>{<LocalizedText>Paid</LocalizedText>}</div></div>
            <div><div style={{ fontSize: 20, fontWeight: 700, color: a.balance > 0 ? "var(--danger, #c0392b)" : "#15803d" }}>{money(Math.max(0, a.balance))}</div><div style={{ fontSize: 13, color: "var(--grey-700)" }}><LocalizedText>Balance after received scholarship</LocalizedText></div></div>
          </div>
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th><LocalizedText>Fee</LocalizedText></th><th><LocalizedText>Type</LocalizedText></th><th>{<LocalizedText>Amount</LocalizedText>}</th><th>{<LocalizedText>Paid</LocalizedText>}</th><th><LocalizedText>Scholarship</LocalizedText></th><th>{<LocalizedText>Balance</LocalizedText>}</th></tr></thead>
            <tbody>
              {a.heads.map((h) => (
                <tr key={h._id}><td>{h.label}</td><td><LocalizedText>{CATEGORY_LABEL[h.category]}</LocalizedText></td><td>{money(h.amount)}</td><td>{money(h.paid)}</td><td>{money(h.scholarshipApplied)}</td><td>{money(h.balance)}</td></tr>
              ))}
              {a.heads.length === 0 && <tr><td colSpan={6} style={{ textAlign: "center", padding: 16 }}><LocalizedText>Fees have not been published yet.</LocalizedText></td></tr>}
            </tbody>
          </table></div>
          {(a.scholarships?.length > 0 || a.concessions?.length > 0) && <section style={{ marginTop: 18 }}>
            <h4><LocalizedText>Scholarship and fee concession</LocalizedText></h4>
            {a.scholarships?.map((s) => <div key={s._id} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "8px 0", borderBottom: "1px solid var(--border, #e5e7eb)" }}>
              <span>{s.schemeName} <small>(<LocalizedText>{s.status}</LocalizedText>)</small></span><span><LocalizedText>Awarded</LocalizedText>{" "}{money(s.awardedAmount)}{" "}<LocalizedText>· Received</LocalizedText>{" "}{money(s.receivedAmount)}{" "}<LocalizedText>· Pending</LocalizedText>{" "}<strong style={{ color: s.pendingAmount > 0 ? "#b42318" : "#15803d" }}>{money(s.pendingAmount)}</strong></span>
            </div>)}
            {a.concessions?.map((c) => <div key={c._id} style={{ padding: "8px 0" }}><LocalizedText>Fee concession</LocalizedText>{" "}{money(c.amount)} · {uiTranslate(c.status)}{c.reviewNote ? ` · ${c.reviewNote}` : ""}</div>)}
          </section>}
          {installments.length > 0 && a.academicYear === accounts[0]?.academicYear && <section style={{ marginTop: 18 }}><h4><LocalizedText>Installments and late fines</LocalizedText></h4><div className="table-wrap"><table className="data-table"><thead><tr><th>#</th><th><LocalizedText>Due date</LocalizedText></th><th>{<LocalizedText>Amount</LocalizedText>}</th><th>{<LocalizedText>Paid</LocalizedText>}</th><th><LocalizedText>Scholarship</LocalizedText></th><th>{<LocalizedText>Balance</LocalizedText>}</th><th><LocalizedText>Late fine</LocalizedText></th></tr></thead><tbody>{installments.map((i) => <tr key={i._id}><td>{i.sequence}</td><td>{new Date(i.dueDate).toLocaleDateString()}</td><td>{money(i.amount)}</td><td>{money(i.paidAmount)}</td><td>{money(i.scholarshipApplied)}</td><td>{money(i.balance)}</td><td>{money(i.fineAccrued)}</td></tr>)}</tbody></table></div></section>}
        </div>
      ))}
    </DashboardLayout>
  );
};

export default StudentFees;
