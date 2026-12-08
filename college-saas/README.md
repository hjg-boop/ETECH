# College SaaS

A multi-tenant college portal built with React, Express, Prisma, and PostgreSQL.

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

Set the backend root directory to `backend`, generate the Prisma client during the build, and run `npm run db:migrate:deploy` as a release step. Start with `npm start`. Set the frontend root directory to `frontend` and build with `npm run build`. Configure `VITE_API_URL` with the backend API URL.

For historical data and reconciliation, see the [PostgreSQL cutover guide](database/postgres/POSTGRESQL_CUTOVER.md).

## File storage

General uploads use `backend/uploads/` by default. Protect that directory with a persistent volume and back it up separately from PostgreSQL. The existing Cloudinary integration can be enabled for suitable uploads when needed. Placement résumés and offer letters continue to use the application's private PostgreSQL storage, limited to 2 MB per PDF.

---

## API overview

All responses follow `{ success, message, data }`. Protected routes require
`Authorization: Bearer <token>` header, obtained from `POST /api/auth/login`.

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

See [Staff Workspaces](STAFF-WORKSPACES.md) for delegated access, payroll drafting permissions, migrations and verification.

## Campus operations and approvals

See [Campus Operations](CAMPUS-OPERATIONS.md) for workspace setup, Mid Result approvals, installation and test instructions.

## Extended exam and staff operations

See [Extended Operations](EXTENDED-OPERATIONS.md) for semester approvals, seating, placement documents, staff attendance and payroll, asset history, and visitor passes.

## Current release

See [Release verification](RELEASE-VERIFICATION.md) for implementation status, deployment, tests and remaining production acceptance.

For the deployment-ready backup timer and connection templates, see [Managed PostgreSQL deployment](deploy/backup/README.md).

For the Render Blueprint, Vercel and live integration checklist, see [Production deployment](deploy/RENDER-VERCEL.md).

## Master prompt status

See [Master prompt implementation status](MASTER-PROMPT-STATUS.md) for the latest payroll, meetings, reporting, and release acceptance status.
