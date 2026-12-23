# Principal and Vice Principal workspaces

In **College Admin → Staff Access**, assign **Principal** or **Vice Principal** to an existing faculty, HOD or accountant account. Open **Permissions** below the workspace checkbox and enable the sections the employee should use. Each workspace starts with zero permissions. Grants are independent, so a college can assign both workspaces to the same person with different permissions. Staff access their assigned panels under **My Workspaces**.

| Permission | What the workspace shows |
| --- | --- |
| Academic performance | Department comparison by active student count, recorded marks and average normalized subject score |
| Student attendance | Department comparisons for the past 30 calendar days using marked sessions and recorded present or absent entries |
| Faculty workload | Active faculty, subject allocations and weekly timetable periods |
| Fee summaries | Amounts billed, collected and outstanding for the current academic year |
| Calendar and notices | Academic year dates, upcoming scheduled exams and active college-wide notices |
| Payroll review | Draft salary amounts for the selected month with approve and request-changes actions |

The report date window uses India Standard Time. Exam listings show up to 50 exams in the next 30 days, announcements show the latest 10 active college notices, and the calendar shows up to five academic years. Academic performance uses all stored subject marks for currently active students. The marks model does not record an academic year, so the averages are not labeled as current-year results.

## Payroll review

1. HR or the college admin saves an unpublished faculty payslip and selects **Submit for review**.
2. A different employee with the Principal or Vice Principal **Payroll review** permission opens the month and approves the draft or requests changes with a note. The preparer and salary recipient cannot review that draft.
3. HR can revise and resubmit a returned draft. Every submission gets a new request ID, so an older browser tab cannot approve a revised version.
4. The college admin publishes the approved draft and records completed payments. A draft in review or returned for changes cannot be published. Editing an approved draft requires a fresh review.

The leadership review is optional until submission. Existing colleges can continue publishing ordinary drafts through their college admin. Grant changes and payroll review actions are recorded in the audit log.

## API and database

| Request | Access and input |
| --- | --- |
| `PUT /api/staff-access/staff/:userId/:workspace/permissions/:permission` | College admin. Disable or enable a section with `{"enabled": false}` or `{"enabled": true}`. |
| `GET /api/leadership/:workspace` | Assigned staff. Returns only the sections granted for `principal` or `vice_principal`. |
| `POST /api/payroll/:id/submit-review` | HR Manager or college admin. Submits the current draft. |
| `GET /api/payroll/review/:workspace?month=YYYY-MM` | Assigned leadership reviewer. Returns eligible pending drafts. |
| `POST /api/payroll/review/:workspace/:id` | Assigned leadership reviewer. Accepts a current `requestId`, a `decision` of `approved` or `changes_requested`, and a `note` required for changes. |

Workspace permissions are stored on the existing tenant-scoped `staff_workspace_grants` rows. The migration adds review metadata to `faculty_payslips` and keeps existing records valid. Apply it with `npm run db:migrate:deploy` in `backend/` and regenerate the Prisma client with `npm run db:generate`. The integration test is `CONFIRM_DISPOSABLE_POSTGRES=YES npm run test:postgres:campus` against a migrated disposable database.

## Campus approvals

See [Release verification](../release-reports/RELEASE-VERIFICATION.md) for the latest role builder, academic workflows, college governance and release acceptance status.
