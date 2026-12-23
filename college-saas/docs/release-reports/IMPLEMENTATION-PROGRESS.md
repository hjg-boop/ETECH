# College ERP implementation progress

This checkpoint continues the existing PostgreSQL ERP. This source now contains 70 migrations. The 202612210001 campus growth migration is additive; see GROWTH-FEATURES.md.  The earlier workflow checkpoint added a SaaS Owner demo-request pipeline, audited support inbox, configurable automatic library fines, and admission-cohort fee rules. The earlier security release added five migration directories for login protection, scholarship receipts, published result snapshots, privacy file deletion tasks and manual payment retry protection. See docs/release-reports/ETECH-Release-Report.md for current evidence. No production database was accessed for the cohort-fee change.

## College sales and demo workflow

- Public **Request a demo** and Enterprise **Contact sales** buttons create a PostgreSQL lead without needing a college tenant context.
- The platform console filters requests by stage, shows college contact details, and lets the SaaS Owner set follow-up times, add private notes, and move a lead through demo, trial, conversion or closure stages.
- Public intake validates fields, rate-limits requests and discards submissions that fill a hidden honeypot. Stage changes are included in platform audit history.
- This records the request and internal follow-up. It does not claim to send email or sync a CRM; those require a configured provider.

## SaaS support workflow

- College Admin opens a request from College settings → Campus Cloud Support and follows replies in the same page.
- The SaaS owner filters the platform support queue, reviews only the ticket content the college chose to share, replies, and resolves or reopens a request.
- Each request and message is tenant-linked in PostgreSQL. College queries always include the signed tenant. Platform replies notify only active admins in the ticket's tenant. Mutations write tenant or platform audit entries.
- The support workflow accepts no attachments and warns against sending student records, credentials, card data or private files.
- A fresh disposable PostgreSQL database applied all 34 migrations. A three-college API pilot passed ticket isolation, admin-only access, replies, tenant-scoped notifications, resolve/reopen and platform audit checks.
- The additive migration also upgraded a copy of the 31-migration pilot; row counts across all 82 existing tables were unchanged.

## College operations update

- **Timetable:** From the draft workspace, set a publication time in IST. A running backend checks due publications each minute and revalidates the selected college, scheduling account, draft revision, faculty and room bookings. If publication fails validation, the live timetable remains visible and the error appears in the draft. Staff can cancel a scheduled publication.
- **Library:** Open Copy inventory from a catalog title. Once outstanding loans are closed, enter one barcode per existing copy. New titles can start with zero aggregate copies and register barcodes immediately. Copies can be issued by barcode, recovered after loss, or held for repair. Close a loan to record a tracked copy as returned, damaged or lost. Record any college-approved fine and mark it paid or waived using a receipt reference or reason. Fine settlement records a decision and does not initiate a card or bank payment.
- **Staff Access:** Export the filtered directory as CSV. Select accounts on the current page to activate or deactivate them in one audited action.
- **Library fine policy:** Librarians set a tenant-specific per-day fine, grace period, and optional per-loan cap. At return, overdue days calculate the default fine in paise; a librarian can record an approved override. Policy changes and assessed/settled fine decisions are audited.

## Latest workflow verification

The Vite production build passed and all 103 backend unit and contract tests passed. A fresh disposable PostgreSQL database applied all 34 migrations. The three-college API pilot passed support ticket access isolation, admin-only access, platform replies, tenant-scoped notifications, resolve/reopen and audit checks; it also passed per-college library fine policy isolation, automated capped overdue-fine calculation and loan isolation. A copy of the earlier 31-migration database upgraded to migration 34 with row counts unchanged across all 82 pre-existing tables. No production database was accessed.
## Earlier workflow verification

All 103 backend unit and contract tests passed. The two PostgreSQL integration suites reported 15 passing tests. They cover publication conflicts and safe concurrent publishing, reservation queue priority, and department-scoped mentor and lab assignments. The local restore matched selected source and restored counts, including the newly added tables. Chromium verified saving and publishing a timetable draft, a mobile library reservation, and access to the new mentor and lab pages. The frontend tests and production build passed.

