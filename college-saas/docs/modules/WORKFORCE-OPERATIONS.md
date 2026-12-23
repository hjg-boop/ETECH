# Leave, payroll, and employment exits

## Annual leave policies

College Admin or a user with the HR workspace can open **Employee Payroll → Non-teaching staff → Leave policies**. Create a policy for a calendar year with a stable code, allowance, carry-forward cap, paid or unpaid status, and optional Saturday and Sunday exclusion. Policies with request history are fixed. Continuing policies use the same code in consecutive years. An unlimited policy is available for leave without an annual quota.

Employees submit leave in **My Requests**. Select a policy and both dates. Requests that span multiple years must be submitted separately. Half-day leave uses one date. Approved and pending requests reserve the balance, and pending or future approved leave can be withdrawn. Leadership approves requests using its existing leave approval permission. Configured policies charge in half-day units. Carry-forward credits the unused portion of the previous year's base allowance after approved and pending leave, subject to the current cap. Prior-year carry-forward itself is not carried again. Existing legacy requests remain readable.

## Half-day pay and overtime

HR can enter half-day and full-day thresholds as percentages of scheduled shift duration when preparing a closed month's payroll draft. Completed punches below the half-day threshold receive zero attendance credit. Punches at or above the half-day threshold and below the full-day threshold receive half a day. Hours are calculated from recorded check-in and checkout. Without thresholds, the previous complete-punch calculation applies. Approved paid leave can be added up to the remaining fraction of each scheduled day. Unpaid leave does not earn payroll credit.

College Admin records authorized overtime minutes with an approved hourly amount and reference. HR chooses whether to include that record in the draft. The calculation rounds overtime to paise and keeps a snapshot on the payslip. Authorized reviewers retain access to the approval reference. Employees see the amount and minutes. This workflow uses entered approvals and does not authorize or send payments. Shift overlap, breaks, statutory rules and applicable overtime rates are determined by the college's authorized payroll process.

## Exit and settlement

- Employees open **Employment Exit** to submit or withdraw a resignation.
- HR opens **Employee exit and settlement** from payroll to review resignations or open a retirement or contract-end record. HR confirms clearance after assigned campus assets are returned.
- HR enters approved salary, reimbursements, leave encashment and other credits or deductions. Another authorized college admin or leadership reviewer approves the exact submitted version or returns it for revision.
- College Admin closes the settlement after confirming the amount and actual transfer or collection reference. A zero-balance settlement also requires confirmation. Staff and College Admin can download the final statement before College Admin separately deactivates the employee's access.

Settlement components are entered amounts. This release does not calculate gratuity eligibility, statutory filings, encashment valuation, or bank transfers. The closing state records the verified outcome.

## Verification

The two-college integration suite covers tenant boundaries, carry-forward, leave reservation and return of balances, half-day payroll, approved overtime, a settlement held by assigned equipment, independent review, stale draft rejection, recorded payment, PDF generation and access revocation. See [release verification](../release-reports/RELEASE-VERIFICATION.md) for the current test results and restore checks.

Apply the two included Prisma migrations and regenerate the Prisma client. Hosted acceptance remains pending. See [Master prompt status](../release-reports/MASTER-PROMPT-STATUS.md).
