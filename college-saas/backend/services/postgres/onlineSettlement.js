'use strict';
const prisma = require('../db/prisma');
const { newId } = require('../db/id');
const rzp = require('../../utils/razorpay');
const { makeSettler, paymentModeFor } = require('../onlinePayments');
const { money, receiptNumber, number } = require('../fees/feeRules');

class SettlementError extends Error {}

// Records the ledger entry AND marks the order paid in ONE serializable
// transaction, so a crash can never leave "money recorded, order still open"
// (which a retry would then record a second time).
async function recordOnlinePayment(tenantId, order, gp, client = prisma) {
  return client.$transaction(async tx => {
    const head = await tx.feeAccountHead.findFirst({ where: { tenantId, accountId: order.accountId, id: order.headId } });
    if (!head) throw new SettlementError("The fee item no longer exists on the student's account.");
    const amount = money(number(order.amount), { allowZero: false });
    const outstanding = number(head.amount) - number(head.paid);
    if (amount > outstanding + 1e-9) throw new SettlementError('The fee was already paid another way; this payment needs a refund or manual review.');
    const changed = await tx.feeAccountHead.updateMany({ where: { tenantId, id: head.id, paid: { lte: money(number(head.amount) - amount) } }, data: { paid: { increment: amount } } });
    if (!changed.count) throw new SettlementError('The fee balance changed while recording; retry from the admin screen.');
    const payment = await tx.payment.create({ data: {
      id: newId(), tenantId, studentId: order.studentId, accountId: order.accountId, headId: head.id, category: head.category,
      feeHeadLabel: head.label, feeAmount: head.amount, balanceAfter: money(outstanding - amount), amount,
      paymentMode: paymentModeFor(gp.method), transactionId: gp.id, receiptNumber: receiptNumber(),
      academicYear: (await tx.studentFeeAccount.findFirst({ where: { tenantId, id: order.accountId }, select: { academicYear: true } })).academicYear,
      collectedById: order.paidById,
    } });
    if (!head.label.startsWith('Late fine:')) {
      let applied = amount;
      const installments = await tx.feeInstallment.findMany({ where: { tenantId, accountId: order.accountId }, orderBy: { sequence: 'asc' } });
      for (const installment of installments) {
        const due = Math.max(0, number(installment.amount) - number(installment.paidAmount));
        const portion = Math.min(applied, due);
        if (portion > 0) {
          await tx.feeInstallment.update({ where: { tenantId_id: { tenantId, id: installment.id } }, data: { paidAmount: money(number(installment.paidAmount) + portion) } });
          applied = money(applied - portion);
        }
        if (applied <= 0) break;
      }
    }
    const rows = await tx.feeAccountHead.findMany({ where: { tenantId, accountId: order.accountId }, select: { amount: true, paid: true } });
    await tx.studentFeeAccount.update({ where: { tenantId_id: { tenantId, id: order.accountId } }, data: {
      totalAmount: money(rows.reduce((n, h) => n + Number(h.amount), 0)), paidAmount: money(rows.reduce((n, h) => n + Number(h.paid), 0)) } });
    await tx.onlineOrder.update({ where: { tenantId_id: { tenantId, id: order.id } }, data: { status: 'paid', paymentRefId: payment.id, error: null } });
    return payment;
  }, { isolationLevel: 'Serializable' });
}

// order: a Prisma OnlineOrder row. Returns { status, payment?, error? } (see makeSettler).
function settleOrder(tenantId, creds, order, paymentId, opts, client = prisma) {
  const asLegacy = o => o && { ...o, _id: o.id, amount: number(o.amount) };
  const settler = makeSettler({
    claim: async (id, pid, { allowFailed }) => (await client.onlineOrder.updateMany({
      where: { tenantId, id, status: { in: allowFailed ? ['created', 'failed'] : ['created'] } },
      data: { status: 'processing', paymentId: pid, error: null } })).count === 1,
    reload: async id => asLegacy(await client.onlineOrder.findFirst({ where: { tenantId, id } })),
    fetchPayment: pid => rzp.callWith(creds, 'GET', `/payments/${encodeURIComponent(pid)}`),
    capture: (pid, paise) => rzp.callWith(creds, 'POST', `/payments/${encodeURIComponent(pid)}/capture`, { amount: paise, currency: 'INR' }),
    record: async (o, gp) => { const p = await recordOnlinePayment(tenantId, { ...order, amount: o.amount }, gp, client); return { payment: { ...p, _id: p.id } }; },
    markPaid: async () => {}, // already committed atomically inside record()
    markFailed: (id, message) => client.onlineOrder.updateMany({ where: { tenantId, id }, data: { status: 'failed', error: String(message).slice(0, 300) } }),
    release: id => client.onlineOrder.updateMany({ where: { tenantId, id }, data: { status: 'created' } }),
  });
  return settler(asLegacy(order), paymentId, opts);
}
module.exports = { settleOrder, recordOnlinePayment, SettlementError };
