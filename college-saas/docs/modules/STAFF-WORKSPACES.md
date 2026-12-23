# Staff workspaces

In **College Admin → Staff Access**, find a faculty, HOD, accountant or non-teaching staff account by name or email. Select each workspace the employee should use. The employee signs in with their existing login and opens **My Workspaces**. Grant changes apply to subsequent API requests, including requests from an existing session.

| Workspace | Path | Capabilities |
| --- | --- | --- |
| Hostel Warden | `/staff/hostel` | Add hostels and rooms, allocate students, update complaint status |
| Librarian | `/staff/library` | Manage the catalog, issue books and record returns |
| Transport Manager | `/staff/transport` | Manage buses, student allocations, driver links and live trips |
| Admission Officer | `/staff/admissions` | Review enquiries, update status and notes, export or delete enquiries |
| College Website Manager | `/staff/website` | Publish public website content, logos, images and visual branding |
| HR Manager | `/staff/hr` | Prepare monthly faculty salary drafts and submit them for leadership review |
| Principal | `/staff/principal` | College reports and payroll review by permission |
| Vice Principal | `/staff/vice-principal` | Independently assigned college reports and payroll review |

Hostel, library and transport require the corresponding subscription feature. The college admin publishes salary drafts and records completed payments. Faculty download their own published payslips from **My Payslips**. Website contact details and academic settings remain college-admin controls.

## Database and API

`staff_workspace_grants` uses the composite primary key `(tenantId, userId, workspace)` and a composite foreign key to the college's user account. The API resolves the college from the authenticated session and checks the current grant in PostgreSQL. Grant changes and their audit entries commit in one transaction. The college's data export includes its workspace grants.

| Method and path | Access and input |
| --- | --- |
| `GET /api/staff-access/mine` | Eligible staff, returns assigned workspace keys |
| `GET /api/staff-access/staff` | College admin, optional `search` and `offset`, 25 accounts per page |
| `PUT /api/staff-access/staff/:userId/:workspace` | College admin, JSON body `{"enabled": true}` or `{"enabled": false}` |
| `GET /api/{hostel,library,transport}/students` | Relevant manager or college admin, optional `search`, up to 25 names and roll numbers |
| `GET /api/payroll/faculty-options` | HR Manager or college admin, returns IDs, names and employee codes |
| `GET /api/payroll/drafts?month=YYYY-MM` | HR Manager or college admin, returns drafts for the selected month |
| `PUT /api/payroll/draft` | HR Manager or college admin, saves an unpublished draft |

## Install and verify

From `backend/`, with `DATABASE_URL` configured for the target environment, run `npm ci`, `npm run db:generate`, and `npm run db:migrate:deploy` before starting the updated API. The migrations add the grants table and its workspace keys. Existing accounts can use their previously assigned routes as soon as the updated app starts.

Run `npm test` in `backend/` and `npm run build` in `frontend/`. With a disposable PostgreSQL database, apply the migrations and run `CONFIRM_DISPOSABLE_POSTGRES=YES npm run test:postgres:campus` in `backend/`. The integration suite exercises cross-college checks, multiple assignments, subscription enforcement, revocation and payroll publication permissions.

## Release scope

See [Release verification](../release-reports/RELEASE-VERIFICATION.md) for the latest role builder, academic workflows, college governance and release acceptance status.
