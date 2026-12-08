import React, { useCallback, useEffect, useState } from "react";
import api, { apiErrorMessage } from "../services/api";
import { useToast } from "../context/ToastContext";

const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;

const loadCheckout = () =>
  new Promise((resolve, reject) => {
    if (window.Razorpay) return resolve();
    const s = document.createElement("script");
    s.src = "https://checkout.razorpay.com/v1/checkout.js";
    s.onload = resolve;
    s.onerror = () => reject(new Error("Could not load the payment window. Check your internet connection."));
    document.head.appendChild(s);
    return undefined;
  });

/**
 * "Pay online" for a student (their own fees) or a parent (pass studentId for the child).
 * The fee is paid straight to the college's own Razorpay account; the receipt appears in the payment history.
 * Nothing is marked paid in the browser: the server confirms with Razorpay first.
 */
const PayOnline = ({ studentId, onPaid }) => {
  const { showToast } = useToast();
  const [opts, setOpts] = useState(null);
  const [amounts, setAmounts] = useState({});
  const [busy, setBusy] = useState("");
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
      await loadCheckout();
      await new Promise((resolve) => {
        const rz = new window.Razorpay({
          key: o.keyId, amount: o.amount, currency: o.currency, name: o.name, description: o.description, order_id: o.orderId, prefill: o.prefill,
          theme: { color: getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() || "#102a56" },
          handler: async (resp) => {
            try {
              const v = await api.post("/online-fees/verify", { ...resp, studentId });
              showToast(`${v.data.message}${v.data.data.receiptNumber ? ` Receipt ${v.data.data.receiptNumber}.` : ""}`, "success");
              await load();
              onPaid?.();
            } catch (e) { showToast(apiErrorMessage(e), "error"); }
            resolve();
          },
          modal: { ondismiss: resolve },
        });
        rz.on("payment.failed", (r) => showToast(r.error?.description || "The payment failed. You were not charged, or the bank will refund it.", "error"));
        rz.open();
      });
    } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setBusy(""); }
  };

  return (
    <div className="card card-pad" style={{ marginBottom: 20, border: "2px solid var(--brass, #1769e0)" }}>
      <h3 style={{ marginTop: 0 }}>Pay online {opts.mode === "test" && <span className="badge badge-warning" style={{ marginLeft: 8 }}>Test mode</span>}</h3>
      <p style={{ fontSize: 13, opacity: 0.8, marginTop: 0 }}>Pay by UPI, card or net banking. The money goes directly to the college. You get a receipt straight away.{opts.mode === "test" && " (Test mode: no real money is charged.)"}</p>
      <div className="table-wrap">
        <table className="data-table">
          <thead><tr><th>Fee</th><th>Year</th><th>Balance</th><th>Pay now (₹)</th><th /></tr></thead>
          <tbody>
            {opts.heads.map((h) => (
              <tr key={h.headId}>
                <td>{h.label}</td><td>{h.academicYear}</td><td>{money(h.balance)}</td>
                <td><input type="number" min="1" max={h.balance} step="1" style={{ width: 120 }} aria-label={`Amount for ${h.label}`} value={amounts[h.headId] ?? h.balance} onChange={(e) => setAmounts({ ...amounts, [h.headId]: e.target.value })} /></td>
                <td><button className="btn btn-primary btn-sm" disabled={busy === h.headId} onClick={() => pay(h)}>{busy === h.headId ? "Opening..." : "Pay"}</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export default PayOnline;
