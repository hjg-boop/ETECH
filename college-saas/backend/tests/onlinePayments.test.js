const test = require("node:test");
const assert = require("node:assert/strict");
const crypto = require("crypto");
process.env.JWT_SECRET = "pay-test-secret";
const { encrypt, decrypt } = require("../utils/secretBox");
const { verifyPaymentSignature } = require("../utils/razorpay");
const { toPaise, paymentModeFor, validateOrderRequest, makeSettler } = require("../services/onlinePayments");

test("secrets at rest: round-trip, random IV, tamper and wrong key are detected", () => {
  const a = encrypt("rzp_secret_abc123"), b = encrypt("rzp_secret_abc123");
  assert.notEqual(a, b, "fresh IV each time");
  assert.ok(!a.includes("rzp_secret"));
  assert.equal(decrypt(a), "rzp_secret_abc123");
  const parts = a.split(".");
  parts[3] = Buffer.from("tampered").toString("base64url");
  assert.throws(() => decrypt(parts.join(".")));
  assert.throws(() => decrypt("garbage"));
  const prev = process.env.ENCRYPTION_KEY;
  process.env.ENCRYPTION_KEY = "ab".repeat(32);
  try { assert.throws(() => decrypt(a), "ciphertext made with another key must not decrypt"); assert.equal(decrypt(encrypt("x")), "x"); }
  finally { if (prev === undefined) delete process.env.ENCRYPTION_KEY; else process.env.ENCRYPTION_KEY = prev; }
  process.env.ENCRYPTION_KEY = "short";
  try { assert.throws(() => encrypt("x"), /32 bytes/); } finally { delete process.env.ENCRYPTION_KEY; }
});

test("secrets: production refuses to run without ENCRYPTION_KEY", () => {
  const env = { NODE_ENV: process.env.NODE_ENV, K: process.env.ENCRYPTION_KEY };
  delete process.env.ENCRYPTION_KEY; process.env.NODE_ENV = "production";
  try { assert.throws(() => encrypt("x"), /required in production/); } finally { process.env.NODE_ENV = env.NODE_ENV; if (env.K) process.env.ENCRYPTION_KEY = env.K; }
});

test("checkout signature: HMAC of order_id|payment_id with the key secret", () => {
  const sig = crypto.createHmac("sha256", "sec").update("order_1|pay_1").digest("hex");
  assert.equal(verifyPaymentSignature("order_1", "pay_1", sig, "sec"), true);
  assert.equal(verifyPaymentSignature("order_1", "pay_2", sig, "sec"), false, "another payment");
  assert.equal(verifyPaymentSignature("order_2", "pay_1", sig, "sec"), false, "another order");
  assert.equal(verifyPaymentSignature("order_1", "pay_1", sig, "other"), false);
  assert.equal(verifyPaymentSignature("order_1", "pay_1", "short", "sec"), false);
  assert.equal(verifyPaymentSignature("order_1", "pay_1", undefined, "sec"), false);
});

test("amounts: rupees to paise without float drift; only sensible payments allowed", () => {
  assert.equal(toPaise(1234.56), 123456);
  assert.equal(toPaise(0.1 + 0.2), 30);
  const head = { label: "Tuition", amount: 50000, paid: 20000 };
  assert.equal(validateOrderRequest(head, 30000), null, "full balance");
  assert.equal(validateOrderRequest(head, 100), null, "partial");
  assert.match(validateOrderRequest(head, 30001), /more than the balance/);
  assert.match(validateOrderRequest(head, 0), /at least/);
  assert.match(validateOrderRequest(head, -5), /at least/);
  assert.match(validateOrderRequest(head, "abc"), /at least/);
  assert.match(validateOrderRequest(head, 10.555), /2 decimal/);
  assert.match(validateOrderRequest({ label: "X", amount: 10, paid: 10 }, 5), /already fully paid/);
  assert.match(validateOrderRequest(undefined, 5), /not found/);
});

test("payment methods map onto the existing payment modes", () => {
  assert.deepEqual(["upi", "card", "netbanking", "wallet", "emi", "paylater"].map(paymentModeFor), ["UPI", "Card", "Bank Transfer", "Other", "Card", "Other"]);
});

