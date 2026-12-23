# Applying the ETECH campus tools patch

Extract this ZIP into the root of the latest `ETECH` checkout and allow the files under `college-saas/` to merge/overwrite. This is a changed-files overlay, not a replacement copy of the full repository.

## Included

- College budget drafts, approval and expense tracking.
- Canteen menu, stock, counter orders and order status.
- Student self-ordering, upcoming event registration and feedback surveys.
- Inventory register, low-stock alerts and purchase order approve/receive steps.
- Basic income/expense cashbook with reconciliation status.
- Class-matched digital course resources, interactive auto-graded MCQ quizzes and enquiry follow-up scheduling.
- Tenant-isolated RFID event ingestion with one-time device tokens and roll-number matching for bus users.
- Optional OpenAI aggregate reports (backend credentials required) and transparent exam tab-leave review events.
- GST sales invoice drafts, tax summary totals and issued-register CSV export. This is not statutory accounting or GST return filing.
- Prior student hostel/bus fee sync, fee balance colors, dashboard placement, promotion styling and pricing updates.
- Capability audit and database migration.

## Deployment

The backend deployment should run its normal Prisma migration command: `npm run db:migrate:deploy`. For a local manual migration, run it from `college-saas/backend` after configuring `DATABASE_URL` and taking a database backup.

The new `campusTools` feature is enabled for Enterprise plans. Device event ingestion endpoint: `POST /api/campus-modules/devices/ingest`. A registered device's raw bearer token is shown once. Its adapter sends a unique event ID, the device code, and a non-biometric card/student code.

Migrations `202612120001` through `202612120006` are included. All new records are tenant-scoped. Run and verify them on staging before production. Configure optional `OPENAI_API_KEY` and `OPENAI_MODEL` only on the backend. Twilio WhatsApp still requires the college's configured sender, approved account/templates, and credentials; use Admin → Alerts & Messaging to send a test.

Face identification and biometric-template collection are intentionally excluded. Exam browser events are review signals only; they do not detect cheating or change marks. RFID requires a real reader/vendor adapter; it maps bus scans to active bus users but does not itself mark class attendance. Canteen orders are paid at collection. GST is a sales register only; no IRP/IRN, statutory books or returns are submitted. The web app remains a PWA; signed native Android/iOS packages and app-store publication are not included. See `college-saas/docs/setup/CAPABILITY-CONFIGURATION.md` for setup and scope.
