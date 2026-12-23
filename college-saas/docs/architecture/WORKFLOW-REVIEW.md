# College ERP workflow review

Apply all pending Prisma migrations (69 in the current release) before starting. The historical workflow checkpoint used 34 migrations. Run `npm run db:migrate:deploy` from `backend/` with a disposable staging PostgreSQL URL.

| Workflow | Where to review | What to verify |
| --- | --- | --- |
| Leave routing | HR Manager, Payroll, Leave policies | Choose Principal, Vice Principal, HR, or Department Head followed by Principal for a new policy. Existing policies keep the Principal or Vice Principal route. A department route requires an employee with a department. HODs and employees without a department use a leadership policy. |
| Department leave | HOD, Leave Review | A department head can endorse a request from their own department. Only then does the Principal see it in the final queue. The employee receives an in-app update at each decision. |
| Accreditation reminders | College Admin, College Governance | Verify evidence with an expiry date. When the server starts and hourly afterward, it checks for upcoming and overdue evidence. Each active College Admin gets at most one upcoming and one overdue alert for a given expiry date. The scheduler looks 30 days ahead and back. |
| Employment reminders | College Admin, Probation and Contracts | Upcoming and overdue probation or renewal reviews follow the same alert schedule. HR can also use the due-date queue. |
| Payroll filing register | College Admin or HR Manager, Payroll, Payroll filings | Prepare a month using the published deduction labels, download the reconciliation CSV, and review the figures. College Admin can record the external acceptance date and reference. An accepted snapshot is retained. |
| Gratuity | HR Manager, Employee exit and settlement | Enter the independently reviewed wage basis, credited service, applicable ceiling and reference for an eligible monthly-rated employee. The ERP calculates and adds the amount to the draft. The settlement reviewer sees the basis and amount before approval. |

## Promote students to the next year

Open **College Admin → Students & studies → Promote Students**. Choose the program, current year and semester, and destination academic year from Academic Management. Select eligible students, review their destination, and confirm. Students advance one program year and enter that year's first semester. For example, Year 1 moves to Year 2, Semester 3. If the destination has configured sections, students keep their existing section where available or can be moved into a selected section. This workflow is administrator-confirmed and eligibility decisions are made by the college.

The **Student Dashboard** shows current enrollment and **Your year changes**. The **Parent Portal** shows the matching change for linked children. Promotion history is private. The action updates enrollment and records an audit entry. Existing marks and fee records are retained.

## Filing and launch status

The filing register supports EPF, ESI, Professional Tax and TDS reconciliation. Its CSV uses the college's published payroll records. Submit official returns through the authorized portals and record their acknowledgements after acceptance. The EPF packet can generate a monthly ECR text file from approved inputs. Portal acceptance, other statutory formats, direct government submission, and eligibility for special gratuity cases remain open.

The gratuity calculation covers the monthly-rated 15/26 basis, using the credited service and ceiling supplied by the college's reviewer. See [Code on Social Security, section 53](https://www.indiacode.nic.in/bitstream/123456789/16823/1/aA2020-36.pdf#page=45). For EPF filing, use the [EPFO employer portal](https://unifiedportal-emp.epfindia.gov.in/epfo/).

HR can issue revocable applicant self-service links from Recruitment. Accreditation staff can configure evidence targets for each framework and criterion and check coverage in the report. An independent reviewer can approve rubric-based self-assessment scores entered by the college. Official accreditation validation remains open. The hosted Razorpay, notification delivery, upload persistence and managed-provider backup restore checks are separate launch gates. Use [the staging pilot plan](../../deploy/STAGING-PILOT.md) before importing real records.
