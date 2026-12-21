# ETECH campus growth release — 21 December 2026

## Existing-feature audit and release boundary

The baseline is the existing PostgreSQL ERP with 69 migrations, including the earlier responsive UI change set. This release extends, rather than replaces, the existing records, permission grants, private uploads, audit log, wallet, event registrations, student lifecycle and placement outcomes.

| Area | Baseline found in source | This release / remaining boundary |
| --- | --- | --- |
| Admissions | Enquiries, application status, admission/enrolment pipeline | Counsellor assignment and due follow-ups, pipeline counts, existing enquiry record remains source of truth. |
| Accreditation | Existing campus metrics and reports | NAAC/NBA/other evidence PDF register, criterion/year, submit and second-admin review. Not an official submission or automatic accreditation certification. |
| College/group dashboard | Reports, partner tenant management | Live college aggregates, opt-in partner group overview; each college retains its own tenant/login and can revoke sharing. No unrestricted group-wide student access. |
| Student success | Student Success Radar and performance indicators | Linked existing risk radar; it is a rules-based indicator, not a validated dropout-prediction ML model. |
| Finance | Fee records, scholarships, installments, budget and expenses | Command-centre fee totals and approved budgets, scholarship application review, existing received scholarship credits included in no-dues checks. Scholarship payment/disbursement remains in the existing fee workflow. |
| Placement & internships | Placement companies, training, verified outcomes | Student internship dates and description, verification, portfolio with existing verified certificates and career outcomes. Full internship timesheets/employer evaluation not implemented. |
| Transport | Existing GPS/driver and parent transport view | Parent sees latest recorded boarding for linked student, where available. Real route ETA, hardware and push delivery are not verified or implemented as a new ETA service. |
| Campus wallet | Existing canteen prepaid ledger and parent controls | Printing and other service charges, existing library fine wallet payment, atomic integer-paise debits, daily limits, replay protection. Paid charge refund/printing hardware and automatic print quotas are not implemented; do not enable service billing without an operational refund policy. |
| Student clubs/events | Existing events and registration | Club membership, rotateable single-use event QR codes, organiser check-in, participation PDF. Camera integration can use a scanner that enters the code; no new camera scanning package. |
| Medical centre | No complete clinical workflow | Clinic appointment logistics only; no clinical notes, diagnosis, prescription, emergency routing or health-record claims. |
| Timetable | Existing timetable drafts and conflict validation | Deterministic proposal from existing class/subject/faculty assignments; preview, manual review and existing publishing workflow. This is not AI optimisation or guaranteed feasible scheduling. |
| Faculty | Existing teaching records | Subject-qualified free substitute allocation, date-specific teacher/student notices, published period counts. Substitute attendance permissions and formal performance scores remain separate. |
| Exams | Existing seating/invigilation manual records | Capacity-based seat and invigilator preview, confirmation, conflict checks; does not overwrite pre-existing allocations. Conservatively excludes staff or rooms assigned on the same exam date, not time-slot optimisation. |
| Alumni | Existing student alumni lifecycle and placement outcomes | Alumni registration request/review for eligible accounts. Alumni public signup, donations and an independent alumni directory/payment portal remain pending. |
| Purchase and maintenance | Purchase orders, assets and preventive maintenance plans | Tenant vendor register and order counts matched by registered supplier name, summary of overdue maintenance. Existing maintenance screen retained. |
| No-dues | Existing fee accounts, library and hostel | Review and point-in-time PDF with fee (net received scholarship), loans, fines, campus charges, hostel allocation checks. Requires at least one fee account; not a waiver or proof of other offline obligations. |
| Scheduled reports | Existing reports and provider layer | Verified admin can enable daily aggregate email; includes outstanding follow-ups, maintenance and clearance counts. Scheduler records sent only on provider acceptance, else skipped/failed. Requires configured Resend and running server; no delivery/open confirmation, crash retry or live provider check. |

## Models and migration

Additive migration `202612210001_campus_growth` is the 70th migration. The new tables are CampusDevelopment, CampusEvidence, CampusClub, CampusClubMember, CampusVendor, CampusSubstitution, CampusServiceCharge, CampusClinicVisit and CampusReportSchedule. New nullable check-in fields on existing event registrations and opt-in tenant reporting fields retain all previous rows. The reporting flag defaults to false. No prior migration was rewritten.

