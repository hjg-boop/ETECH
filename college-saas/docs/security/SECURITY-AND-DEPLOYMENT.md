# Security and deployment guide

## Before upgrading

Use a staging database and take a verified backup of PostgreSQL and private object storage. This release adds migrations through 202612210001_campus_growth (70 migrations total). See [Growth features](../modules/GROWTH-FEATURES.md) for the additional workflows and deployment safeguards. Review pending migrations with `npx prisma migrate status` in backend. Do not use `prisma db push` on production. A syntax error in the previously supplied 202612150002 migration was corrected so fresh installs can run it. If your database already records that migration, compare its checksum and SQL with your deployed source before rollout. Do not edit _prisma_migrations by hand. Resolve any divergent migration history with your database operator.

Rollback application code only after checking schema compatibility. For a database rollback restore a verified backup to a separate database and switch the connection after verification. There is no automatic destructive down migration.

## Configuration

Copy the example files locally. Set actual secrets only in the host's environment or secret manager. Never commit them. Generate separate random keys with `openssl rand -hex 32` or an equivalent secure generator.

- DATABASE_URL points to PostgreSQL. Use TLS as required by your provider.
- JWT_SECRET, PLATFORM_JWT_SECRET, UPLOAD_SIGNING_KEY and CARD_SIGNING_KEY must be independent strong keys. ENCRYPTION_KEY must be exactly 32 bytes encoded as 64 hex characters or base64.
- REDIS_URL is required in production for shared rate limits. Use a protected Redis service and TLS where supported.
- CLIENT_URL must match the frontend origin. Configure private Cloudinary or R2 storage, provider credentials and email/SMS settings as needed. Set PUBLIC_API_URL for private file links.
- ENCRYPTION_KEY_ID identifies the current key. On rotation retain old IDs and keys in ENCRYPTION_PREVIOUS_KEYS as a JSON object. For legacy v1 ciphertext set ENCRYPTION_LEGACY_KEY to the original key. Re-encrypt and verify all records before retiring old keys. Back up keys securely.
- UPLOAD_SCAN_URL and UPLOAD_SCAN_TOKEN optionally enable a private malware scanner. It must return JSON with clean=true. Configure this before accepting untrusted files.
- SENTRY_DSN is optional. Monitoring sends a generic event without request bodies.

Changing signing keys invalidates existing sessions, signed links and cards. Existing users must sign in again. Platform administrators must enroll a TOTP authenticator and store recovery codes securely. College admins can enroll and enforce MFA. College and platform browser sessions now use separate HttpOnly cookies. Old browser bearer tokens are discarded; users must sign in again. Every browser write requires the CSRF header. XSS can still act as a signed-in user, so never treat HttpOnly cookies as a substitute for output encoding and CSP.

## Render and Vercel

1. Render backend root is `college-saas/backend` when the repository contains the parent folder. Use Node 24, `npm ci && npx prisma generate` for build, `npm run db:migrate:deploy` as a release/pre-deploy command and `npm start` to start. Set production environment variables and private storage. Run migrations once per release.
2. Vercel root is `college-saas/frontend`. Use `npm ci`, `npm run build`, output `dist`. Set VITE_API_URL to your API base including /api as expected by the client configuration. Rebuild after changing it. Set VITE_STORAGE_ORIGINS, VITE_IMAGE_ORIGINS and the Razorpay origin variables for the build-generated CSP. vercel.json supplies frame-ancestors, object-src and base-uri headers. A VPS must send these response headers too; frame-ancestors is not enforced from a meta tag.
3. Check /api/health and /api/ready. Test sign-in, MFA, tenant isolation, a private upload and payment in staging. Test actual provider delivery callbacks before enabling parent alerts. No hosted acceptance test has been performed here.

## VPS

Install Node 24, PostgreSQL, Redis and a TLS reverse proxy. Run the API under a dedicated unprivileged service account using systemd or a container. Store secrets in a restricted environment file outside the repository. Serve the frontend build behind HTTPS with the same headers and SPA fallback as vercel.json. Restrict database and Redis access to the application network. Run migrations during deployment, enable monitoring and schedule encrypted backups off the host.

