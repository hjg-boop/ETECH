# College ERP release and verification

## Workflow overview

| Area | Implemented workflow |
| --- | --- |
| Exam registration | Examination Cell opens and closes a deadline and views the roster. Active students can register once for an eligible exam. Seating retains its existing allocation workflow. |
| Revaluation | Students request a review of published semester marks. Exam staff record an outcome. A revised score becomes a draft and uses the existing leadership approval cycle before publication. |
| Placement | Placement officers schedule training with a capacity, review enrollments and mark attendance. Students enroll and see attendance. Branch reports count applications, selected students and accepted offers. |
| Staff shifts | HR schedules one same-day shift per non-teaching employee and date. Staff see their upcoming shifts. |
| Payroll | HR saves basic pay, allowances and deductions and uses the structure to calculate a monthly draft. Approval, publication, payslips and payment recording use the established payroll workflow. |
| Custom roles | College Admin can combine workspace access and leadership permissions into a named role, assign or revoke the role, and edit permissions for existing members. Direct permissions and permissions from multiple roles are combined. |
| Recruitment | College governance records headcount requests by department, with approval or rejection by a different authorized user. |
| Faculty appraisal | An authorized manager submits a faculty score and appraisal notes. A different reviewer approves or returns it. Approved appraisals appear for the relevant faculty member. |
| Meetings and tasks | Leadership can schedule a meeting for an employee, assign a task with a deadline, and review completion. Staff see their assignments and can close their own tasks with a completion note. |
| Budgets | Submit a departmental budget for an academic year, approve the amount and record actual spending at closeout. Reports show allocations and spending by department and year. |
| Accreditation | Submit evidence references against a department and criterion, verify them or return them, and view verification counts by framework and criterion. |
| Preventive maintenance | Schedule an asset inspection or service and record completion in asset history. Recurring plans schedule the next occurrence when completed. |
| Backup | Added logical dump, retention and restore-check scripts, plus an offline cold-copy option for self-hosted PostgreSQL. |

## Operating permissions

College Admin controls **Staff Access** and **Custom Roles**. In a Principal or Vice Principal workspace, enable **Recruitment approvals**, **Faculty appraisals**, **Meetings and tasks**, **Department budgets**, and **Accreditation evidence** separately. Their existing approval permissions still work. **College Governance** is also available to College Admin. Recruitment, appraisal, accreditation and budget decisions require a second authorized person.

Exam, placement and maintenance tools are accessible from the corresponding workspaces. HR opens **Employee Payroll → Non-teaching staff** for shift scheduling and salary structures. Staff find their shifts and assigned governance records in the sidebar.

## PostgreSQL deployment

1. Keep a verified database backup and retain the prior application artifact.
2. Install dependencies with `npm ci` in each application directory. Configure backend `DATABASE_URL` and frontend `VITE_API_URL` as described in the setup guide. Keep credentials in the deployment environment.
3. Run `npm run db:generate`, `npm run db:validate`, and `npm run db:migrate:deploy` from `backend/`. A new database applies all 69 migrations. An existing installation applies the pending migrations.
4. Start the backend with `npm start` from `backend/` and deploy the output of `npm run build` from `frontend/`. The existing frontend routing configuration is included.
5. Verify login and the correct college context in staging. Use each organization's approved test credentials and provider sandbox to exercise payment, notifications, storage, and any other enabled integrations before production promotion.

Shared data is keyed by college, with composite foreign keys for linked staff, student, exam and asset records. Backup archives include database records only. Back up any external uploads and provider settings separately. See [PostgreSQL backup and recovery](../../deploy/backup/README.md).

## Tests and acceptance

- Fresh dependency installs from the included lockfiles succeeded in an unpacked copy of the source ZIP. Backend `npm ci && npm test` passed all 103 tests. Frontend `npm ci && npm run build` passed. Vite reported a bundle-size warning.
- The Prisma schema validated. Both local PostgreSQL integration suites reported 18 passing tests using disposable databases and synthetic records. They include timetable drafts, reservations, mentor and lab duties, concurrent submission, and tenant isolation.
- An upgrade from a copied database with 30 migrations applied the pending migration and preserved student, library loan, timetable and academic duty counts.
- A separate local restore previously verified 31 migrations, matching selected record counts, two test college logins, and tenant-isolated employment history after recovery. The earlier three-college workflow verification applied all 34 migrations in a fresh disposable PostgreSQL database.
- Three-college support acceptance passed for college-only ticket listing, foreign tenant read and reply rejection, college admin authorization, platform response delivery, tenant-scoped notifications, resolve/reopen, platform audit entries, per-college fine policy isolation, automated capped overdue fines, public demo request intake, and follow-up stage/notes updates.
- A copy of the prior 31-migration PostgreSQL pilot upgraded to migration 34. Row counts for all 82 pre-existing tables matched before and after the three additive migrations.
- To repeat the targeted API pilot, apply migrations to a disposable PostgreSQL database, then set `CONFIRM_DISPOSABLE_POSTGRES=YES` and `DATABASE_URL` and run `npm run test:postgres:three-colleges` from `backend/`. It creates synthetic colleges, accounts, tickets, books, and demo leads in that disposable database.
- The demo seed rejected a missing password, stored a bcrypt hash for a generated test password, and preserved a single administrator when rerun.

For restore acceptance, run `node scripts/verify-restored-db.js` from `backend/` with the restored database URL. It compares applied migration names with the complete migration directory and reports aggregate record counts. This source contains 69 migrations.

## Open release gates

Hosted Razorpay payments, notification delivery, upload persistence, and managed backup recovery require a staging deployment and provider credentials. The government portal filing formats, official accreditation scoring and production load testing also remain open. See [master prompt status](MASTER-PROMPT-STATUS.md).

See [implementation progress](IMPLEMENTATION-PROGRESS.md) for sidebar, timetable, staff access and library verification in this checkpoint.

## Current release verification

The earlier 63-migration release passed schema validation, clean deployment of all 63 migrations, an upgrade from the 58-migration baseline, 121 backend unit/contract checks, 21 PostgreSQL integration checks, five frontend test scripts, six mobile browser fixture checks, and the three-college support pilot. See docs/release-reports/ETECH-Release-Report.md for exact commands, audit results and deployment limitations.
