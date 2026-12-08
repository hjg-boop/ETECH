/**
 * Online fee payments. Money goes from the parent/student straight to the COLLEGE's own Razorpay account; this
 * code only confirms it and records it against the student's fees (same Payment/receipt records as the cash counter).
 */
const toPaise = (rupees) => Math.round(Number(rupees) * 100);

const paymentModeFor = (method) => ({ upi: "UPI", card: "Card", netbanking: "Bank Transfer", emi: "Card", wallet: "Other" }[method] || "Other");

// Is this a legitimate amount to pay toward this charge?
const validateOrderRequest = (head, amount) => {
  const a = Number(amount);
  if (!head) return "That fee item was not found.";
  if (!Number.isFinite(a) || a < 1) return "Enter an amount of at least Rs. 1.";
  if (Math.round(a * 100) / 100 !== a) return "Use at most 2 decimal places.";
  const balance = head.amount - head.paid;
  if (balance <= 0) return `${head.label} is already fully paid.`;
  if (a > balance) return `The amount is more than the balance (Rs. ${balance}) for ${head.label}.`;
  return null;
};

class NotCompleted extends Error {}

/**
 * The settle procedure, with its dependencies injected so every branch can be tested without a database or
 * Razorpay. Guarantees: a payment is recorded AT MOST once, even if the browser confirmation and the webhook
 * arrive together or the webhook is delivered repeatedly.
 *   claim(orderId, paymentId, {allowFailed})  atomic created(/failed) -> processing; false if someone else has it
 *   reload(orderId), fetchPayment(id), capture(id, paise), record(order, payment) -> {payment}
 *   markPaid(orderId, paymentRef), markFailed(orderId, message), release(orderId) (back to created)
 */
const makeSettler = (deps) => async (order, paymentId, { allowFailed = false } = {}) => {
  const claimed = await deps.claim(order._id, paymentId, { allowFailed });
  if (!claimed) {
    const current = await deps.reload(order._id);
    if (current?.status === "paid") return { status: "already_paid", order: current };
    if (current?.status === "processing") return { status: "in_progress", order: current };
    return { status: "not_payable", order: current };
  }
  try {
    const gp = await deps.fetchPayment(paymentId);
    if (gp.order_id !== order.razorpayOrderId) throw new Error("This payment belongs to a different order.");
    if (gp.amount !== toPaise(order.amount)) throw new Error("The paid amount does not match the order.");
    let status = gp.status;
    if (status === "authorized") { await deps.capture(paymentId, gp.amount); status = "captured"; }
    if (status !== "captured") throw new NotCompleted(`Payment status is "${status}".`);

    const recorded = await deps.record(order, gp);
    await deps.markPaid(order._id, recorded.payment._id);
    return { status: "paid", payment: recorded.payment };
  } catch (err) {
    if (err instanceof NotCompleted) { await deps.release(order._id); return { status: "not_completed", error: err.message }; }
    await deps.markFailed(order._id, err.message);
    return { status: "failed", error: err.message };
  }
};

module.exports = { toPaise, paymentModeFor, validateOrderRequest, makeSettler, NotCompleted };
