# College SaaS

A multi-tenant college portal built with React, Express, Prisma, and PostgreSQL.

Run the commands below from `college-saas/`. The Git repository also contains the active CI workflow at `.github/workflows/route-audit.yml`.

- [Documentation index](docs/README.md)
- [Repository structure and deployment paths](docs/architecture/REPOSITORY-STRUCTURE.md)
- [Render and Vercel deployment](deploy/RENDER-VERCEL.md)

## Local setup

Use Node.js 22 or later and an empty PostgreSQL database. Copy `.env.example` to `.env`, then set `DATABASE_URL`, `JWT_SECRET`, and `CLIENT_URL`. Set a distinct 32-byte `ENCRYPTION_KEY` for production. The environment template lists provider settings.

```sh
npm run install:all
npm run db:generate --prefix backend
npm run db:migrate:deploy --prefix backend
npm run dev:backend
```

In a second terminal, run `npm run dev:frontend` and open `http://localhost:5173`. Create a college through signup, or set `ADMIN_EMAIL` and `ADMIN_PASSWORD` and run `npm run seed` to create a demo college with one administrator and a sample branch. The seed is safe to rerun. `ADMIN_PASSWORD` must contain at least 10 characters and at most 72 UTF-8 bytes.

### Frontend

```bash
cp frontend/.env.example frontend/.env
```

```
VITE_API_URL=http://localhost:5000/api
VITE_GOOGLE_CLIENT_ID=your-google-oauth-client-id.apps.googleusercontent.com
```

Google sign-in is optional. To enable it, create a Google OAuth **Web application**
client ID in Google Cloud Console and add your frontend origin (for example,
`http://localhost:5173`) to its authorized JavaScript origins. Set the same client
ID as `GOOGLE_CLIENT_ID` in the backend environment and
`VITE_GOOGLE_CLIENT_ID` in the frontend environment. Google sign-in only grants
access to an existing, active portal account whose email matches the verified
Google email; it does not create new accounts.

---

## Deployment

Set the backend root directory to `college-saas/backend`, generate the Prisma client during the build, and run `npm run db:migrate:deploy` as a release step. Start with `npm start`. Set the frontend root directory to `college-saas/frontend` and build with `npm run build`. Configure `VITE_API_URL` with the backend API URL.

For historical data and reconciliation, see the [PostgreSQL cutover guide](database/postgres/POSTGRESQL_CUTOVER.md).

## File storage

General uploads use `backend/uploads/` by default. Protect that directory with a persistent volume and back it up separately from PostgreSQL. The existing Cloudinary integration can be enabled for suitable uploads when needed. Placement résumés and offer letters continue to use the application's private PostgreSQL storage, limited to 2 MB per PDF.

---

## API overview

API responses generally follow `{ success, message, data }`. Browser authentication uses HttpOnly session cookies from `POST /api/auth/login` and `POST /api/platform/login`, with MFA when required. Send credentials and the CSRF nonce from `GET /api/session/csrf` on browser writes. Bearer authentication is limited to automated tests and the explicit non-production staging fallback. See [security and deployment](docs/security/SECURITY-AND-DEPLOYMENT.md) for same-site and cross-origin settings.

The current schema has 70 migrations; run `npm run db:migrate:deploy` with the intended database before starting the new backend. The [staff profile release report](docs/release-reports/STAFF-PROFILE-RELEASE-REPORT.md) and [progress log](docs/release-reports/PROGRESS.md) describe validated scope and remaining gaps.

| Method | Route                          | Access                  |
|--------|--------------------------------|--------------------------|
| POST   | `/api/auth/login`              | Public (`identifier` = roll number for students, or email for faculty/admin) |
| POST   | `/api/auth/google`             | Public (verified Google email must match an existing active portal account) |
| POST   | `/api/students/bulk-import`     | Admin — upload .xlsx/.xls/.csv of students |
| GET    | `/api/auth/me`                 | Authenticated            |
| GET    | `/api/students`                | Admin, Faculty           |
| GET    | `/api/students/me`             | Student                 |
| POST   | `/api/students`                | Admin                    |
| PUT    | `/api/students/:id`            | Admin, self (limited)    |
| DELETE | `/api/students/:id`            | Admin                    |
| GET    | `/api/faculty`                 | Admin, Faculty, Student  |
| GET    | `/api/faculty/me`              | Faculty                  |
| POST   | `/api/faculty`                 | Admin                    |
| PUT    | `/api/faculty/:id`              | Admin, self (limited)    |
| DELETE | `/api/faculty/:id`              | Admin                    |
| GET    | `/api/departments`              | Public                  |
| POST/PUT/DELETE `/api/departments` | Admin        |
| GET    | `/api/branches`                 | Public                  |
| POST/PUT/DELETE `/api/branches`     | Admin        |
| GET    | `/api/subjects`                 | Authenticated            |
| GET    | `/api/subjects/mine`            | Faculty                  |
| POST/PUT/DELETE `/api/subjects`     | Admin        |
| GET    | `/api/documents`                | Authenticated            |
| POST   | `/api/documents` (multipart)    | Faculty, Admin           |
| PUT/DELETE `/api/documents/:id`     | Owner or Admin |
| GET    | `/api/documents/:id/download`   | Authenticated (tracks count) |
| GET    | `/api/notices/public`           | Public |
| GET    | `/api/notices`                  | Authenticated (auto-scoped for students) |
| POST   | `/api/notices`                  | Faculty, Admin           |
| PUT/DELETE `/api/notices/:id`        | Owner or Admin |
| GET    | `/api/dashboard/stats`          | Admin                    |