All new college routes use the existing tenant resolver and signed tenant claim, individual role/workspace grants, support-mode exclusion and no-store responses. Existing wallet ledger, daily limits and serializable retry helpers are reused. Sensitive check-in hashes are excluded from exports and revoked on student anonymisation; new clinical appointment and club membership rows are removed on anonymisation. New evidence PDFs use the same size/type validation and short-lived signed private file link. Browser session cookie, CSRF and token revocation configuration are unchanged.

## How to use

- Administrator: **College Command Centre**. Each tab links to the existing domain workflows where applicable.
- Student: **My portfolio & requests**. A verified no-dues request yields a PDF if all checks still pass. Canteen wallet top-up continues to use the existing college payment configuration.
- Faculty and HOD: **Substitute timetable**. Accountant: **Campus charges**. Assigned admissions, placement and examination staff get their respective growth workspace links, not access to every tab.
- Parent: linked child's transport card shows the recorded boarding time. Group partner: explicitly opted-in college aggregates appear in its existing dashboard.
- Administrators can register vendors and manage evidence, clubs, appointments, QR check-in, clearance reviews and exam previews. Existing plan feature checks still govern campusTools operations.
- To enable daily reports: verify the admin email, configure the existing production Resend provider and select the first send time. The existing settings remain private to the server. Check status in the Command Centre.

## Deployment

This is a cumulative patch including the immediately previous complete-responsive-UI patch and new growth changes; use the code state **before** that responsive patch as the base. Do not force apply over a different branch or an already partially applied patch. Run `git apply --check` first. No dependency additions or production environment files are included.

Take verified PostgreSQL and object-storage backups and test on a staging copy. Deploy backend with `npm ci --include=dev && npm run db:generate && npm run db:migrate:deploy`, then `npm start`. Check `/api/health` expected/applied 70, current=true and new route/schema revisions. Deploy the matching frontend after the backend is ready. Never use `prisma db push` or migration reset against production. Revert release code only alongside a compatible frontend contract; retain additive DB tables and do not drop data as a rollback. If necessary restore verified backups to a separate staging database and plan a forward fix.

## Verification

- `npm run db:validate`, `npm run db:generate`: passed.
- `prisma migrate deploy`: all 70 migrations successfully applied in a clean disposable PostgreSQL database.
- Populated 69-to-70 upgrade: passed on synthetic existing tenant, event and event registration, preserving those rows and ensuring new sharing default and check-in fields are safe.
- `npm test` backend: 135 tests, 132 pass, 3 skipped (including dedicated DB test without its disposable-DB flag), 0 failures.
- `CONFIRM_DISPOSABLE_POSTGRES=YES node --test tests/postgres/campusGrowth.test.js` against migrated disposable database: 10/10 passed. Covers grants, two-tenant group consents, evidence upload/independent review, CRM, own portfolio/clearance and PDF, clubs and QR replay, vendor and clinic, charge/ledger duplicate submission and fine settlement, substitute/timetable/exam allocation.
- Existing `*.integration.js` suite: 27 passed, two bearer-token fixture tests initially returned 401 when NODE_ENV was not set to test; both passed when rerun on a clean disposable database with NODE_ENV=test (2/2). No application auth bypass or test weakening was used.
- Frontend `npm test` (9 scripts): passed, including sidebar priorities, table actions, Telugu checks, API availability.
- `npm run build`: passed. Main entry 494,513 bytes plus 215-byte initial theme (494,728 bytes combined), below 500,000.
- `node scripts/audit-api-routes.js --write-contract --check`: passed after updating route/schema manifest. Literal route audit has no unmatched literal API calls; computed routes are covered in part by the API tests, not proven exhaustive.
- Added `SIDEBAR_GROWTH_ONLY=1` to the real-API browser smoke script (local built frontend and disposable database required). It could not run here because /usr/lib/chromium/chromium was missing. Real mobile/desktop rendering and complete Telugu translation of every new dynamic message are unverified; new labels and responsive classes were added. No assumption that existing page regressions are impossible.

No production database, secrets or provider accounts were accessed; Render/Vercel, Razorpay live, Resend, SMS/WhatsApp, private cloud storage, hardware, actual phones, payment refund operations and a production backup restore still need staging/live verification. Use test accounts and two colleges. Do not advertise incomplete optional workflows as fully delivered.