## Backup and restore

The scripts in backend/scripts/backup use PostgreSQL service definitions. Set BACKUP_PG_SERVICE to the source and RESTORE_PG_SERVICE to a separate empty disposable database. Use dump.sh to produce a custom archive and restore-check.sh with that archive. Verify counts, migrations, logins and uploaded objects separately. Run `node scripts/verify-restored-db.js` against the restored database. The hosted restore procedure has not been exercised in this release.


## Cookie rollout, cross-origin requests and custom domains

- `CLIENT_URL` is the exact frontend origin, not an API URL. Existing registered tenant domains are checked against tenant configuration. CORS responds with the exact permitted origin and `Access-Control-Allow-Credentials: true`; never use `*` with credentials.
- For `https://...vercel.app` to `https://...onrender.com`, set `SESSION_SAME_SITE=none` on the backend. Cookies are Secure and HttpOnly. Frontend Axios uses credentials and fetches a CSRF nonce before writes. Keep `/api/session/csrf` accessible through your proxy. Allow `X-CSRF-Token`, `X-ETECH-Browser`, `X-Tenant` and `X-Tenant-Host` in preflights.
- Browsers may block third-party cookies even with SameSite=None. The recommended deployment is HTTPS `portal.example.com` and `api.example.com`, with `SESSION_SAME_SITE=lax`, or a same-origin reverse proxy to `/api`. Colleges with unrelated custom domains need a tested same-origin API proxy or must validate browser cookie behavior separately. This release does not install that proxy automatically.
- Cookies are host-only with path `/`, independently selected by frontend origin and college identifier. Production names use the `__Host-` prefix. A session from one college or frontend origin is not selected for another. Platform and college cookies are separate.
- College sessions refresh up to a 24-hour absolute bound; each access cookie lasts at most 12 hours. Platform sessions last 1 hour and refresh within a 2-hour bound. After the absolute bound, sign in again. Logout clears the current cookie; logout-everywhere increments tokenVersion. Password/status/role/MFA changes invalidate previous versions.
- `STAGING_BEARER_AUTH=true` permits non-browser clients only in non-production. It is not a workaround for browsers blocking cookies. Automated tests use their own test-only bearer mode. Do not set production NODE_ENV to test/development.
- Clear stale frontend service-worker caches during rollout if old clients keep sending bearer tokens. Sessions are not silently transferred from localStorage.

## Lockout and authenticator enforcement

`AUTH_FAILURE_LIMIT` defaults to 5. Separate account and IP counters cover password login, password reset requests/links, parent OTP and TOTP. PostgreSQL holds these counters across replicas; existing Redis request limiters remain enabled. Lockout begins at one minute and backs off exponentially; repeated attempts while locked do not extend it. Reset requests count equally for known and unknown accounts. Notification email is attempted asynchronously; real delivery requires a working provider.

College admin Security settings allow unlocking an account and optionally its IP. Do not unlock IPs without checking the request. Platform unlock is available through the platform API; a dedicated platform unlock screen remains pending. College-admin TOTP enforcement supports 0–30 grace days. Platform TOTP remains mandatory. Recovery codes are single-use. Enabling MFA itself increments tokenVersion; a session is issued only for the resulting version.

## Dependency upgrade plan

Prisma CLI and generated client remain at 6.19.3. The current lockfile uses narrowly scoped npm overrides under @prisma/config: deepmerge-ts 8.0.0 and effect 3.22.6. Those transitive fixes address the two vulnerable packages that previously led npm to report four high findings. Both full and omit-dev backend and frontend audits now report zero findings at verification time. No Prisma major upgrade or migration rewrite was performed. At the 69-migration checkpoint, a fresh npm ci, explicit Prisma validation/generation, clean migration of all 69 migrations, and the disposable PostgreSQL integration suite passed with the overrides. Since deepmerge-ts crosses a dependency major version, retain the exact lockfile and retest future changes; the override is not a guarantee of upstream compatibility. Use the following staged procedure for a future supported Prisma upgrade.

