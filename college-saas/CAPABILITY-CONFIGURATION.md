# Configure the new and provider-backed capabilities

## Deploy database changes

The new campus operations, GST sales register, LMS quiz and exam review tables are introduced by migrations `202612120001` through `202612120006` under `backend/prisma/migrations`. Back up staging first, deploy the code, then run `cd backend && npm run db:migrate:deploy`. Do not run this against production until the staging migration and a restore have been checked.

## Optional aggregate AI reports

Set `OPENAI_API_KEY` and `OPENAI_MODEL` in the backend service environment. Keep the key on the backend only. The report request sends aggregate student counts, fee totals, mark average/count and attendance session counts; it does not include student names, roll numbers, IDs or answer records. The report is decision support and should be reviewed by staff. Provider usage may be billed.

## WhatsApp delivery

The existing messaging screen supports a Twilio-backed test message. Configure `SMS_PROVIDER=twilio`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, and `TWILIO_WHATSAPP_FROM` in the backend environment. Set the sender to the WhatsApp-enabled sender configured in the Twilio account. Ensure the account's WhatsApp Business sender/template approval and the college's required consent/recipient setup are complete, then send a test from Admin → Alerts & Messaging. Never put provider secrets in the frontend or commit them to Git.

## RFID reader integration

Register an RFID device in Admin → Campus tools → Devices and securely copy its one-time token to the hardware adapter. The adapter posts JSON to `/api/campus-modules/devices/ingest` with `deviceCode`, a unique `externalId`, the student's roll number as `identifier`, and `eventType`. For `bus_boarding`, only active students with `usesCollegeBus=true` are matched. Events are deduplicated and logged. A physical reader/vendor driver must be connected and verified. The current endpoint does not mark a class attendance session automatically.

## Mobile installation

The frontend currently includes an installable Progressive Web App manifest and service worker for supported browsers. Users can install the website from the browser's install/add-to-home-screen action. There are no signed Android/iOS store packages in this source update; native packages require a Capacitor or equivalent wrapper, platform SDKs, signing credentials, and device/store review.

## Compliance limits

The GST module is a working sales register and CSV export. Verify tax treatment and invoice content with a qualified accountant. The feature does not submit invoices to an Invoice Registration Portal, generate IRNs, keep a statutory double-entry ledger, or file GST returns. No facial identification, biometric template collection, camera/microphone proctoring, or automated misconduct decisions are implemented.
