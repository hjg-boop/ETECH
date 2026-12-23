# ETECH capability audit against the 43-module reference

This is a source-code audit of the current project snapshot, not a live production test. “Available” means a corresponding UI/API workflow is present. It does not certify a third-party provider, device, service plan, or production secret is configured.

| # | Reference capability | Status in ETECH | Notes |
|---:|---|---|---|
| 1 | Admissions | Available | Admission enquiries and student intake workflows are present. |
| 2 | CRM and enquiry | Partial | Enquiry pipeline includes scheduled follow-ups, last-contact timestamps, notes and CSV export; campaign automation is not included. |
| 3 | Student information system | Available | Student profiles, bulk import, roll numbers, class data and parent links are present. |
| 4 | Academic management | Available | Academic years, departments, branches, subjects, sections and fee heads are managed. |
| 5 | Timetable | Available | Draft, publish and role-specific timetable workflows are present. |
| 6 | Homework and assignments | Available | Assignment and study-material workflows are present. |
| 7 | Student attendance | Available | Class and period-based attendance workflows are present. |
| 8 | AI face recognition | Not available | Deliberately not implemented: identifying students by face involves sensitive biometric data. Use QR/RFID or staff-verified attendance instead. |
| 9 | Staff attendance | Available | Staff check-in/out and HR attendance review workflows are present. |
| 10 | Examinations | Available | Exam schedules, marks, hall-ticket and result workflows are present. |
| 11 | Online exam portal | Partial | Online exams and submissions exist, with transparent tab-hidden session events for instructor review; no camera or automated misconduct scoring. |
| 12 | Report cards | Available | Results and student result views exist; reference-specific custom report-card design is not verified. |
| 13 | Fee management | Available | Student accounts, fee heads, payments, balances and receipts are present. |
| 14 | Finance and accounting | Partial | Fees, payroll, cashbook/reconciliation status and a GST sales invoice register/export are present; statutory accounting, bank-feed matching, IRP e-invoicing and GST return filing are not. |
| 15 | Payroll | Available | Employee payroll, payslip and filing workflows are present. |
| 16 | Budgeting and planning | Partial | New enterprise campus tools provide draft/approve budgets, department labels and expense tracking; forecasting and accounting integration are not included. |
| 17 | HRMS | Partial | Hiring, employee terms, onboarding, exits, attendance and payroll exist; full HRMS coverage is not verified. |
| 18 | Staff management | Available | Faculty/staff directories, roles, workspaces and employment records are present. |
| 19 | Recruitment | Available | Job and recruitment workflows are present. |
| 20 | Communications | Partial | Notices, email and provider-backed parent messaging exist; no delivery-volume guarantee is implied. |
| 21 | WhatsApp integration | Conditional | Provider-backed WhatsApp sending exists; it requires valid Twilio/WhatsApp settings and plan allowance. |
| 22 | Notice board | Available | College and role-scoped notices are present. |
| 23 | Parent portal | Available | Parent accounts and linked student information are present. |
| 24 | Transport | Available | Buses, routes, student allocations and student bus views are present. |
| 25 | GPS live tracking | Available | Driver links can send location pings; this requires a driver device and active trip. |
| 26 | RFID bus attendance | Partial | A token-authenticated event endpoint maps active bus-eligible students by roll number; physical reader adapter and production hardware test remain. |
| 27 | Library | Available | Book catalog, issue/return, renewals and fines are present. |
| 28 | E-library and LMS | Partial | Class-matched PDF/file/video/reading resources, MCQ quiz authoring, published quizzes, configurable attempts and auto-grading are included; lesson tracking, video hosting, rich question types, essay grading and full LMS analytics remain. |
| 29 | Hostel management | Available | Hostel rooms, allocations and complaints are present. |
| 30 | Inventory | Partial | Stock register, reorder thresholds and draft/approve/receive purchase orders are included; supplier reconciliation and full stock accounting are not. |
| 31 | Asset management | Available | Asset register, assignment, condition, retirement and maintenance workflows are present. |
| 32 | Canteen and mess | Partial | Enterprise tools now support menu/stock, student counter orders and order status; meal plans and cashless payment integration remain open. |
| 33 | Analytics dashboard | Available | College and role dashboards, reports and insights are present. |
| 34 | AI reports | Conditional | Optional OpenAI Responses API reports accept college-level aggregate metrics only; server API key/model and provider billing are required. AI does not make student-level decisions. |
| 35 | AI student insights | Partial | Student Success Radar uses attendance/result signals; it is not represented as an AI model. |
| 36 | Mobile app | Partial | The responsive portal is installable as a PWA and registers a service worker; native iOS and Android apps were not found. |
| 37 | Role-based access | Available | College roles, route authorization and tenant scoping are present. |
| 38 | APIs and integrations | Partial | REST APIs and configured provider integrations exist; no public developer portal or universal integration catalog is included. |
| 39 | Biometric integration | Partial | Device gateway accepts a token-authenticated check-in mapped to a student code. A compatible vendor adapter is required; biometric matching must remain on-device, and this portal does not accept or store biometric images/templates. |
| 40 | Events and activities | Partial | Enterprise event publishing and student registration are included; attendance scanning, event fees and calendar sync are not. |
| 41 | Certificate generator | Available | Certificate generation and verification pages are present. |
| 42 | Feedback and surveys | Partial | Enterprise single-question surveys with ratings/comments and response summaries are included; multi-question builders and NPS analytics are not. |
| 43 | Visitor management | Available | Reception visitor records and printable passes are present. |

