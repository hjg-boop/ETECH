# Master prompt implementation status

The release is a staging candidate for the PostgreSQL College ERP. It includes the existing source, database migrations, permission and operational documentation, automated tests, and Render and Vercel deployment configuration.

## College operations update

College Admin and HOD can schedule the publication of a saved timetable draft in IST. The Librarian can register physical copies by barcode, close loans with condition and fine details, and settle recorded fines. College Admin can export a filtered staff directory and activate or deactivate staff in bulk. See [the phase matrix](IMPLEMENTATION-PROGRESS.md).

## SaaS support operations

College Admin can open a private support request from **College settings → Campus Cloud Support**, continue the conversation, resolve it, or reopen it. Only that college's admin sees its requests. The platform console includes a status-filtered support inbox with college identity, reply, resolve and reopen workflows. Platform replies notify only that college's active administrators. Both sides record auditable decisions. The support form warns administrators not to include student records, credentials, card data or private files; tickets do not accept uploads.

The marketing site now includes a public demo request form. Super Admin can move each enquiry through new, contacted, demo scheduled, trial started, converted or closed, add private notes, and set a follow-up time. Requests and stage changes are stored in PostgreSQL and platform audit history. This creates an internal follow-up queue; provider-backed email/CRM synchronization remains separate.

## Earlier workflow update

| Workflow | Where to review |
| --- | --- |
| Timetable drafts and publication | College Admin or HOD → Timetable. Open a class, save its draft periods, and publish the whole class schedule. Students and faculty see the previous timetable until publication succeeds. Revising, discarding, and viewing publication history are available. Publication checks class, department, faculty and room scope and rejects a stale draft or conflicting booking. |
| Library reservations | Students can reserve a title and cancel or view their own reservations. College Admin and Librarian can see the queue, issue reserved books, and cancel reservations. Lending holds available copies for the earliest eligible reservations for that title. |
| Mentors and lab duties | College Admin or HOD → Mentors and Lab Duties. Assign one mentor to a student or one responsible faculty member to a department lab. Faculty see their assignments and students see their own mentor. End an assignment to reassign it and retain its history. |

The initial workflow introduced immediate timetable publication and reservations by title. Scheduled publication and copy-specific lending were added in the college operations update.

## Earlier workflow update

| Workflow | Where to review |
| --- | --- |
| Staff account onboarding | College Admin → Staff Access or Faculty → Import staff accounts. Download Excel or CSV, preview up to 100 rows, and import valid faculty, HOD, staff or accountant accounts. Existing accounts remain intact. Department codes and faculty limits are checked in the college’s PostgreSQL data. Accounts receive no additional workspace permissions during import. |
| Student academic lifecycle | College Admin → Students → Lifecycle. Record an approved semester advance, detention, return from detention, withdrawal, transfer out, readmission, or final-semester graduation. The decision history records who acted and why. Academic status is separate from login access. Existing year promotion still uses its dedicated page. |
| Teaching records | Faculty → Teaching Records. Submit a lesson plan, diary entry or syllabus completion percentage against an assigned class. HODs can review their own department and College Admin can review across the college. Returned records can be revised and resubmitted. A decision creates an in-app notification. |
| Library lending | College Admin or Librarian → Library → Loan records. Renew an open loan with an audited reason. Use the status and issue-date filters when exporting a CSV report. Students see their own updated due dates. |
| Automatic fines | Librarian → Library → Overdue fine policy. Configure per-day rate, grace days, and an optional cap. Late-return fines calculate automatically when a loan closes. Existing fines can still be overridden and settled or waived with an audit record. |

The earlier cohort-fee checkpoint included 63 Prisma migrations; the current source contains 70. Local tests used disposable PostgreSQL databases and synthetic colleges; the new cohort-fee migration still needs to be applied and verified in the hosted environment. Hosted deployment, provider acceptance, and the remaining product scope below remain open.

## Previously implemented

| Area | Functionality |
| --- | --- |
| Attendance payroll | A closed month's scheduled shifts form the denominator. One complete punch on a scheduled day counts as one paid day. HR can explicitly count approved leave. An incomplete punch that has no credited leave requires an audited correction before calculation. Basic and allowances are prorated and rounded to paise. |
| Statutory deductions | College Admin can set employee-specific rules by effective month, enter an approval reference and set an optional cap. The calculator supports fixed INR, a percentage of payable basic, or a percentage of payable gross. HR can apply the approved rules when generating a non-teaching draft and add other approved items with a reference. Published slips preserve the calculation snapshot. |
| Multi-attendee meetings | Leadership can invite up to 50 eligible employees. Invitees accept or decline from College Assignments. Staff see their own response and authorized organizers see the response list. Existing single-attendee meetings are migrated. |
| Placement reporting | Branch reports show application and acceptance totals, accepted jobs with package coverage, and highest and average annual packages. The period uses application dates in India Standard Time. Authorized placement staff can export CSV. |
| Accreditation reporting | Department, framework and criterion reports show verified, pending and returned evidence. Staff can filter by evidence creation date and export CSV. The verification percentage measures recorded evidence completion. |