## Earlier workflow verification

The production build, frontend tests, and 103 backend tests passed. The two PostgreSQL integration suites passed 12 reported tests using synthetic colleges. New coverage includes tenant-scoped imports and plan limits, loan renewal concurrency and exports, student lifecycle validation, and teaching approvals with in-app notifications. An isolated restore matched selected source and restored counts and verified both college sign-ins. Chromium opened the Staff Access import, student lifecycle dialog, library export, and faculty teaching form.

## Campus Cloud UI update

The shared college workspace now uses navy navigation, teal controls, ivory surfaces, consistent tables and forms, and a responsive menu. The platform console, sign-in, marketing, and public college layout use the same design cues. A college’s configured public colors are still applied.

- **College Admin Overview** shows active student and staff accounts, fees due for the current academic year, six weeks of attendance from PostgreSQL, and recent tenant audit activity. Import Students opens the existing import dialog. Task links open their respective workflows.
- **Weekly Timetable** uses the class filters and editor for College Admin and HOD, and the same visual style for student and faculty schedules. Subject colors identify saved periods. Mobile displays one day at a time.
- **Student Home** shows today’s classes, attendance, fees, published mid results, notices, and the latest recorded promotion. **History** opens a separate page for all recorded year changes. The student has direct mobile navigation to Home, Classes, Results, History, and Profile.

The production build and 103 backend unit tests passed. The latest disposable PostgreSQL workflow pilot covered three colleges. a populated HOD timetable, the mobile student timetable and promotion history, admin attendance and Excel import navigation, and the Staff Access dialog. The layout uses shared styles across panel pages. A complete per-route visual and accessibility review remains open.

## How to review the changes

- **Sidebar.** Sign in to a college panel, scroll the menu and open another page. The sidebar stays mounted between authenticated routes. College Admin can collapse menu groups. The menu saves its position and collapsed groups per college, role and account in the current browser tab and restores them after refresh.
- **Staff Access.** Search the directory by name, email, faculty employee ID or department. Filter by teaching or non-teaching staff and account status. Use **Manage access** to change one employee’s direct workspace grants and leadership permissions. Existing authorization and audit endpoints enforce changes.
- **Timetable.** In College Admin or HOD, select a branch, year, semester and section. Click a weekly cell or a period in the mobile day view. Enter the subject, faculty, times and room, then save. The backend rejects overlapping bookings for the same class, faculty member or room. HOD list requests stay scoped to the assigned department. Saving a period updates the draft. Publish it to update the timetable students and faculty can see. Use the print action for a printable weekly view.
- **Library.** In College Admin or the Librarian workspace, open **Import books in bulk**. Download the CSV or Excel template, fill it, preview the rows, and import the valid ones. Download the error report for rejected rows. This imports catalog titles and aggregate copy counts. The template accepts title, author, ISBN, category, shelf location and total copies.

## Acceptance matrix

