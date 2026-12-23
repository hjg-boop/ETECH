# ETECH cashless canteen release report

## Scope

Built on the available ETECH source snapshot. No GitHub push or hosted deployment was performed.

- Added a tenant-scoped prepaid wallet and append-only paise ledger, with a PostgreSQL trigger that locks and updates the balance and prevents negative balances. Wallet adjustments require a reason and an idempotency key.
- Added Razorpay top-up creation, signed confirmation and raw-body webhook verification, captured-payment checks, deduplication, source refunds, failed-refund restoration, dispute freezing, reconciliation and PDF receipts. Test-mode credits are disabled unless explicitly enabled on an isolated staging server.
- Extended existing menu and orders with stock checks, serving windows, categories, dietary tags, images, preorder caps, pickup codes/QR, status transitions, cancellations and refunds. Legacy open orders receive pickup codes.
- Added the delegated Canteen Staff workspace, touch-friendly counter and board, signed ID QR and authenticated RFID lookup, cash/UPI records, staff sales, closing settlements and optional payroll export.
- Added consent-gated parent alert queue, parent limits and category controls, reports and CSV/PDF exports, wizard checks, shared mobile CSS and English/Telugu UI labels.
- Added five migrations under backend/prisma/migrations, models for settings, wallets, ledger, top-ups, slots, settlements, stock changes, card tags and notification jobs. Extended existing canteen models and workspace enum. The first migration maps legacy counter modes and completed status. The open-order backfill preserves status.

## Verification

- Prisma 6.19.3 validate and generate passed.
- Applied all migrations to a fresh local PostgreSQL database and applied the new migrations to an existing local test database using prisma migrate deploy.
- npm test in backend with both CANTEEN_TEST_DATABASE_URL and SECURITY_TEST_DATABASE_URL set to disposable local PostgreSQL passed 115 tests, zero skipped.
- The new PostgreSQL test exercises two tenants, role restrictions, wallet and RFID isolation, concurrent balance and stock races, repeated order submission, parent limits, cancellation, refund, signed webhook replay, failed source refund restoration, dispute freezing and ledger invariants. Provider responses are mocked or synthetic.
- Frontend npm test and npm run build passed. Main output was about 422 KB before gzip. Vite still reports some ineffective dynamic imports in existing shared modules.

## Deployment and compatibility

Read docs/modules/CANTEEN-WALLET-GUIDE.md and TELUGU-SETUP.md. Back up the database and run prisma migrate deploy before starting the new backend. Generate Prisma Client in the build. Wallet and staff deductions default to off. Legacy order creation now requires a request key; new wallet orders use /api/canteen. Legacy open orders are mapped to the new board. The new staff workspace uses the existing staff login and grants system.

## Unverified and remaining risks

1. Live Razorpay checkout, refund, dispute and webhook delivery, real SMS/WhatsApp, actual RFID hardware, camera scanning and hosted Vercel/Render deployment were not tested. Verify in an isolated staging environment first. Never enable test credits against live balances.
2. Unknown gateway order/refund outcomes require provider reconciliation. Disputed wallets require manual review. Cash/UPI returns are handled outside the wallet. Confirm operational refund and settlement policies before launch.
3. The notification queue records provider acceptance; final delivery tracking uses the existing messaging records. Worker crashes after provider acceptance can cause duplicate notifications. Configure consent, approved templates and provider callbacks.
4. UI labels have Telugu translations; server error messages and some provider-generated text remain English. Browser/device layout and accessibility were not manually verified.
5. Ledger retention and restrictive foreign keys require a reviewed tenant deletion/privacy process. Backups and restore were not tested for this release. Existing schema drift outside this module may require separate review before future migrate dev operations.