Deduction rule values must come from the college's authorized payroll review. The application does not supply statutory rates, decide employee eligibility for a statutory scheme, file returns, or issue a compliance certification. Attendance proration uses paid days and excludes clock duration, overtime and half-day calculations.

## Verification and release gates

- Apply all pending Prisma migrations with `npm run db:migrate:deploy` before startup. The source contains 70 migrations.
- Use [release verification](RELEASE-VERIFICATION.md) for current local results and [the staging pilot](../../deploy/STAGING-PILOT.md) for hosted acceptance.
- Hosted restore, payment, email and file persistence checks require a deployed staging environment and provider access.

## Workforce checkpoint

See [Workforce operations](../modules/WORKFORCE-OPERATIONS.md) for leave policies and carry-forward, half-day payroll, approved overtime, and the employee exit and settlement workflow.

## Recruitment, onboarding and faculty development

College Admin submits a recruitment requisition and an independent authorized leader approves it. HR records applications, schedules interviews and generates employment offers within the approved number of openings. After HR records acceptance, College Admin creates the staff account through the existing staff workflow and links the matching account to the candidate. The employee can download the appointment letter and see their onboarding progress. HR or College Admin verifies identity, signed appointment and orientation. Key decisions are audited and the candidate register is included in the tenant export.

Faculty can submit evidence of publications, projects, patents, training and other development activities from College Assignments. Authorized reviewers verify or return the evidence, and faculty can revise and resubmit returned entries.

## Probation, contract renewal and staging pilot

HR can submit appointments, probation decisions and fixed-term renewals. Authorized independent reviewers can approve or return them. Approved updates appear in employee self-service and create a notification. HR can see pending due dates. The approved-leave calendar and accreditation expiry report are also available.

See [Two-college staging pilot](../../deploy/STAGING-PILOT.md) for the workflow, local evidence and hosted acceptance gates.

## Leave routing, scheduled reminders and payroll reconciliation

Leave policies now route requests through HR, Principal, Vice Principal, or a department endorsement followed by Principal review. The backend creates scheduled accreditation and employment alerts for college admins. Payroll filing packets use published deductions, retain an acceptance reference, and can be downloaded as CSV. Monthly-rated gratuity can be included in a settlement using a reviewed basis. See [Workflow review](../architecture/WORKFLOW-REVIEW.md).

## Applicant self-service, accreditation targets and Cloudinary deployment

HR can issue or revoke public application links for approved jobs. Applicants can submit through a college-scoped form, and HR sees the result in the existing applicant register. Duplicate submissions preserve the first application.

Authorized accreditation staff can set verified-evidence targets by department, framework and criterion. Reports show coverage from current verified evidence. Colleges supply their own targets.

The Cloudinary adapter now uploads new confidential files with authenticated delivery and issues expiring links from the ERP. Public logos and website media retain public delivery. See [the Render, Vercel, PostgreSQL and Cloudinary setup](../../deploy/POSTGRESQL-CLOUDINARY.md).

## Monthly EPF export, accreditation scoring and read performance

The payroll register can generate an EPF monthly ECR text file from a prepared packet and completed workbook. College Governance records versioned accreditation self-assessment scores with independent review. See [prelaunch verification](../../deploy/PRELAUNCH-VERIFICATION.md) for the local read-load baseline and hosted checks.

## Student promotion

College Admin can find a class, select students and confirm their move to the next program year. Students see a private history of year changes and linked parents see the matching update. Apply the student-promotion migration before starting the API.

## Still open in the full specification

Remaining college work includes academic-year timetable versions, automatic timetable generation, faculty substitutions, automated fine policies, parent self-service recovery, payment refunds, and cross-college student data transfer. Some platform administration workflows also remain. EPF employer-portal acceptance, other statutory filing formats and submission, gratuity exceptional cases, official accreditation scoring, broader scheduled automations, and production load testing remain open. See [the phase matrix](IMPLEMENTATION-PROGRESS.md).

Hosted deployment is pending selection of the target GitHub repository and access to the correct Render and Vercel projects. The hosted recovery drill and the checks for payments, notifications and upload persistence require a deployed staging environment and approved provider credentials. This release has not met the full master prompt acceptance criteria.
