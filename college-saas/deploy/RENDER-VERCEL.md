# Render and Vercel production acceptance
 
For a fresh installation with Cloudinary, follow [Deploy College ERP with PostgreSQL and Cloudinary](POSTGRESQL-CLOUDINARY.md).

The `college-saas/render.yaml` Blueprint defines one Node.js backend and one paid Render Postgres database in Singapore. It applies Prisma migrations before deployment and checks `/api/ready` against PostgreSQL before routing traffic. The database uses Render's private connection. A 5 GB persistent disk holds existing local uploads, so a separate object-storage service is optional. The configuration uses Starter web compute and the 0.5 CPU, 1 GB Postgres plan as a starting point. Review the quoted charges and expected load before provisioning.

## Deploy the application

1. Commit the release to the chosen repository. Import that repository into Vercel with root directory `college-saas/frontend` and record the frontend hostname. The included `vercel.json` contains the Vite build settings and SPA routing.
2. In Render, import `college-saas/render.yaml` as a Blueprint. Review its paid service, database and disk before applying it. Set `CLIENT_URL` to the exact Vercel HTTPS origin without the trailing slash. Set `ENCRYPTION_KEY` to the existing production key when migrating encrypted gateway records. For a fresh installation, create a new 32-byte key with `openssl rand -hex 32` and save it in the hosting secret store. Preserve it with the recovery credentials.
3. When Render reports the backend ready, set Vercel's `VITE_API_URL` to the backend HTTPS URL with the `/api` suffix, then deploy the frontend. Keep production credentials in Render. Vite variables are published in the frontend bundle.
4. Verify `/api/ready`, tenant signup or login, a protected route, and a direct refresh of a frontend subroute. For an existing college, migrate the historical data and compare record counts before switching traffic. If it already has local uploads, copy them to the mounted upload directory with their tenant folder structure and verify a signed download.
5. Confirm two staging colleges can sign in and that one college cannot open the other's records. Keep deployment on staging until the provider checks below pass.

## Verify automated recovery

Paid Render Postgres provides point-in-time recovery. Open its **Recovery** page, confirm the available recovery window, and restore a known staging checkpoint into a separate Render instance. That instance can incur charges. Leave the running application's `DATABASE_URL` pointed at the primary database.

Run the following from `backend/` in an isolated environment that can reach the restored database. Set `DATABASE_URL` there to the restored database only.

```bash
node scripts/verify-restored-db.js
```

The script checks that all release migrations exist and reports only aggregate counts for colleges, users, students, payments and payslips. Compare them with the staging checkpoint and verify a login and a representative report against the restored copy. Confirm that uploads can also be recovered through a separate backup of the persistent disk. When the drill is complete, remove the temporary restore resources after recording the result. For an independent logical copy, use the optional [nightly backup](backup/README.md) from a worker allowed to reach PostgreSQL.

## Live integration checks

| Integration | Acceptance check |
| --- | --- |
| Student fee payments | Use Razorpay test credentials for one staging college. Verify a payment, deliver the webhook, replay it, and confirm the balance changes once and the receipt matches. |
| SaaS subscriptions | Use platform test keys, webhook secret and test plan identifiers. Verify activation, then a replay of the same webhook. |
| Email and messaging | Configure the selected provider with a verified sender. Trigger one account notification and check delivery and the provider log. Run SMS or WhatsApp checks only if that provider is enabled. |
| File persistence | Upload a staging document, redeploy, and check that the authorized user can still open it and the other test college cannot. |
| Recovery | Record a successful provider restore and staging sign-in. Verify external files separately from the PostgreSQL restore. |

Local verification covered the frontend build, backend tests, two-college PostgreSQL integration and the read-only restore probe against a separately restored PostgreSQL fixture. Hosted deployment, real provider credentials and Render's restore have to be checked in the target account.

## Provider references

- [Render Blueprint fields](https://render.com/docs/blueprint-spec)
- [Render PostgreSQL recovery](https://render.com/docs/postgresql-backups)
- [Render persistent disks](https://render.com/docs/disks)
- [Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite)
