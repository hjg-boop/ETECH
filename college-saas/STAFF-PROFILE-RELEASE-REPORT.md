# ETECH — Phase 5 Staff My Profile release
Continuation of verified phases 1–4. No production deployment or Git push.

## Delivered
- One staff profile with Overview, Personal details, Employment terms, Onboarding, Attendance, Salary and payslips, Duties, Documents, conditional Exit, and authorized Staff summary tabs. Old URLs redirect; existing terms, onboarding, attendance punch, leave, payroll and exit/settlement workflows are reused.
- Employees edit their own contact and upload a profile photo using the validated private-file path; photo mutation is now audited atomically. College admin approves or rejects requests for name, designation, bank account, identity number and salary proposal. The bank/identity value is encrypted at rest and only the last four characters are returned; review ciphertext is cleared. No payroll formula or published payslip amount has been changed. Salary approval records the proposal; HR must use the existing payroll approval workflow to implement it.
- Monthly calendar based on actual shifts, completed punches, approved leave, late arrival against shift start, approved overtime and leave balances. A missing roster is not an absence; loss-of-pay days appear only when a published payroll calculation recorded them. HR roster and attendance correction now accept teaching and non-teaching staff.
- Year-to-selected-month gross, deductions and net from published payslips. Existing PDF download is owner-scoped for all staff roles. HOD attendance summary limited to own department; principal college attendance requires attendance permission. Admin, accountant, HR workspace and principal with payroll-review grant can see salary summary. All other staff denied colleague salary details.
- Upcoming invigilation, subject/class assignments, timetable, personal governance records, own pending approvals, notices and contract/probation reminders. Documents tab links to existing employment references, offer/appointment letters and payslips. Admin can control self-exit tab visibility.
- Responsive form controls, calendar, tabs, shared role accent and new literal-key Telugu translations.

## Database
Migration `202612200001_staff_my_profile`: StaffPersonalProfile and StaffProfileChange tables with composite tenant/user foreign keys and scoped indexes; CollegeSettings.staffSelfExitEnabled defaults false. Prior migrations untouched. The populated 65-to-66 upgrade preserved old attendance, original owner and published pay values.

## Verification
- Prisma validate, generate and deploy: PASS, 66 migrations on disposable PostgreSQL.
- Backend npm test: PASS, 126 tests.
- CONFIRM_DISPOSABLE_POSTGRES=YES NODE_ENV=test node --test --test-concurrency=1 tests/postgres/*.integration.js: PASS, 26 real database tests.
- Frontend npm test: PASS, six scripts including new profile literal translation check; production build passed entry budget.
- Browser: seven staff/admin personas, 59 successful HTTP responses, zero issues; faculty contact change, check-in, profile tabs and legacy URL redirect, HOD/principal/HR/accountant summary views tested. Browser check preceded final additive roster/translation refinements; those are covered by final backend and frontend gates.
- Populated migration 65 → 66: PASS; old attendance and payslip amounts verified unchanged.

Added staff-profile.integration.js: two synthetic tenants and 20 personas; self-only profiles, self-only PDF downloads, role-based summary permissions, masked bank data, signed photo delivery and unsigned denial, direct contact vs approval, cross-tenant review refusal, approval audit, salary unchanged, tenant-specific exit toggle, HR roster access and cross-tenant denial.

## Remaining limitations and risks
1. No production Render/Vercel, live storage, Razorpay, SMS/WhatsApp, email, device, real phone or managed backup-restore verification. Back up database/storage and apply additive migration in staging before app update; do not drop the new profile tables on app rollback.
2. Salary proposal approval does not edit salary structure or published payroll. HR must enact approved changes in the existing reviewed payroll workflow. No auto deductions or payroll math changes. Faculty/staff need a configured shift roster to obtain meaningful scheduled-day and late metrics.
3. The exit setting controls tab visibility. Existing direct resignation API remains available to preserve prior integration behavior; it is not a new authorization restriction. Independent personnel document upload/expiry workflow is not added; existing onboarding documents and contract/probation reminders reused.
4. New literal UI labels translated; embedded legacy panels, dynamic values and server messages can still appear in English. Mobile responsive CSS built; not tested on actual phones.
5. Phases 6–7 remain pending: payment gateway adapters (Cashfree and PayU in addition to existing Razorpay), cross-ERP import mapping, college-code login, comprehensive Telugu/table action and reseller polish. No claim of completion.
