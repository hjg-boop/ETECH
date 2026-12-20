'use strict';
const crypto = require('crypto');
const CATEGORIES = new Set(['college', 'hostel', 'transport', 'other']);
const PAYMENT_MODES = new Set(['Cash', 'Card', 'UPI', 'Bank Transfer', 'Cheque', 'Other']);
const money = (value, { allowZero = true } = {}) => {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0 || (!allowZero && n === 0)) throw new Error(allowZero ? 'Invalid amount' : 'Amount must be greater than zero');
  return Math.round((n + Number.EPSILON) * 100) / 100;
};
const validateCategory = (category) => {
  if (!CATEGORIES.has(category)) throw new Error('Invalid fee category');
  return category;
};
const validatePaymentMode = (mode) => {
  if (!PAYMENT_MODES.has(mode)) throw new Error('Invalid payment mode');
  return mode;
};
const id = () => crypto.randomBytes(12).toString('hex');
const receiptNumber = (date = new Date()) => `RCPT-${date.getFullYear()}-${crypto.randomBytes(5).toString('hex').toUpperCase()}`;
const number = (v) => v === null || v === undefined ? null : Number(v);
const summarizeAccount = (account) => {
  const totalAmount = number(account.totalAmount) || 0;
  const paidAmount = number(account.paidAmount) || 0;
  const {accountFunding,headAllocation}=require('./scholarshipAllocation');
  return { ...account, totalAmount, paidAmount, ...accountFunding(account), heads: headAllocation(account).map(h => ({ ...h, _id: h.id || h._id, amount: number(h.amount), paid: number(h.paid) })) };
};
module.exports = { CATEGORIES, PAYMENT_MODES, money, validateCategory, validatePaymentMode, id, receiptNumber, number, summarizeAccount };
