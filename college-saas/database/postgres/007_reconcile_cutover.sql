-- Run before opening PostgreSQL for writes. These read-only checks return discrepancies.
WITH archived_payments AS (
  SELECT tenant_id, COUNT(*) AS entries, SUM((payload->>'amount')::numeric) AS amount
  FROM historical_import_records WHERE source_model = 'Payment' GROUP BY tenant_id
), imported_payments AS (
  SELECT "tenantId" AS tenant_id, COUNT(*) AS entries, SUM(amount) AS amount FROM payments GROUP BY "tenantId"
)
SELECT COALESCE(a.tenant_id, p.tenant_id) AS tenant_id,
       a.entries AS archived_entries, p.entries AS postgres_entries,
       a.amount AS archived_amount, p.amount AS postgres_amount
FROM archived_payments a FULL JOIN imported_payments p USING (tenant_id)
WHERE a.entries IS DISTINCT FROM p.entries OR round(a.amount, 2) IS DISTINCT FROM p.amount;

WITH item_totals AS (
  SELECT "tenantId", "accountId", SUM(amount) AS total, SUM(paid) AS paid
  FROM fee_account_heads GROUP BY "tenantId", "accountId"
)
SELECT a."tenantId", a.id, a."totalAmount", a."paidAmount", COALESCE(rollup.total, 0) AS head_total, COALESCE(rollup.paid, 0) AS head_paid
FROM student_fee_accounts a
LEFT JOIN item_totals rollup ON rollup."tenantId" = a."tenantId" AND rollup."accountId" = a.id
WHERE a."totalAmount" <> COALESCE(rollup.total, 0) OR a."paidAmount" <> COALESCE(rollup.paid, 0);

SELECT p."tenantId", p.id AS payment_id, p."receiptNumber"
FROM payments p
JOIN student_fee_accounts a ON a.id = p."accountId" AND a."tenantId" = p."tenantId"
JOIN fee_account_heads h ON h.id = p."headId" AND h."tenantId" = p."tenantId"
WHERE p."studentId" <> a."studentId" OR p."accountId" <> h."accountId";

SELECT o."tenantId", o.id AS order_id, o."razorpayOrderId", o.status
FROM online_orders o
LEFT JOIN payments p ON p.id = o."paymentRefId" AND p."tenantId" = o."tenantId"
WHERE (o.status = 'paid' AND p.id IS NULL)
   OR (p.id IS NOT NULL AND (p."accountId" <> o."accountId" OR p."studentId" <> o."studentId" OR p.amount <> o.amount));