1. Preserve this lockfile and take a staging DB/storage backup. Create a separate dependency-upgrade branch.
2. Evaluate a supported stable Prisma major with its matching client and documented configuration/adapter changes; avoid automatic `npm audit fix --force` on production.
3. Generate the new client, run validation, deploy all migrations to a fresh DB and upgrade a copy of an existing DB. Compare schema and row counts; run every unit, integration, tenant-isolation and wallet race test.
4. Verify deployment build/migration jobs, transaction isolation, Decimal serialization, private exports and live staging flows. Repeat full/runtime audits and record remaining paths.
5. Roll out only after those checks pass. If reverting application code, preserve compatible additive columns. For data recovery restore to a separate database and verify before switching traffic. No hosted restore or major-upgrade acceptance is claimed here.

### Daily attendance alerts
Admin → Alerts & Messaging: select an IST daily cutoff (default 17:00) and late-arrival policy (default keep earlier absence and flag). Configure the cutoff later than the last class. Prior to cutoff, no absence message is sent. Whole-day absence means absent in every recorded non-excused period, not proof that all scheduled periods were marked. The job consolidates siblings with consent into one recipient/date notice, then sends corrections if recorded attendance changes later that day or the next day. It does not send new historical alerts. In-flight/uncertain sends are not automatically replayed; review message delivery and contact the parent manually if needed. Existing `attendance-absence` templates must reflect daily rather than per-period alerts; configure the separate `attendance-correction` template in Platform Messaging (Twilio env fallback `TWILIO_SMS_ABSENCE_CORRECTION_CONTENT_SID` / `TWILIO_WHATSAPP_ABSENCE_CORRECTION_CONTENT_SID`). Provider delivery and approved templates still require live verification. Existing attendance rows stay intact; downgrade application code without dropping additive tables.

### Historical attendance import rollout
Apply additive migration 202612190007 before exposing the new import UI. In staging, use synthetic data to verify preview, commit/replay, overlap protection, and undo. Use current-enrollment matches only and resolve legacy data before attempting replacement. Do not roll back the database by dropping import tables: export/review committed batches, undo through the application where safe, or restore a verified backup to a separate database. Preview rows and replacement snapshots contain attendance data; restrict database access and backups accordingly. A preview expires after 24 hours for commit; expiry is not physical deletion. Include preview/snapshot retention in the college privacy review.

### Staff profile rollout
Migration 202612200001_staff_my_profile is additive (two tables and default-off staff exit UI setting). Reuse the current field-encryption key and key rotation configuration. Bank/identity numbers are encrypted at rest, responses display only the last four characters, and tenant exports omit their ciphertext. Keep access to backups restricted. Admin approval requests retain masked summaries and audit history; reviewed payload ciphertext is cleared. Confirm staff profile and private photo URLs on staging. Approved salary proposals are informational; use the existing HR payroll draft/review/publication workflow to actually pay new amounts. Published payslips are unchanged. No new secrets or environment variables are required.

## 69-migration release: payment providers, ERP migration, partner accounts