// ---- the settle procedure, against an in-memory order store ------------------------------------------
const harness = (over = {}) => {
  const order = { _id: "o1", razorpayOrderId: "order_1", amount: 500, status: "created" };
  const state = { order: { ...order }, recorded: [], captured: [], calls: 0 };
  const deps = {
    claim: async (id, pid, { allowFailed }) => {
      state.calls++;
      const ok = state.order.status === "created" || (allowFailed && state.order.status === "failed");
      if (ok) { state.order.status = "processing"; state.order.paymentId = pid; }
      return ok;
    },
    reload: async () => ({ ...state.order }),
    fetchPayment: async () => ({ id: "pay_1", order_id: "order_1", amount: 50000, status: "captured", method: "upi" }),
    capture: async (id, paise) => { state.captured.push([id, paise]); },
    record: async () => { const p = { _id: `pay${state.recorded.length + 1}`, receiptNumber: "REC-1" }; state.recorded.push(p); return { payment: p }; },
    markPaid: async (id, ref) => { state.order.status = "paid"; state.order.paymentRef = ref; },
    markFailed: async (id, m) => { state.order.status = "failed"; state.order.error = m; },
    release: async () => { state.order.status = "created"; },
    ...over,
  };
  return { settle: makeSettler(deps), state, order };
};

test("settle: a captured payment is recorded once and the order is marked paid", async () => {
  const { settle, state, order } = harness();
  const r = await settle(order, "pay_1");
  assert.equal(r.status, "paid");
  assert.equal(state.recorded.length, 1);
  assert.equal(state.order.status, "paid");
});

test("settle: the browser confirmation and the webhook together (or a webhook retry) record exactly one payment", async () => {
  const { settle, state, order } = harness();
  const results = await Promise.all([settle(order, "pay_1"), settle(order, "pay_1"), settle(order, "pay_1")]);
  assert.equal(state.recorded.length, 1, "never double-recorded");
  assert.equal(results.filter((r) => r.status === "paid").length, 1);
  const again = await settle(order, "pay_1");
  assert.equal(again.status, "already_paid");
  assert.equal(state.recorded.length, 1);
});

test("settle: authorized payments are captured first; unfinished payments release the order for another try", async () => {
  const a = harness({ fetchPayment: async () => ({ id: "pay_1", order_id: "order_1", amount: 50000, status: "authorized", method: "card" }) });
  assert.equal((await a.settle(a.order, "pay_1")).status, "paid");
  assert.deepEqual(a.state.captured, [["pay_1", 50000]]);

  const b = harness({ fetchPayment: async () => ({ id: "pay_1", order_id: "order_1", amount: 50000, status: "failed" }) });
  const rb = await b.settle(b.order, "pay_1");
  assert.equal(rb.status, "not_completed");
  assert.equal(b.state.order.status, "created", "the payer can try again");
  assert.equal(b.state.recorded.length, 0);
});

test("settle: a payment for another order, or for a different amount, is never recorded", async () => {
  const wrongOrder = harness({ fetchPayment: async () => ({ id: "pay_9", order_id: "order_OTHER", amount: 50000, status: "captured" }) });
  assert.equal((await wrongOrder.settle(wrongOrder.order, "pay_9")).status, "failed");
  assert.equal(wrongOrder.state.recorded.length, 0);
  const wrongAmount = harness({ fetchPayment: async () => ({ id: "pay_1", order_id: "order_1", amount: 100, status: "captured" }) });
  const r = await wrongAmount.settle(wrongAmount.order, "pay_1");
  assert.equal(r.status, "failed");
  assert.match(r.error, /amount/);
  assert.equal(wrongAmount.state.recorded.length, 0);
});

test("settle: if recording fails the order is flagged failed (money taken, nothing lost) and an admin retry can finish it", async () => {
  let boom = true;
  const h = harness({});
  const original = h.state;
  const settleFlaky = makeSettler({
    claim: async (id, pid, { allowFailed }) => { const ok = original.order.status === "created" || (allowFailed && original.order.status === "failed"); if (ok) { original.order.status = "processing"; original.order.paymentId = pid; } return ok; },
    reload: async () => ({ ...original.order }),
    fetchPayment: async () => ({ id: "pay_1", order_id: "order_1", amount: 50000, status: "captured", method: "upi" }),
    capture: async () => {},
    record: async () => { if (boom) throw new Error("The fee item no longer exists on the student's account."); original.recorded.push({ _id: "p" }); return { payment: { _id: "p" } }; },
    markPaid: async () => { original.order.status = "paid"; },
    markFailed: async (id, m) => { original.order.status = "failed"; original.order.error = m; },
    release: async () => { original.order.status = "created"; },
  });
  const r1 = await settleFlaky(h.order, "pay_1");
  assert.equal(r1.status, "failed");
  assert.equal(original.order.status, "failed");
  assert.match(original.order.error, /no longer exists/);
  assert.equal((await settleFlaky(h.order, "pay_1")).status, "not_payable", "a webhook retry must not re-run a failed order on its own");
  boom = false;
  assert.equal((await settleFlaky(h.order, "pay_1", { allowFailed: true })).status, "paid", "admin retry");
  assert.equal(original.recorded.length, 1);
});
