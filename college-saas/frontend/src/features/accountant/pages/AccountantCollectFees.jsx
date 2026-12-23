import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState, useRef } from "react";
import { useSearchParams } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage, openReceipt } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import StudentFeeCard from "../../../components/billing/StudentFeeCard";
import "../../../styles/fee-management.css";

const money = (n) => `\u20B9${Number(n || 0).toLocaleString("en-IN")}`;
const MODES = ["Cash", "Card", "UPI", "Bank Transfer", "Cheque", "Other"];

// Pick a student, pick one of THEIR fees, enter an amount. The server rejects
// anything above that fee's remaining balance.
const AccountantCollectFees = () => {
  useLanguage();
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [results, setResults] = useState([]);
  const [student, setStudent] = useState(null);
  const [account, setAccount] = useState(null);
  const [form, setForm] = useState({ headId: "", amount: "", paymentMode: "Cash", transactionId: "" });
  const paymentRequest = useRef(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState(null);
  const { showToast } = useToast();

  const openStudent = async (id) => {
    try {
      const res = await api.get(`/fees/accounts/student/${id}`);
      setStudent(res.data.data.student);
      setAccount(res.data.data.account);
      setResults([]);
      setSearch(`${res.data.data.student.rollNumber} - ${res.data.data.student.user?.name}`);
      setForm({ headId: "", amount: "", paymentMode: "Cash", transactionId: "" });
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
  };

  useEffect(() => {
    const id = params.get("student");
    if (id) openStudent(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (search.length < 2 || student) { if (!student) setResults([]); return undefined; }
    const t = setTimeout(async () => {
      try {
        const res = await api.get("/fees/students", { params: { search, limit: 8 } });
        setResults(res.data.data.rows.map((r) => r.student));
      } catch (err) { showToast(apiErrorMessage(err), "error"); }
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, student]);

  const unpaid = (account?.heads || []).filter((h) => h.balance > 0);
  const selected = unpaid.find((h) => h._id === form.headId);
  const balance = account ? account.balance : 0;

  const submit = async (e) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    const payload = { ...form, student: student._id, academicYear: account.academicYear };
    const identity = JSON.stringify(payload);
    if (!paymentRequest.current || paymentRequest.current.identity !== identity) paymentRequest.current = {identity,key:crypto.randomUUID()};
    try {
      const res = await api.post("/fees/payments", payload, {headers:{"Idempotency-Key":paymentRequest.current.key}});
      paymentRequest.current = null;
      setReceipt(res.data.data.payment);
      setAccount(res.data.data.account);
      setForm({ headId: "", amount: "", paymentMode: "Cash", transactionId: "" });
      showToast("Payment collected", "success");
    } catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setSubmitting(false); }
  };

  return (
    <DashboardLayout title={translate("Collect Fees")}>
      <div className="page-header"><div><h2>{<LocalizedText>Collect Fees</LocalizedText>}</h2></div></div>

      <div className="card" style={{ padding: 20, marginBottom: 20, maxWidth: 520 }}>
        <div className="field">
          <label><LocalizedText>Find student (name or roll number)</LocalizedText></label>
          <input value={search} onChange={(e) => { setSearch(e.target.value); setStudent(null); setAccount(null); setReceipt(null); }} placeholder={translate("e.g. 21CSE045 or Rahul")} />
        </div>
        {results.length > 0 && (
          <div className="card" style={{ padding: 6 }}>
            {results.map((s) => (
              <div key={s._id} style={{ padding: 8, cursor: "pointer" }} onClick={() => openStudent(s._id)}>
                {s.rollNumber} - {s.user?.name} ({s.branch?.code})
              </div>
            ))}
          </div>
        )}
      </div>

      {student && account && (
        <div style={{ maxWidth: 620 }}>
          <StudentFeeCard student={student} account={account} />
          <p style={{ fontSize: 13.5 }}><LocalizedText>Total</LocalizedText>{" "}{money(account.totalAmount)}{" "}<LocalizedText>- Paid</LocalizedText>{" "}{money(account.paidAmount)}{" "}<LocalizedText>- Balance</LocalizedText>{" "}<strong style={{ color: balance > 0 ? "#b42318" : "#15803d" }}>{money(balance)}</strong></p>

          {unpaid.length === 0 ? (
            <p className="fee-balance-status is-clear" role="status">{<LocalizedText>Nothing is due on this account.</LocalizedText>}</p>
          ) : (
            <form onSubmit={submit}>
              <div className="field">
                <label><LocalizedText>Fee to pay *</LocalizedText></label>
                <select required value={form.headId} onChange={(e) => setForm({ ...form, headId: e.target.value, amount: "" })}>
                  <option value=""><LocalizedText>Select...</LocalizedText></option>
                  {unpaid.map((h) => <option key={h._id} value={h._id}>{h.label}{" "}<LocalizedText>- balance</LocalizedText>{" "}{money(h.balance)}</option>)}
                </select>
              </div>
              <div className="field">
                <label><LocalizedText>Amount *</LocalizedText></label>
                <input type="number" required min={1} max={selected ? selected.balance : undefined} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
                {selected && <button type="button" className="btn btn-ghost btn-sm" style={{ marginTop: 6 }} onClick={() => setForm({ ...form, amount: selected.balance })}><LocalizedText>Pay full balance (</LocalizedText>{money(selected.balance)})</button>}
              </div>
              <div className="field"><label><LocalizedText>Payment mode</LocalizedText></label><select value={form.paymentMode} onChange={(e) => setForm({ ...form, paymentMode: e.target.value })}>{MODES.map((m) => <option key={m}>{m}</option>)}</select></div>
              <div className="field"><label><LocalizedText>Transaction / reference no.</LocalizedText></label><input value={form.transactionId} onChange={(e) => setForm({ ...form, transactionId: e.target.value })} /></div>
              <button className="btn btn-primary" disabled={submitting}>{submitting ? uiTranslate("Collecting...") : uiTranslate("Collect payment")}</button>
            </form>
          )}

          {receipt && (
            <div style={{ marginTop: 16, padding: 12, background: "var(--grey-100)", borderRadius: 8, fontSize: 13.5 }}>{" "}<LocalizedText>Payment recorded - receipt</LocalizedText>{" "}{receipt.receiptNumber}.{" "}
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => openReceipt(receipt._id).catch((err) => showToast(apiErrorMessage(err), "error"))}><LocalizedText>View / print receipt</LocalizedText></button>
            </div>
          )}
        </div>
      )}
    </DashboardLayout>
  );
};

export default AccountantCollectFees;