- The three new migrations are additive. Keep historical migration SQL unchanged and preserve added fields if rolling back application code. Test restoration of a production-like backup before deployment.
- For existing Razorpay tenants, keep their current encrypted credentials and webhook setup. New orders store a provider/mode/credential fingerprint. Do not change providers, keys or mode while any orders, admissions or wallet top-ups require reconciliation. A pending order may require operator reconciliation before switching, and a concurrent checkout/configuration change may require restoring the original credentials.
- Cashfree and PayU are opt-in: `ENABLE_ALTERNATIVE_PAYMENT_GATEWAYS=false` and `ALLOW_ALTERNATIVE_LIVE_PAYMENTS=false` by default. For a disposable test college only, enable the first flag, set `PUBLIC_API_URL` to the HTTPS backend origin **without /api**, select provider and test mode under Online Payments, and enter sandbox merchant credentials. Cashfree uses client ID/secret and the raw-body signature; PayU uses merchant key/salt with hosted checkout plus authoritative verify API. Configure the provider callback/webhook paths `/api/online-fees/webhook/<tenantId>` (fees/admissions) or `/api/canteen-webhooks/<tenantId>` (wallet). The backend verifies signatures and stored order ownership and amount before existing settlement. Reject unsupported PayU surcharge/split configurations.
- Rebuild frontend using `VITE_ALTERNATIVE_PAYMENT_SCRIPT_ORIGINS` and `VITE_ALTERNATIVE_PAYMENT_ORIGINS` with exact approved provider origins, keeping existing Razorpay and storage origins. Configure provider-side allowed frontend domains. PayU checkout opens a separate tab; return to the portal and refresh status.
- Configuration save is not proof that money moves. Validate provider sandbox credentials, captured payment, duplicate callback/client confirmation, interrupted checkout, declined payment, external refund/dispute, wallet refund and reconciliation in all three flows; test CSP in a real browser. Alternative-provider refunds initiated outside this ERP or ambiguous settlement responses need manual reconciliation. **Keep the live flag off until finance/security sign-off.** The test suite uses synthetic provider responses, not live keys. Existing Razorpay subscription billing is not migrated.
- Provider documentation: https://www.cashfree.com/docs/payments/online/web/redirect ; https://www.cashfree.com/docs/payments/webhooks ; https://docs.payu.in/docs/hosted-checkout ; https://docs.payu.in/reference/verify_payment_api ; https://razorpay.com/docs/webhooks/
- ERP Migration: college admin maps source columns, previews and corrects every rejected row before committing. Up to 200 rows and 5 MB per batch; no spreadsheet passwords. Fees are prior-year unpaid opening balances only, not historical transactions. Download row/error CSV and reconcile counts. Do not use a real customer's personal data in QA.
- Partners authenticate through platform login and mandatory MFA; platform owner provisions and disables partners. Partner invites expire after seven days and are single-use. An invited college owner completes signup and chooses their own password. Partner access is limited to its portfolio metadata and notes; no support impersonation, students, fees or subscription controls. Existing college branding remains managed by the college/owner; DNS and TLS require deployment configuration.

### Current security audit results (20 December 2026)

- Backend full and omit-dev: 0 npm audit findings each. Frontend full and omit-dev: 0 each.
- Prior advisory references: https://github.com/advisories/GHSA-ggr8-5vv4-36mx and https://github.com/advisories/GHSA-7589-6fvf-x4pw. Follow the upstream Prisma upgrade documentation at https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7 when replacing the tested overrides.
- Zero dependency findings are not a guarantee of security. Keep regular audit/CI and staging acceptance. Do not disable TLS verification or force a major upgrade.

### Release compatibility and missing API routes

A successful Vercel build is not proof that Render is running the same release.
The API now publishes a route fingerprint and schema revision in `/api/health`.
The frontend checks them before mounting tenant and authenticated screens. If
the server cannot be reached, its migrations are not ready, or its routes differ,
the portal shows a retry screen instead of requesting data from an incompatible
API. Marketing and the static demo remain available when not inside a college.
A specific unexpected missing endpoint still produces a visible warning; ordinary
missing-record 404 responses retain their existing behavior.

After modifying backend route registration or adding a Prisma migration, from
`college-saas/backend` regenerate the committed contract:
`node scripts/audit-api-routes.js --write-contract`. Review unmatched calls,
run `npm run audit:routes`, backend and frontend tests, and production build.
The CI audit fails if the committed frontend contract is stale. The fingerprint
matches route registration and migration names, not request/response schemas or
every dynamically generated endpoint; browser and workflow tests remain required.

Use /api/health or /api/ready as the backend health-check path; both return HTTP
503 directly until migrations are ready (no redirect).

Deploy the backend and its additive migrations before publishing the matching
frontend, ideally in staging or during a maintenance window. A different
fingerprint, even if only additive routes changed, intentionally blocks the
old/new mismatch. Verify the public health response and CORS from
`college-saas/frontend` using:
```
node scripts/verify-hosted-api.mjs https://api.example.com/api https://portal.example.com
```
Set the actual backend API URL and exact trusted frontend origin; do not include
secrets. This check sends only health GET and login OPTIONS, not a login or any
write. A passing preflight does not prove browser cookie delivery, real payment
or messaging operations. Verify those separately with synthetic staging accounts.
