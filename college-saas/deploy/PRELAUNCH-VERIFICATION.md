# College ERP prelaunch verification

## Local performance baseline

The API, load client, and disposable PostgreSQL server ran on the same host. The dataset contained 20 synthetic colleges, 14,000 students, and 1,600 faculty and staff accounts. Each 15-second run cycled through the admin dashboard, student list and notification inbox. Student-list responses were checked for the expected record count and tenant on every request. The setup also tested rejection of a JWT used with a different college slug.

| Target requests/s | Completed requests | Errors | Dashboard p95 | Student list p95 | Notifications p95 |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 20 | 300 | 0 | 15 ms | 68 ms | 21 ms |
| 60 | 900 | 0 | 37 ms | 85 ms | 19 ms |

Latency includes scheduling delay, HTTP response, and JSON validation. This is a short read-only baseline. The dataset excludes attendance history, writes, hosted network latency, PDF generation, and payment or messaging traffic.

Run on a dedicated staging environment with synthetic data and authorization to exercise the service. Obtain access tokens for at least two designated synthetic admin accounts with college slugs beginning `load-`. Put them in a private, local JSON file as an array of objects with fields `tenant` (slug), `id` (tenant ID), `token` (bearer token), and `students` (expected total student count). Keep the file outside the repository.

```sh
cd backend
CONFIRM_SYNTHETIC_LOAD=YES \
LOAD_API_URL=https://your-staging-api.onrender.com/api/ \
LOAD_SESSION_FILE=/private/path/staging-sessions.json \
LOAD_RPS=20 LOAD_SECONDS=30 \
node scripts/staging-read-load.mjs
```

Start with an agreed request budget and record API and database resource use from the host during the run. Include a longer run and representative writes, reports and file traffic when testing production capacity.

## Filing and accreditation workflows

- **EPFO monthly ECR.** In **Payroll Filing Register**, prepare an EPF packet from published payroll. Download the monthly workbook, fill in the portal-linked UANs and approved payroll inputs, and generate the text export. The workbook is tied to one prepared packet. The ERP checks exact roster membership, duplicate UANs, field shape and non-contributory days before export. The file follows the documented ECR 2.0 monthly layout. Confirm the current employer portal accepts it for the establishment and wage month. EPF arrears, ESI, PT and TDS portal files and direct filing are pending. [EPFO ECR 2.0 process guide](https://www.epfindia.nic.in/site_docs/PDFs/EPFOUnifiedPortal/ProcessFlow_ECR2.0.pdf#page=3)
- **Accreditation self-assessment.** In **College Governance**, enter the framework, rubric version, cycle, criterion, awarded and maximum points, plus an evidence reference. An independent reviewer approves or declines the score. The report sums approved criteria by department and version and shows pending counts. Check criterion coverage against the chosen manual before submitting. Official NBA and NAAC rubric validation remains open. [NBA accreditation manuals](https://www.nbaind.org/Accreditation/)

## Hosted evidence still required

| Gate | Evidence to record |
| --- | --- |
| Render and Vercel | Repository, staging URLs, deployment revisions, PostgreSQL readiness, and login from the frontend. |
| Razorpay | Test payment captured, webhook replay handled without duplication, and reconciliation to the ledger and PDF receipt. Check SaaS subscriptions separately where enabled. |
| Notifications | Provider delivery in a controlled inbox or destination with the matching ERP event. |
| Upload persistence | Authorized private file still opens after redeploy, an unsigned URL fails, and a different college cannot request access. |
| Managed PostgreSQL recovery | Restore a staging backup into an isolated managed database. Verify all Prisma migrations, representative counts and a staging login. Recover uploaded files separately. |
| Production capacity | Hosted mixed-traffic load and longer-duration runs with error rates, endpoint latencies, CPU, memory and PostgreSQL connection use. |

See [deployment setup](POSTGRESQL-CLOUDINARY.md) and [the hosted pilot](STAGING-PILOT.md). The local baseline did not use hosted accounts or real college data.
