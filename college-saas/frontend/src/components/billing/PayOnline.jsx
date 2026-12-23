import TableActions from "../ui/TableActions";
import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../ui/LocalizedText";
import React, { useCallback, useEffect, useState } from "react";
import api, { apiErrorMessage } from "../../services/api";
import {checkout} from "../../services/paymentCheckout";
import { useToast } from "../../context/ToastContext";

const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

/**
 * "Pay online" for a student (their own fees) or a parent (pass studentId for the child).
 * The fee is paid straight to the college's own Razorpay account; the receipt appears in the payment history.
 * Nothing is marked paid in the browser: the server confirms with Razorpay first.
 */
const PayOnline = ({ studentId, onPaid }) => {
  useUiLocale();
  const { showToast } = useToast();
  const [opts, setOpts] = useState(null);
  const [amounts, setAmounts] = useState({});
  const [busy, setBusy] = useState("");
  const [pending,setPending]=useState("");
  const params = studentId ? { studentId } : {};

  const load = useCallback(() => api.get("/online-fees/options", { params }).then((r) => setOpts(r.data.data)).catch(() => setOpts({ enabled: false, heads: [] })), [studentId]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  if (!opts || !opts.enabled || opts.heads.length === 0) return null;

  const pay = async (h) => {
    const amount = Number(amounts[h.headId] ?? h.balance);
    setBusy(h.headId);
    try {
      const { data } = await api.post("/online-fees/order", { studentId, accountId: h.accountId, headId: h.headId, amount });
      const o = data.data;
      const verify=async resp=>{
        const v=await api.post("/online-fees/verify",{...resp,studentId});
        showToast(`${v.data.message}${v.data.data.receiptNumber?` Receipt ${v.data.data.receiptNumber}.`:""}`,"success");
        await load();onPaid?.();
      };
      const result=await checkout(o,verify);
      if(result==="pending")showToast("Finish checkout in the new tab. Use Refresh payment status before trying again.","info");
      if(o.provider!=="razorpay")setPending(o.orderId);
    } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setBusy(""); }
  };

  return (
    <div className="card card-pad" style={{ marginBottom: 20, border: "2px solid var(--brass, #1769e0)" }}>
      <h3 style={{ marginTop: 0 }}><UiText>Pay online</UiText>{" "}{opts.mode === "test" && <span className="badge badge-warning" style={{ marginLeft: 8 }}><UiText>Test mode</UiText></span>}</h3>
      <p style={{ fontSize: 13, opacity: 0.8, marginTop: 0 }}><UiText>Pay by UPI, card or net banking. The money goes directly to the college. You get a receipt straight away.</UiText>{opts.mode === "test" && uiTranslate(" (Test mode: no real money is charged.)")}</p>
      {pending&&<button className="btn" disabled={!!busy} onClick={async()=>{try{const r=await api.post("/online-fees/verify",{razorpay_order_id:pending,studentId});showToast(r.data.message,"success");if(r.data.data.status==="paid")setPending("");await load();onPaid?.();}catch(e){showToast(apiErrorMessage(e),"error");}}}><UiText>Refresh payment status</UiText></button>}
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th><UiText>Fee</UiText></th><th><UiText>Year</UiText></th><th><UiText>Balance</UiText></th><th><UiText>Pay now (₹)</UiText></th><th /></tr></thead>
          <tbody>
            {opts.heads.map((h) => (
              <tr key={h.headId}>
                <td>{h.label}</td><td>{h.academicYear}</td><td>{money(h.balance)}</td>
                <td><input type="number" min="1" max={h.balance} step="1" style={{ width: 120 }} aria-label={uiMessage("Amount for {0}",[h.label])} value={amounts[h.headId] ?? h.balance} onChange={(e) => setAmounts({ ...amounts, [h.headId]: e.target.value })} /></td>
                <td><TableActions><button data-primary className="btn btn-primary btn-sm" disabled={!!busy||!!pending} onClick={() => pay(h)}>{busy === h.headId ? uiTranslate("Opening...") : uiTranslate("Pay")}</button></TableActions></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default PayOnline;
