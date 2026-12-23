# Exam, placement and staff operations

| Workflow | Where to open it | What it does |
| --- | --- | --- |
| Semester results | Examination Cell → Semester results | Submit one branch, year, semester and section for approval. Principal or Vice Principal users with Exam Result Approvals inspect the component scores, then approve or return the draft. Examination Cell publishes the approved version. |
| Exam seating and invigilation | Examination Cell → Seating and invigilation | Assign eligible students to numbered room seats and eligible employees to room duties. Duplicate seats, duplicate assignments and conflicting exam slots on the same day are rejected. Students and employees see their own assignments. |
| Placement documents | Student → Placements and Internships and Placement Officer → Drive Applicants | Students upload a PDF résumé per application. Placement officers upload an offer PDF for selected applicants. Applicants download the offer and accept or decline the current version. |
| Staff attendance | Non-Teaching Staff → My Attendance | Staff check in and out once per India Standard Time calendar day. HR and college admins can review recorded punches in Employee Payroll. |
| Staff payroll | College Admin → Employee Payroll or HR Manager → Payroll | Select Non-teaching staff to prepare an INR payslip, submit for leadership review, and have an admin publish it. Admins can record verified payments. Employees download their own published PDFs. |
| Asset register | IT and Maintenance Support → Asset register | Record asset tags and locations, assign and return equipment, update its condition, and retire it with a reason. Asset history records each action. |
| Visitor passes | Receptionist → Visitor history | Download a printable PDF for an expected or checked-in visitor. Checked-out and cancelled visits no longer issue a pass. |

## Data and permissions

- The semester migration preserves existing grades as published. New or edited scores are drafts. A publication review is tied to the exact draft, and reviewers cannot approve a submission they made or marks they entered.
- Placement PDF files have a 2 MB limit per file. These files are stored as private PostgreSQL binary records and downloaded through the application by the applicant or an authorized placement officer. The regular college JSON export includes document metadata. PostgreSQL backups include the document contents.
- Attendance records are self-reported punches. Payroll amounts are entered separately and payment recording confirms payments made outside the ERP.
- Staff account creation and workspace permissions are managed under **College Admin → Staff Access**. The existing HR and college-admin payroll roles cover both employee groups.

## Upgrade and verification

In `backend/`, install dependencies, regenerate Prisma with `npm run db:generate`, and apply the additive migration with `npm run db:migrate:deploy` before starting the API. Build the frontend with `npm run build` in `frontend/`.

The release was checked with `npm test` and `CONFIRM_DISPOSABLE_POSTGRES=YES npm run test:postgres:campus` on a disposable PostgreSQL database. Coverage includes draft visibility, approval changes, conflicting seats and duties, private placement downloads, offer acceptance, attendance repeat punches, payroll ownership, asset history, visitor PDFs and cross-college access. The prior release's database was migrated separately and all six existing semester marks remained published.

See [Release verification](../release-reports/RELEASE-VERIFICATION.md) for the latest role builder, academic workflows, college governance and release acceptance status.
