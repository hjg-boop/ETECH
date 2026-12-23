# Feature delivery and production setup

This update adds fee relief, student/parent workflows, accreditation indicators,
and device/webhook adapters to the existing Campus Cloud application.

## Included workflows

- Scholarship award, received amount, and pending balance tracking per academic-year fee account.
- Two- or three-part fee installment plans, FIFO installment allocation for counter and online payments, and capped per-day late fines.
- Fee concession requests that leave the account unchanged until an authorized principal/admin approves or rejects them; decisions are audited.
- Digital course material links (PDF/file, video, reading) and interactive quizzes were already available in Campus Tools and Student Courses.
- Student leave application, linked-parent confirmation, assigned faculty/HOD/admin review, and excused attendance on scheduled class sessions.
- Parent-teacher meeting bookings with conflict checking and a reminder endpoint.
- Assigned mentor check-ins with notes, risk level, and follow-up date.
- English/Telugu toggle for the shared dashboard navigation and common labels. Page-specific module text is not yet comprehensively translated.
- Twilio-signed inbound WhatsApp notice publishing with a per-college sender allowlist.
- NAAC/NBA evidence indicators sourced from current college records. This is not an official accreditation score or submission.
- Inventory/purchase, visitor passes, and existing operations modules were already available. Parent-OTP student out-pass and reception exit/return tracking are added here.
- Rule-based, tenant-scoped operations assistant for recorded absences today and fee balances.
- Device adapter for RFID / attendance codes / biometric gateways that locally match a person and send only a student roll/code. Biometric images/templates are not accepted or stored.

## Production configuration and limits

1. Deploy the backend and frontend code, then run `npm run db:migrate:deploy` from `college-saas/backend` against the production PostgreSQL database. The migration is additive.
2. For SMS/WhatsApp delivery, configure the existing Twilio credentials, sender IDs, approved templates, and (for WhatsApp inbound notices) `TWILIO_AUTH_TOKEN` on Render.
3. In Admin → Alerts & Messaging, add each authorized WhatsApp sender in international format. Configure the Twilio inbound webhook as `https://<api-host>/api/messaging/whatsapp/inbound?tenant=<college-slug>`.
4. PTM reminder delivery is exposed as `POST /api/student-life/ptm/reminders` (admin token); schedule it as a Render cron job if automatic reminders are needed. The page also supports a manual preview/send.
5. A biometric/RFID adapter must be supplied by the device vendor or college IT. The portal provides token-authenticated ingestion, but it cannot configure physical hardware or certify the vendor protocol itself.
6. Telugu/English switching currently covers the shared shell/navigation and common items; untranslated feature-specific text remains in English.
7. AI assistant queries currently use deterministic database queries rather than a general language model. They are scoped to recorded attendance and fee balance intents and show data coverage.

## Validation

- Prisma schema validated and Prisma Client generated using a placeholder PostgreSQL URL; no production database was contacted.
- Frontend production build completed. Vite reports the existing large JavaScript bundle warning.
- Touched backend files passed Node syntax checks; `git diff --check` passed.
- No external Twilio webhook delivery, live SMS, real device, production migration, or end-to-end workflow was exercised in this workspace.
