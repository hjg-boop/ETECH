# ETECH — Phase 3 attendance day-flow release
**Scope:** continuation of the verified Phase 1 route and Phase 2 student-service releases. No production deployment or Git push.

## Delivered
- Period N prefill from the same class/date's earlier periods; saved marks take precedence, prior-period status shown, stale/other-teacher overwrite protection.
- Tenant policies: flag without rewriting, convert after cutoff, or approve/reject by earlier period teacher; auditable conversion and reversal without changing original session owner.
- Daily status, distinct student-day counts and subject attendance percentages for student, parent, faculty, HOD; day columns in shortage report. Late = attended; excused does not count as held.
- One consolidated absence notice per recipient/day after IST cutoff. Consent, deduplication, corrections for later attendance through next day, separate correction template, and no false accepted status for console simulations. RFID does not infer absences; approved leave remains excused.
- New migration `202612190006_attendance_day_flow`: additive source column, AttendanceLateEvent and AttendanceDayNotice tables with tenant scopes. Updated env examples, deployment and Telugu setup docs.
- Tests: attendanceDay.test.js (day counts, IST cutoff); attendance-day.integration.js (two colleges, approval isolation, ownership, flag/auto/reversal and parent alert deduplication/correction); real API Chromium attendance subset.

## Verification
| Command / check | Result |
|---|---|
| Backend `npx prisma validate`, `npx prisma generate`, `npx prisma migrate deploy` | PASS; 64 migrations on disposable PostgreSQL |
| Backend `npm test` | PASS; 125 tests |
| Backend `CONFIRM_DISPOSABLE_POSTGRES=YES NODE_ENV=test node --test --test-concurrency=1 tests/postgres/*.integration.js` | PASS; 24 tests on disposable PostgreSQL |
| Frontend `npm test`; `npm run build` | PASS; six scripts, entry 359,198 B + 215 B theme, below 500 KB |
| Populated 63-to-64 migration fixture | PASS; earlier attendance JSON and markedById unchanged |
| Chromium with real test API, six role pages; `SIDEBAR_ATTENDANCE_ONLY=1 SIDEBAR_ROLES=faculty,student,parent,hod,admin,platform_admin npm run test:sidebar` | PASS on repeat; 6 pages, 51 API responses all HTTP 200, zero issues. Prior period prefill, save, day summary and cutoff setting persistence/audit. One intermediate run timed out on parent page; final rerun passed. Synthetic cookies, not a hosted login or real devices. |

## Rollout and remaining risks, in priority order
1. Back up database and storage, apply pending additive migration in staging before app updates. Retain new tables on application rollback. Turn off parent alerts for the cutover day to avoid duplicate notices from the old immediate-alert sender.
2. Configure approved daily absence/correction templates and actual cutoff after final class. Live SMS/WhatsApp, provider delivery callbacks, Razorpay, email, storage, managed backup restore, Render/Vercel and real phones/RFID remain unverified. Delivery failures/uncertain sends need review; no blind retries.
3. Absence status reflects only recorded periods. Corrections are automatic only on the same or next day; review older fixes manually. The earlier period owner approves; legacy admin-owned sessions require an audited correction workflow rather than teacher takeover.
4. Historical attendance imports/opening balances, staff My Profile, new gateways/ERP import, remaining Telugu/table/reseller polish are **pending Phases 4–7**, in order. See PROGRESS.md. No claim that these are completed.
