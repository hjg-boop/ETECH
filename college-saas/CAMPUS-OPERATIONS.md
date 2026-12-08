# Campus operations and leadership approvals

## Workspace setup

In **College Admin → Staff Access**, create a non-teaching employee account or find an existing employee. Select the workspaces the employee should use. An employee can hold multiple assignments. Deactivating a non-teaching account blocks its current session on the next API request.

For a Principal or Vice Principal, enable **Mid-result approvals**, **Leave approvals**, and **Grievance management** individually. Enabling a workspace does not grant these permissions by default. Leadership permissions apply to that workspace only.

| Panel | Path | Implemented workflow |
| --- | --- | --- |
| Examination Cell | `/staff/examination` | Schedule internal, semester and mid exams with room details. Edit Mid 1 and Mid 2 marks, download and import Excel sheets, submit a section for approval, and publish an approved version. |
| Placement Officer | `/staff/placement` | Register companies, publish jobs and internships, set the minimum study year and deadline, view applications, schedule interviews, and record selection or rejection. |
| Non-Teaching Staff | `/staff` | Sign in with a dedicated employee account, view the employee profile and live college announcements, submit leave, grievances and support tickets, and see responses. |
| Receptionist | `/staff/reception` | Register visitors, record appointments in IST, check visitors in and out, cancel visits, search visitor history, and look up student names and roll numbers. |
| IT and Maintenance Support | `/staff/maintenance` | See support tickets, set priority, claim a ticket, and record a resolution visible to the requester. |
| Student self-service | `/student/placements` and `/student/requests` | Apply for eligible drives, follow interview and application status, submit a grievance or support ticket, and view responses. |

Teaching staff can submit requests from **My Workspaces → My Requests**.

## Approval behavior

- **Mid results.** The Examination Cell submits the current draft for a specific branch, year, semester, section and mid exam. A reviewer sees the exact draft marks. The submitter and staff who entered those marks cannot approve them. Approval is tied to the specific version. Changes invalidate approval, including changes by a college admin. The Examination Cell publishes only after leadership approval, and students and parents see published marks through their existing portals. The existing HOD and admin publication flow remains available for sections never submitted for leadership review.
- **Leave.** Staff submit a date range and reason. Pending and approved date ranges cannot overlap for the same employee. An authorized leader can approve or decline a request made by someone else. Declines require a note.
- **Grievances.** Students and eligible staff submit a private request. Leadership with the grievance permission can review and resolve it with a written response. The requester sees only their own cases in self-service.
- **Support.** A support officer claims an open ticket, then resolves it with a note. A college admin using the API can resolve any in-progress ticket, including tickets assigned to someone who has left.

## PostgreSQL and verification

From `backend/`, install dependencies, regenerate Prisma with `npm run db:generate`, then apply `npm run db:migrate:deploy` using the target `DATABASE_URL`. The migration adds the staff and workspace keys plus six tenant-scoped tables. The college export includes those tables. Application and case history reference users, so deactivate accounts to preserve history.

The API uses dedicated endpoints under `/api/exam-cell-exams`, `/api/exam-cell-results`, `/api/result-reviews` and `/api/campus-operations`. The latter contains visitor, support, leadership request, company, drive and student application endpoints. The existing `/api/staff-access` endpoints manage workspace permissions.

Run `npm run build` from `frontend/`, and `npm test` from `backend/`. Against a disposable migrated PostgreSQL database, run `CONFIRM_DISPOSABLE_POSTGRES=YES npm run test:postgres:campus`. The integration suite verifies role isolation, cross-college isolation, visitor transitions, application status, ticket ownership, leadership decisions, unpublished results and stale review decisions.

## Extended operations

See [Extended Operations](EXTENDED-OPERATIONS.md) for the semester release workflow, seating, invigilation, placement documents, employee payroll, attendance, assets and printable visitor passes.
