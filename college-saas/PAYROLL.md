# Faculty payroll

Apply the new Prisma migration and regenerate the client using the existing PostgreSQL setup commands. College Admins open **Faculty Payroll** to enter salary amounts, publish a monthly payslip, and record a completed payment with its reference and confirmed amount. Faculty open **My Payslips** to see their own published records and download a PDF.

The tenant comes from the authenticated session. Payroll rejects support impersonation. The database enforces one record per faculty member per month. Publication locks the draft amounts. Payment recording requires a published unpaid record and an amount that equals net pay. Payroll changes and the corresponding audit records commit together. Tenant export includes payroll, and confirmed tenant deletion removes its payroll records.

## API and permissions

| Method and route | Access |
| --- | --- |
| GET /api/payroll?month=YYYY-MM | College Admin |
| PUT /api/payroll/draft | College Admin |
| POST /api/payroll/:id/publish | College Admin |
| POST /api/payroll/:id/payment | College Admin |
| GET /api/payroll/mine | Faculty, published records for the authenticated employee |
| GET /api/payroll/:id/pdf | College Admin for their college or the faculty owner |

The standard payroll inputs are basic salary, total allowances and total deductions. The application records an amount already paid outside the system. Automated bank transfers, configurable statutory calculations, partial payments, HR roles, and separate principal approval remain outside this increment.

## Leadership review

See [Principal and Vice Principal workspaces](LEADERSHIP.md) for optional draft submission, approval, requests for revision and permissions.

## Non-teaching payroll

Select Non-teaching staff in Employee Payroll to prepare monthly salary drafts and review self-reported attendance. See [Extended Operations](EXTENDED-OPERATIONS.md) for access and verification.

See [Workforce operations](WORKFORCE-OPERATIONS.md) for leave balances, overtime, and employment settlements.