## Pricing page rule

The marketing page should describe ETECH's implemented workflows and plan-gated features only. Hardware-dependent, provider-dependent, native-app and statutory-compliance capabilities must not be advertised as production-ready until integrated and verified.

## Campus tools included in this project update

- Enterprise plan now includes a campus tools workspace for tenant-scoped budgets/expenses, canteen workflows, aggregate reports, RFID event intake, a cashbook and a basic GST sales invoice register.
- Run `cd college-saas/backend && npm run db:migrate:deploy` during deployment. This update adds migrations `202612120001` through `202612120006`.
- Device event ingestion uses `POST /api/campus-modules/devices/ingest` with the one-time-issued bearer token. Send `deviceCode`, unique `externalId`, the student's roll number as `identifier`, and `eventType` (`bus_boarding` or `attendance_checkin`). Bus boarding maps only active students marked as bus users.
- Device events are recorded and matched, but do not mark class attendance sessions automatically. A compatible reader and vendor-specific adapter still need to be installed and tested.
- Canteen supports student counter orders and stock tracking. It does not yet include meal plans or online payment processing.
- Enterprise campus operations also includes supplier purchase drafts/approval/receipt, a basic cashbook/reconciliation status, event registration, and single-question feedback surveys.
- Admission enquiries now support scheduled follow-ups and last-contact timestamps.
- Class-matched course catalogs publish reading/video/file links and support published, auto-graded MCQ quizzes with limited retakes by branch, year, semester and section.
- Optional AI reports use aggregate college metrics only and require `OPENAI_API_KEY` and `OPENAI_MODEL` on the backend. A key was not supplied, so live provider delivery has not been verified.
- Exam session events record a student leaving the exam tab, with an explicit notice. They are instructor review signals only, not misconduct findings.
- GST module stores draft/issued sales register entries and CSV exports. It is not statutory accounting, an IRP integration or GST return filing.
- Face matching and biometric-template handling are intentionally excluded. Use QR/RFID identifiers or staff-verified attendance.
- Face recognition and biometric identity matching remain excluded. Use an RFID card, QR code or staff-reviewed process.

## Additional student and family capabilities added

- Scholarship award/disbursement tracking, installments with capped daily late fines, and fee concessions that require an audited principal/admin decision before changing balances.
- Leave requests flow student → linked parent → assigned faculty/HOD/admin; approved leave is recorded as excused for scheduled sessions. Student out-pass uses parent SMS OTP and receptionist exit/return tracking.
- Parents can book a 20-minute faculty meeting. An admin can preview/send reminders for meetings in the next 24 hours; automatic sending requires a scheduled Render cron request to the reminder endpoint.
- Assigned mentors can create private check-ins with risk and follow-up labels.
- WhatsApp inbound notice publishing verifies Twilio signatures and enforces a tenant-specific allowed-sender list. Provider webhook and credentials must be configured by the college/SaaS operator.
- NAAC/NBA-style indicators summarize available records and data gaps; they are not an official accreditation score or filing.
- Operations assistant can answer supported rule-based questions about today's recorded absences and fee balances. It is not a general-purpose LLM assistant.
- Telugu/English toggle translates the shared dashboard shell and selected common labels; full translation of module page content remains incomplete.

## Provider and production checks still needed

- Configure and send a real SMS/WhatsApp message from the production provider account.
- Configure WhatsApp Business sender, approved templates and test delivery with the college's Twilio account.
- Provide OpenAI service credentials and test aggregate report output/usage limits in staging.
- Verify GPS pings with an active bus trip and a permitted device.
- Test the fee reconciliation against hostel and bus student records in the production tenant after deployment.
- Connect and test an RFID vendor adapter and confirm the event log matches physical scans.
- Build, sign and device-test native Android/iOS packages; this source update does not include signed app store builds.
- Test inventory receiving, canteen stock cancellation, event capacity, and survey response flows in staging.
- Test the new database migration against a staging backup before production deployment.
- Validate plan gates and real prices before publishing pricing commitments.
