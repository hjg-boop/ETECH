> Historical checkpoint before the security and UI polish release. The four Prisma-chain audit findings were subsequently resolved locally; see [docs/release-reports/ETECH-Final-Verification-Report.md](ETECH-Final-Verification-Report.md).

# ETECH / Campus Cloud — remaining phases release
**20 December 2026 • source release • local verification only**

Baseline: ETECH-Staff-Profile-Release.zip (66 migrations). This delivery extends that source, preserves every baseline file, and contains 69 migrations. It does not deploy or modify any live database. Earlier dated reports describe their own checkpoints, not today's migration total.

## Delivery scope

| Area | Result |
|---|---|
| Phases 1–5 | Preserved: route audit and fixes, data-driven hostel/transport menus, attendance day flow, historical attendance import, staff My Profile. See docs/release-reports/PROGRESS.md and the dated reports for prior verification. |
| 6 — payment gateway | Existing college Razorpay flows extended with Cashfree and PayU adapters for fees, admissions and wallet top-ups. Local mocked callback and database tests pass. Alternative providers and live mode default disabled. Platform subscription billing remains Razorpay. |
| 6 — migration | College-admin cross-ERP Excel/CSV column mapping, dry run, error-row download, reconciliation, atomic idempotent commit, existing tenant boundaries. |
| 6 — login | College-code entry and correct college login; configured college subdomains land on branded login; public college home remains /home. Platform login is separate. |
| 7 — UI | More Telugu keys and dynamic messages, more shared action menus, mobile targets and existing per-role theme retained. Four targeted role pages passed 390px Chromium overflow check. Exhaustive dynamic/server translation and every bespoke table remain partial. |
| 7 — white label | Retain existing college logo, colours and domain support. Added restricted partner portfolio, single-use signup invitation, notes, MFA, audited enable/disable and revocation. No partner access to unrelated colleges, student records or fee data. |
| 7 — documentation | Active migration counts updated to 69, prior checkpoints marked historical, env examples, security/deployment guide, Telugu setup and PROGRESS updated. |

## New additive migrations

- 202612200002_payment_gateway_adapter: per-tenant gateway mode, provider and credential fingerprint for online fee/admission orders and canteen top-ups, encrypted checkout session field.
- 202612200003_erp_import: ErpImportBatch with tenant/digest uniqueness, imported opening balance marker on StudentFeeAccount.
- 202612200004_partner_portal: partner/disabled flags on PlatformAdmin, partner assignment/notes on Tenant, PartnerInvite with hashed single-use code and expiry.

No existing migration is intentionally removed. Existing payment records default to Razorpay. Back up the database and storage; deploy pending migrations before starting the API. Roll back application code only after checking compatibility; restore into a separate database for a full rollback, never delete migration history.

## Implementation boundaries and decisions

- Alternative gateway adapter normalizes verified money to integer paise and uses the existing fee settlement/wallet transaction logic. New orders are bound to the merchant configuration. Cashfree uses signed raw callbacks and provider API lookup; PayU hosted checkout uses signed form callbacks plus authoritative verify. Tests use fake provider responses. A config-save response is not proof of provider acceptance. Cashfree and PayU live payments should stay off until actual captures, cancellations, source refunds, external refunds/disputes and settlement reporting pass. External refunds/disputes are not fully automatically mapped; provider fetches do not reliably establish previous external refund history. Configuration/checkout races can require reconciliation under the original credentials; pending/abandoned orders may block a provider switch. Duplicate webhook/client confirmation is tested, but distinct payment creation retries can still require finance reconciliation. PayU supports basic INR checkout only, uses a new tab, and may require refreshing the portal status; ambiguous refund responses need manual review.
- ERP migration: up to 200 rows, 5 MB per batch; complete valid batches are atomic. Rejected CSV contains row number and reason (not copied private source data). Parent import maps the linked child; later sibling links can be added with the same account. Privileged staff accounts are not bulk-created. Fee import handles prior-year *unpaid* opening balances, not paid receipts. Random initial passwords are not disclosed; user needs existing password reset; automated invites are not included. Same email is allowed in separate tenants under the existing tenant identity model; no other tenant's email membership is revealed.
- Partner portfolio uses an explicit assigned tenant relation. An owner accepts the normal signup terms and supplies a code that expires in seven days. Partners have MFA and may not use platform operator endpoints. Partner commissions, billing, delegated custom-domain provisioning, and full reseller automation are out of scope.
- Telugu coverage check covers literal keys in the four requested role directories. Dynamic server errors, legacy components and user-authored text are not completely translated. Shared menu refactoring intentionally leaves some bespoke workflows unchanged rather than breaking actions. Real phones and assistive technology are not verified.

## Verification evidence