---


## Staff workspaces

See [Staff Workspaces](docs/modules/STAFF-WORKSPACES.md) for delegated access, payroll drafting permissions, migrations and verification.

## Campus operations and approvals

See [Campus Operations](docs/modules/CAMPUS-OPERATIONS.md) for workspace setup, Mid Result approvals, installation and test instructions.

## Extended exam and staff operations

See [Extended Operations](docs/modules/EXTENDED-OPERATIONS.md) for semester approvals, seating, placement documents, staff attendance and payroll, asset history, and visitor passes.

## Current release

See [Release verification](docs/release-reports/RELEASE-VERIFICATION.md) for implementation status, deployment, tests and remaining production acceptance.

For the deployment-ready backup timer and connection templates, see [Managed PostgreSQL deployment](deploy/backup/README.md).

For the Render Blueprint, Vercel and live integration checklist, see [Production deployment](deploy/RENDER-VERCEL.md).

## Master prompt status

See [Master prompt implementation status](docs/release-reports/MASTER-PROMPT-STATUS.md) for the latest payroll, meetings, reporting, and release acceptance status.

## Cashless canteen

See [Canteen wallet setup and operations](docs/modules/CANTEEN-WALLET-GUIDE.md) and the Telugu setup handbook.

### Route audit checkpoint

See [docs/release-reports/PROGRESS.md](docs/release-reports/PROGRESS.md) for the continuation scope and verified phase boundary. API and frontend contract version 1.1.0; if `VITE_EXPECTED_API_VERSION` is explicitly configured, update it to `1.1.0`. Run `npm run audit:routes --prefix backend` for the static inventory; computed URLs require runtime checking. The repository-root GitHub Actions workflow runs the real PostgreSQL/Chromium sidebar test. Deploy the backend and migrations before the matching frontend. This local verification does not prove hosted connectivity or live integrations.

### Hostel and transport eligibility

Student hostel access means the residence is set to Hosteller **or** there is an existing hostel room allocation. Bus access requires the college-bus flag. The parent portal evaluates each linked child separately. The API rechecks eligibility on every service request; a stale bookmark cannot bypass it. Students' open sessions refresh service flags on focus and periodically.

Allocating a student to a hostel room or bus updates the student's profile and synchronizes the current academic year's configured fees in the same serializable transaction. Edit residence or bus use in Admin → Students to release unwanted allocations. For a legacy mismatch with unchanged flags, explicitly select **Apply selected residence and bus settings to existing allocations and current fee charges**. Ordinary unrelated edits do not remove allocations. Paid, scholarship-funded, installment-linked and committed online-order charges are retained; accountants must review them instead of losing payment history. A missing fee template remains a visible warning. Earlier academic years are not changed by residence edits.

Review warnings in Admin → Students, Hostel → Residence and hostel fee checks (admin/warden), and the individual student fee record. Removing a bus allocation alone leaves the bus flag enabled so a student can be reassigned. The warden cannot assign the same student to another room before the existing allocation is released. Changes are tenant-scoped and audited; no new migration is needed.

## Latest continuation: payment adapters, migration tool and partners

See [docs/release-reports/ETECH-Remaining-Phases-Report.md](docs/release-reports/ETECH-Remaining-Phases-Report.md) for the 69-migration release, feature boundaries and test results. Use [docs/security/SECURITY-AND-DEPLOYMENT.md](docs/security/SECURITY-AND-DEPLOYMENT.md) and [docs/setup/TELUGU-SETUP.md](docs/setup/TELUGU-SETUP.md) before enabling the new gateways or inviting a partner. Cashfree / PayU live use is disabled by default and has not passed live merchant verification.

## Final security/UI polish checkpoint

See [docs/release-reports/ETECH-Final-Verification-Report.md](docs/release-reports/ETECH-Final-Verification-Report.md). The new lockfiles are required. Prisma stays at 6.19.3; scoped transitive dependency overrides passed the full disposable DB and build gate. Both npm audit modes report zero findings for backend and frontend at verification time. The shared row actions and Telugu catalog are verified within the report's stated scope.

## Campus growth workflows
See [docs/modules/GROWTH-FEATURES.md](docs/modules/GROWTH-FEATURES.md) for the 70-migration release, new panels, verification and limitations. The backend and the frontend compatibility contract must be deployed together (backend first).
