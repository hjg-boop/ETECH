# ETECH — Phase 4 historical attendance import release
Scope: continuation of the verified route audit, student service eligibility and attendance day-flow phases. No production deployment or Git push.

## Delivered
- Admin → Students & studies → Import past attendance. Download CSV or Excel templates; import detailed past period records or per-student, subject and term opening balances. English and Telugu screen labels.
- Preview validates current enrollment, subject mapping, roll numbers (leading zeros preserved), dates, periods, duplicate rows, counts, overlapping records and formulas. Rejected-row CSV with reasons; all-or-nothing commit; 5 MB and 5,000 data rows limit.
- Imported sessions retain explicit source, batch, importer and date. Duplicate re-upload and concurrent commits do not duplicate data. Live replacement requires explicit consent, includes all recorded students, and disallows recent live sessions, late-arrival history and excused leave.
- Undo removes only records from the selected batch or restores the earlier live session and its owner, with revision and record-content checks. Preview, commit and undo are audit-logged. Only the college admin has access.
- Totals combine detailed attendance and opening balances, with overlap checks when importing or marking attendance and defensive calculation safeguards. No artificial date-level records for summary totals; date-filtered reports include only fully contained dated opening balances. All-term shortage export includes undated opening balances. Student/parent summaries show historical provenance; faculty/HOD/report calculations use combined totals.
- No parent messages, fee or wallet changes triggered by import. Opening balance imports cannot be overwritten by normal attendance; undo the batch first if legitimate corrections are required.

## Database
New additive migration: `202612190007_attendance_import` (65 migrations total).
- AttendanceImportBatch: tenant-scoped preview, fingerprint, status, audit provenance, undo snapshot.
- AttendanceOpeningBalance: tenant/student/subject/term unique aggregate and coverage range, counts protected by database check constraint.
- AttendanceSession: nullable importBatchId, importedById, importedAt; old sessions retain source live and original data. Compound tenant foreign keys protect the new references.

## Verification
| Command/check | Result |
|---|---|
| Backend prisma validate, prisma generate, prisma migrate deploy | PASS; 65 migrations on disposable PostgreSQL |
| Backend npm test | PASS; 126 tests |
| CONFIRM_DISPOSABLE_POSTGRES=YES NODE_ENV=test node --test --test-concurrency=1 tests/postgres/*.integration.js | PASS; 25 real PostgreSQL integration tests |
| Frontend npm test | PASS; six scripts |
| Frontend npm run build | PASS; entry 364,439 bytes + 215-byte theme, under 500 KB |
| Populated migration 64 → 65 | PASS; legacy attendance JSON, source and owner preserved; nullable import fields remain null |
| Chromium real API admin import preview, commit, undo | PASS; 13 HTTP responses all 200; no route or page errors |

Added attendanceBalance.test.js and attendance-import.integration.js. The real PostgreSQL import test covers two tenants, preview no writes, rejected rows, detailed and aggregate CSV, Excel text roll, repeated and concurrent requests, live replacement/restore, stale preview, edit-blocked undo, combined student and parent totals, HOD endpoint, shortage CSV, 5,000-row commit/undo and 5,001-row rejection, no simulated parent alerts. Browser harness SIDEBAR_IMPORT_ONLY=1 verifies the actual upload-to-undo flow. First integration run found a concurrent unique-key conflict; the full transaction retry fixed it, and the full suite then passed.

## Remaining risks and limitations (priority order)
1. Apply migration in staging first and back up PostgreSQL/private storage. Preserve additive tables on application rollback; if rolling back an import use its undo action, not direct database deletion. Production Vercel/Render, Razorpay, email, SMS/WhatsApp, object storage, RFID, real devices and managed backup restore remain unverified.
2. Excel/CSV uploads are bounded and run through existing spreadsheet validation. Only admins can import; optional principal/exam-cell grants were intentionally not enabled. Preview data expires for commit after 24 hours but remains stored; review retention and privacy before production.
3. To prevent misattribution, imports require current enrollment. Prior promoted terms cannot be imported unless an authoritative historical roster is added. An undated opening balance covers dates through its cutoff (default yesterday); no invented daily data. Partial or undated aggregates are excluded from bounded date-window statistics. Verify accurate date ranges before import.
4. UI labels have Telugu translations, but validation reasons and server messages may remain English. The real browser test covers the admin flow in Chromium, not all devices and languages.
5. Phases 5–7 remain pending: consolidated staff My Profile, provider adapters and cross-ERP onboarding, then remaining UI/localization/white-label and documentation. No claim that these phases are complete.
