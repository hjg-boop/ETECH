# College setup, online admissions and reports

## College setup wizard

Admins can open **College Setup Wizard** in the sidebar. It checks for branches, faculty, students, fee heads and messaging provider setup, and links to the existing tenant-scoped screens. Staff spreadsheets support preview/import; student imports show a row-by-row result after processing. Use the supplied templates and keep roll numbers, phone numbers and passwords as text in Excel.

## Online applications

- Applicants use `/apply` on the college's own domain. The form requires a course, contact details and one PDF/DOC/DOCX supporting file (25 MB maximum).
- Production document uploads require `FILE_STORAGE_PROVIDER=cloudinary` or `r2`; the API rejects admissions uploads when production is using ephemeral local storage.
- Admins open Admission Enquiries → **Show applications**, review the document, set a merit score and application decision, and set the application fee. The merit list ranks candidates by course and score.
- Razorpay must be enabled with the college's own credentials in Online Payments. Applicants receive a private access key after submission to check fee status or pay. The key is shown only once; applicants should save it.
- Point the college's Razorpay webhook to the URL shown in Online Payments and enable `payment.captured`. The API verifies payment signatures and confirms the captured amount before recording the fee. A webhook keeps the application status accurate if the applicant closes checkout.
- The application flow does not create a student login or student record. Admins still enroll selected applicants through the existing student creation/import tools.

## Reports

Admin Reports now offers a fee-defaulters CSV for the current academic year and an attendance-shortage CSV with a 30–365-day window and configurable threshold (75% by default). HOD exports are limited to their assigned department. Both are tenant-scoped and spreadsheet-formula-safe; fee exports are capped at 10,000 accounts and attendance exports at 50,000 students/100,000 sessions.

## Quick faculty attendance

Faculty can search the roster by name or roll number, toggle each student, use **Mark all present**, and save the session. The current timetable/class assignment checks still apply. This reduces the common all-present case to one save and the absent case to only a few taps.

## Deploy

Run `npx prisma migrate deploy` from `college-saas/backend` before deploying the application changes. Build the frontend and backend with the repository's configured build commands. Verify Razorpay with a test key and a consenting test payer before enabling live keys; check the webhook and provider dashboard before relying on payment status.