All final source tests below passed, using a disposable synthetic PostgreSQL database, not production. Re-run on staging before release.

| Command (working directory) | Observed result |
|---|---|
| backend: npx prisma validate | PASS |
| backend: npx prisma generate | PASS |
| backend: npx prisma migrate deploy | PASS, all 69 on fresh DB |
| backend: NODE_ENV=test npm test | PASS, 130 tests, 0 failures (includes literal Express route audit) |
| backend: CONFIRM_DISPOSABLE_POSTGRES=YES NODE_ENV=test node --test --test-concurrency=1 tests/postgres/*.integration.js | PASS, 29 tests, 0 failures; use only disposable DB |
| frontend: npm test | PASS, six test scripts |
| frontend: npm run build | PASS after final UI fixes; 380,709-byte entry JS plus 215-byte theme script; entry under 500,000 bytes |
| Populated schema upgrade from 66-migration baseline | PASS, 69 migrations; preserved selected attendance JSON, owner, published payslip, existing fee and old gateway/administrator fixture data |
| frontend: SIDEBAR_RELEASE_ONLY=1 SIDEBAR_ROLES=admin,student,parent,faculty,accountant,platform_admin node tests/sidebar-api-smoke.cjs | PASS with built local frontend, real local API, disposable PostgreSQL and Chromium; eight screen visits, 36 API responses all HTTP 200; no reported page/route/permission errors. Four Telugu screens at 390 CSS px had 0 document-level horizontal overflow. Synthetic signed session cookies; real hosted login not tested by this browser harness. |

Phase 6 gate: 130 backend, 27 PostgreSQL integration, 6 frontend scripts and build passed. Phase 7 gate: 130 backend, 28 PostgreSQL integration, 6 frontend scripts and build passed. Final gate added two-provider integration coverage and passed 29 PostgreSQL integration tests; frontend test/build rerun after final college-code and signup adjustments.

### Added or updated tests
- Gateway integer-paise conversion, signature validation, provider/mode/credential binding, webhook/client settlement and replay.
- Cashfree and PayU signed callbacks for tuition fee, admission and canteen wallet, repeated callbacks and foreign-tenant attempts, using mocked authoritative provider fetches.
- ERP column mapping/preview, commit and retry, historical opening balance, tenant separation and parent/staff import.
- Partner MFA/session and role restrictions, two-partner portfolio isolation, one-use invitation, note write isolation, disabling and token revocation.
- Environment-driven CSP origin checks and Telugu literal-key checks; targeted Chromium college-code and mobile Telugu checks.
- Existing security, fee balance, attendance, staff and canteen regression suites preserved.

### Dependency audit
Both packages: npm audit --omit=dev --json and npm audit --json run against the installed lockfiles. Frontend: 0 reported vulnerabilities in both. Backend: 4 high, 0 critical, in both reports: prisma, @prisma/config, deepmerge-ts and effect, the Prisma CLI/config chain. The CLI is currently a production-installed dependency because Render executes migrations, so these findings cannot simply be called dev-only. The report offered a breaking Prisma 7 upgrade. Keep Prisma 6 for this tested release; isolate migration tooling from the API runtime where practical. Upgrade on a separate branch with generated client, fresh and populated shadow databases, integration, tenant isolation and backup/restore acceptance before deploying; never force-upgrade the core ORM on production.

## Remaining risks, in priority order

1. **Production launch gate:** deploy the release to staging with all 69 migrations, verify managed backup restore and environment configuration, Redis, cookie/CORS/CSRF, email/MFA, private files and tenant boundaries. No actual Render/Vercel, storage or managed restore was verified here.
2. **Financial:** cashfree/PayU actual sandbox/live payments, CSP checkout, signature payload variations, external refunds/disputes, reconciliation and source refunds need testing. Leave live flag off. Razorpay live and actual payment reconciliation likewise unverified.
3. **Backend dependency findings:** four high severity Prisma-chain audit findings; staged upgrade required.
4. **Provider/hardware:** real SMS, WhatsApp, email delivery, RFID/biometric devices, PWA installation, real Android/iOS layouts remain unverified.
5. **Polish:** full dynamic Telugu and every bespoke table action are not complete. Partner management is a restricted onboarding/portfolio flow, not a full reseller billing system. Full legacy-page/mutation coverage requires additional QA.

## Deployment notes

Read docs/security/SECURITY-AND-DEPLOYMENT.md and docs/setup/TELUGU-SETUP.md for env names and operational steps. New imports and partner accounts are opt-in workflow changes. Existing payment configuration and accounting records are retained by the migrations. College subdomain root now lands at login, with the public website at /home. No Git push or hosted deployment was performed. The archive contains all source, migration files, lockfiles, tests and example environment files, not node_modules, built dist or actual environment files.
