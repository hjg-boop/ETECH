import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";
import PayOnline from "../../components/PayOnline";

const money = (n) => `\u20B9${Number(n || 0).toLocaleString("en-IN")}`;
const CATEGORY_LABEL = { college: "College fee", hostel: "Hostel", transport: "Transport", other: "Other" };

const StudentFees = () => {
  const [accounts, setAccounts] = useState([]);
  const [installments, setInstallments] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const reload = () => Promise.all([api.get("/fees/mine"), api.get("/fees/mine/installments")]).then(([fees, plan]) => { setAccounts(fees.data.data); setInstallments(plan.data.data.installments || []); }).catch((err) => showToast(apiErrorMessage(err), "error")).finally(() => setLoading(false));
  useEffect(() => {
    reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <DashboardLayout title="Fees"><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  return (
    <DashboardLayout title="Fees">
      <div className="page-header">
        <div><h2>My Fees</h2><p>Your fee breakdown. Hostel and transport appear only if the accounts office has enabled them for you.</p></div>
        <Link to="/student/receipts" className="btn btn-secondary btn-sm">My receipts</Link>
      </div>

      <PayOnline onPaid={reload} />

      {accounts.length === 0 && <p>No fee record yet.</p>}
      {accounts.map((a) => (
        <div key={a._id} className="card" style={{ padding: 20, marginBottom: 20 }}>
          <h3 style={{ marginTop: 0 }}>Academic year {a.academicYear}</h3>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: 12, marginBottom: 16 }}>
            <div><div style={{ fontSize: 20, fontWeight: 700 }}>{money(a.totalAmount)}</div><div style={{ fontSize: 13, color: "var(--grey-700)" }}>Total</div></div>
            <div><div style={{ fontSize: 20, fontWeight: 700 }}>{money(a.paidAmount)}</div><div style={{ fontSize: 13, color: "var(--grey-700)" }}>Paid</div></div>
            <div><div style={{ fontSize: 20, fontWeight: 700, color: a.totalAmount - a.paidAmount - (a.scholarships || []).reduce((sum, s) => sum + s.receivedAmount, 0) > 0 ? "var(--danger, #c0392b)" : "#15803d" }}>{money(Math.max(0, a.totalAmount - a.paidAmount - (a.scholarships || []).reduce((sum, s) => sum + s.receivedAmount, 0)))}</div><div style={{ fontSize: 13, color: "var(--grey-700)" }}>Balance after received scholarship</div></div>
          </div>
          <table className="data-table">
            <thead><tr><th>Fee</th><th>Type</th><th>Amount</th><th>Paid</th><th>Balance</th></tr></thead>
            <tbody>
              {a.heads.map((h) => (
                <tr key={h._id}><td>{h.label}</td><td>{CATEGORY_LABEL[h.category]}</td><td>{money(h.amount)}</td><td>{money(h.paid)}</td><td>{money(h.amount - h.paid)}</td></tr>
              ))}
              {a.heads.length === 0 && <tr><td colSpan={5} style={{ textAlign: "center", padding: 16 }}>Fees have not been published yet.</td></tr>}
            </tbody>
          </table>
          {(a.scholarships?.length > 0 || a.concessions?.length > 0) && <section style={{ marginTop: 18 }}>
            <h4>Scholarship and fee concession</h4>
            {a.scholarships?.map((s) => <div key={s._id} style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap", padding: "8px 0", borderBottom: "1px solid var(--border, #e5e7eb)" }}>
              <span>{s.schemeName} <small>({s.status})</small></span><span>Awarded {money(s.awardedAmount)} · Received {money(s.receivedAmount)} · Pending <strong style={{ color: s.pendingAmount > 0 ? "#b42318" : "#15803d" }}>{money(s.pendingAmount)}</strong></span>
            </div>)}
            {a.concessions?.map((c) => <div key={c._id} style={{ padding: "8px 0" }}>Fee concession {money(c.amount)} · {c.status}{c.reviewNote ? ` · ${c.reviewNote}` : ""}</div>)}
          </section>}
          {installments.length > 0 && a.academicYear === accounts[0]?.academicYear && <section style={{ marginTop: 18 }}><h4>Installments and late fines</h4><div className="table-wrap"><table className="data-table"><thead><tr><th>#</th><th>Due date</th><th>Amount</th><th>Paid</th><th>Balance</th><th>Late fine</th></tr></thead><tbody>{installments.map((i) => <tr key={i._id}><td>{i.sequence}</td><td>{new Date(i.dueDate).toLocaleDateString()}</td><td>{money(i.amount)}</td><td>{money(i.paidAmount)}</td><td>{money(i.balance)}</td><td>{money(i.fineAccrued)}</td></tr>)}</tbody></table></div></section>}
        </div>
      ))}
    </DashboardLayout>
  );
};

export default StudentFees;
