# Two-college staging pilot

Use disposable synthetic colleges and a separate PostgreSQL staging database. Apply the release's Prisma migrations before starting the API. Keep the real student and employee import paused until the hosted acceptance checks are recorded.

## Employment workflow

1. HR opens **Probation and contracts** from the staff payroll workspace. College Admin can open the same page from navigation.
2. Select an existing active employee and enter the appointment dates and signed document reference. An optional fixed end date enables later renewal. An optional probation due date opens probation tracking.
3. An independent College Admin, Principal, or Vice Principal with **Probation and contract approval** reviews the proposal. The preparer and affected employee cannot approve it. Returned proposals remain in the audit history. Submit a fresh proposal after making corrections.
4. For probation, propose confirmation, extension, or non-confirmation. Extension dates must remain within the appointment. For a fixed-term renewal, select the latest approved appointment and propose a start after its end. Renewals require any recorded probation to have been confirmed.
5. HR can see overdue and 30-day upcoming items. Employees can see their approved history and approval alerts in **My Employment Terms**. Non-confirmation and expired agreements are recorded for HR review. Account termination uses the existing employment exit workflow.
6. HR and authorized leaders can see approved leave by month. The calendar shares employee name, dates and leave duration. Accreditation reviewers can enter an optional evidence expiry and export an expiry report grouped by department, framework and criterion. The expiry columns cover verified evidence.

## Local evidence

| Check | Local verification |
| --- | --- |
| Two-college isolation | Synthetic colleges with shared login email and roll numbers. Cross-tenant reads and decisions are refused. Employment histories stay isolated after restore. The campus suite also creates a separate historical import fixture. |
| Razorpay handling | The fee settlement suite stubs Razorpay's captured payment response. Concurrent settlement writes one payment, the account balance changes once, and receipt access is tenant-scoped. The campus suite exercises signed subscription webhook replay. |
| Notifications | Account verification and password-reset links use the console email provider. Mid-result and employment approvals create in-app notifications for their recipients. |
| Private uploads | An authorized student receives a signed document URL. Another college cannot request that URL from the document API. The unsigned file URL is rejected and the signed URL serves the uploaded bytes. |
| PostgreSQL recovery | A stopped disposable PostgreSQL cluster was copied and started as an independent restore. Migration and key record counts were compared before and after. Both pilot logins and tenant-scoped employment history were checked against the restored copy. |

From `backend/`, the fixture suites are `npm run test:postgres:campus` and `npm run test:postgres:staging`. Point each suite at its own explicitly disposable database and set `CONFIRM_DISPOSABLE_POSTGRES=YES`. The restored database verifier is `node scripts/verify-restored-db.js`.

## Hosted acceptance before real imports

| Item | Evidence to capture on staging |
| --- | --- |
| Tenant isolation | Use the same synthetic login email and roll number in two colleges. Verify each can authenticate, and permissions and exports cannot cross colleges. |
| Razorpay | Complete a test-mode student fee transaction and replay its webhook. Verify one ledger entry and a matching PDF receipt. If SaaS subscriptions are enabled, also deliver a test-mode subscription webhook and verify one activation. |
| Notifications | Trigger an actual staging email and verify delivery at a controlled inbox. Repeat for SMS or WhatsApp only where those channels are enabled. |
| Private uploads | Upload a synthetic document, redeploy, and confirm the authorized link still works. Check the other college cannot generate a link and unsigned access is rejected. |
| Managed PostgreSQL restore | Restore a known staging checkpoint to a separate managed database, verify aggregate counts and all release migrations, then confirm a representative login and report against that restored database. Verify upload recovery separately. |

Record the staging backend and frontend, provider outcome and verification date. Use the hosting secret store for test credentials. See [deployment and recovery](RENDER-VERCEL.md) for environment setup.