| Phase | Status | Scope and remaining work |
| --- | --- | --- |
| 1. Existing project audit | Partial | Initial review covered route layout, timetable, staff access and library import. Full page-by-page and requirement-by-requirement verification remains. |
| 2. Global sidebar | Implemented in the shared college portal | Persistent layout, browser-tab restoration, active links, collapsible admin groups and mobile drawer. The platform console shares the visual theme and retains separate navigation. |
| 3. UI/UX redesign | Partial | Shared styling plus redesigned admin overview, timetables, student home and promotion history. Full per-route visual review and accessibility audit remain. |
| 4. Staff Access and Custom Roles | Partial | Unified searchable directory, account filters and per-person access dialog. Existing custom roles and audit trail retained. Custom roles can be copied into a new draft without copying members. Complete employee profiles and additional department-specific grant tools remain. |
| 5. Timetable | Partial | Manual click-to-assign, editing, removal, mobile day view, print and conflict checks. Saved drafts, explicit publication and publication history added. Scheduled publishing added. Automatic timetable generation, academic-year versions, room inventory, substitutions, drag-and-drop, Excel exchange and notifications remain. |
| 6. Faculty and staff bulk import | Partial | Teaching and non-teaching onboarding, CSV and Excel templates, row preview and error export. Filtered staff directory CSV and group account activation and deactivation added. |
| 7. Library | Partial | Existing catalog, issue and return plus bulk catalog import. Audited renewals, overdue view, and filtered loan CSV added. Student reservations and queue-based lending added. Barcode-level inventory, lost and damaged conditions, and manual fines with paid or waived status added. Barcode label generation and automatic fine policies remain. |
| 8. Student lifecycle | Partial | Atomic year promotion and student/parent history, plus audited same-year semester progression, detention, transfer out, withdrawal, readmission and graduation. Inter-college data migration remains separate. |
| 9. HR and payroll | Partial | Existing salary, attendance, leave and payroll workflows retained. Reference-style payslip redesign, additional payroll reports and statutory exceptions remain. |
| 10. Academic and faculty workflows | Partial | Existing allocation, workloads, results and approvals retained. Lesson plans, syllabus progress, teaching diary and department reviews added. Mentor allocation and lab responsibility added. Substitute faculty and broader lab inventory remain. |
| 11. Parent accounts and communication | Partial | Existing parent linking, authentication, notices and provider integrations retained. Parent recovery and notices enhancements, provider delivery checks and message retry/quotas remain. |
| 12. Dedicated ERP panels | Partial | Existing panels and editable websites retained. Full acceptance of each role and remaining module workflows is pending. |
| 13. SaaS platform management | Partial | Tenant plans, support inbox, and demo/sales pipeline are implemented. Coupons, quota enforcement, provider-backed CRM/email handoff and consolidated billing reports remain. |
| 14. Payments and financial security | Partial | Existing payments, receipts and signature handling retained. Hosted test-mode reconciliation, refunds and cancellations, and complete financial acceptance remain. |
| 15. Accreditation and statutory reporting | Partial | Existing self-assessment and monthly EPF export retained. Official rubric validation, official employer-portal acceptance, other statutory formats and submission remain. |
| 16. PostgreSQL and security | Partial | PostgreSQL/Prisma and authorization preserved. Dependency audit and model-wide security acceptance remain. See verification evidence below. |
| 17. Testing and deployment | Partial | Local build and regression tests supplied. Hosting, provider checks and production-scale mixed-traffic tests still require authorised staging access. |

For previously implemented workflows, see [the master prompt status](MASTER-PROMPT-STATUS.md). For hosted checks, see [prelaunch verification](../../deploy/PRELAUNCH-VERIFICATION.md).

## Verification evidence

- Vite production build passed with the existing large-bundle warning. All 103 backend unit and contract tests passed.
- Both disposable PostgreSQL suites passed eight checks. Coverage includes staff directory filters, faculty/room/class timetable conflicts, HOD department isolation, library preview, valid and invalid rows, repeat import, CSV and Excel parsing, and student promotion.
- Earlier local restore checks verified tenant-isolated recovery. The earlier three-college support pilot applied all 34 migrations on a fresh disposable PostgreSQL database. No production database was accessed.
- Chromium confirmed the same sidebar DOM instance survived navigation. Scroll position and collapsed groups survived refresh. The timetable editor opened from a period cell, and the per-employee Staff Access dialog rendered at mobile width.
- Startup rejected a missing PostgreSQL URL, a missing JWT secret, and a missing production encryption key before connecting to PostgreSQL.

## Dependency review

The lockfiles updated SheetJS to the upstream 0.20.3 release and refreshed the compatible releases of body-parser, qs and follow-redirects. The post-update npm audit no longer reported advisories for these dependencies. The SheetJS tarball is pinned in the backend lockfile with its integrity hash. [SheetJS release installation](https://docs.sheetjs.com/docs/getting-started/installation/frameworks/)

The full audit reported six backend entries and four frontend entries, including transitive advisories. Backend entries include Prisma tooling and nodemon dependencies. Frontend entries include React Router and Vite dependencies. The reported fixes for Prisma, React Router and Vite can involve major upgrades and require separate compatibility testing. Audit and deployment acceptance remain open.
