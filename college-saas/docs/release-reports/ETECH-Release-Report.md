> Historical report for the 63-migration checkpoint. For the current 69-migration release, see [docs/release-reports/ETECH-Remaining-Phases-Report.md](ETECH-Remaining-Phases-Report.md).

# ETECH (Campus Cloud) — continuation release report

**Prepared: 19 December 2026.** This release extends the existing PostgreSQL ERP, including the previously delivered cashless canteen code; it does not replace it with a new application. The source package is a tested local checkpoint, not a certification that every requested item or live integration is complete. No production database or hosted deployment was changed.

## 1. Sessions and login

- College and platform browser sessions use independent HttpOnly cookies, with Secure production cookies, configurable SameSite and host-only paths. The frontend sends credentials and obtains a CSRF token for browser writes. Tenants and origins select separate cookies. Non-browser signed integration routes retain their existing verification. Bearer mode is restricted to tests and explicit non-production staging use.
- College session access lifetime is at most 12 hours, refresh bounded to 24 hours. Platform access lifetime is one hour, refresh bounded to two hours. Existing tokenVersion enforcement and logout-everywhere remain; MFA/session revocation behavior is tested against PostgreSQL.
- Shared PostgreSQL login counters protect login, reset, OTP and authenticator flows by account and IP, with configurable threshold (default five), exponential backoff, generic failure responses, audit events and asynchronous notification attempts. Existing Redis rate limiters remain. College admin unlock UI and a platform unlock API are included; the dedicated platform UI is still pending.
- College admin MFA enforcement includes a configurable grace period and recovery codes. Platform MFA remains mandatory. Security and deployment documentation explains cookie migration and configuration.
- CSP accepts configured API, image, storage and payment origins. Vercel supplies response-level framing, object and base URI restrictions. The tests check policy construction, not real Razorpay Checkout.
- Prisma CLI and generated client verified at 6.19.3. Registry audits still identify four high findings in the backend Prisma/config dependency tree, including in the runtime audit. No risky major upgrade was forced. The security guide documents a staged upgrade.

## 2. Fees and scholarships

- Received scholarship money (not a pending or sanctioned amount) offsets unpaid fees. Allocation is calculated in integer paise: college fee first, remaining principal heads in stable creation/id order, then late fines. Installments apply principal relief in sequence. Credit is capped at outstanding charges; an unused award is reported separately rather than converted into a cash refund or moved into another academic year.
- Student, parent and accountant summaries, fee reports, defaulter export, online settlement and manual payments use scholarship-aware balances. New payments store the scholarship allocation used when the receipt was generated. Historical receipts are not rewritten.
- Scholarship award creation supports tenant/account-scoped request references. Scholarship receipt updates are absolute values. Manual payment collection accepts an idempotency key, checks the original input, records the audit event transactionally and returns the existing receipt on same-input retry; changing that input with the same key returns conflict. The updated accountant page supplies a stable key on submission retries. Older API callers may still submit without a key for compatibility.
- Property-style tests cover 5,000 deterministic randomized fee states in paise, including adjusted charges, payments, fines and refunds reflected in current balances. They prove the allocation equations for valid input states; they are not 5,000 end-to-end financial workflow runs. Actual PostgreSQL integration covers an award of ₹700 with ₹600 received on a ₹1,000 fee, rejection of excess payment, retry, conflict, cross-tenant access, stored receipt balances and cleared defaulter list.

## 3. Academic programs and privacy

- Extend existing branch settings for Diploma, B.Tech, M.Tech, MBA, Degree and Other, and one/two/three terms per year. Program labels and filters were propagated through selected dashboard, student, subject, timetable, exam, fee and report/export views. Existing cohort rules remain.
- Published result snapshots preserve the results students previously saw when a draft or grading policy changes. The academic progress feature calculates grade-point/percentage summaries, SGPA/CGPA, recorded backlogs and configured eligibility from published results, with role and tenant checks. Admin backlog clearance requires a reason and explicit republishing. The correction sets the examination component from the new total; confirm this workflow matches college-specific component rules before relying on it for official transcripts.
- Integration fixtures exercise Diploma, B.Tech, M.Tech and MBA in one college, a second tenant, publication and republishing behavior, parent permissions and privacy actions. A separate migration upgrade test preserves an existing published mark of 70, grade B, grade points 8 despite a changed current grading policy.
- Privacy export/anonymisation covers selected tenant-scoped models, known free-text and document references. Known owned storage objects are queued for deletion, with a status report; unknown/shared references require manual review. Financial and audit records are retained. Exports contain file references, not all external file bytes. Reports explicitly flag incomplete coverage. This is not a statement of legal compliance.

## 4. UI, Telugu and performance

- Shared Telugu dictionary and language-aware labels across student, parent, faculty and accountant pages. The missing-key check covers explicit LocalizedText literals in those directories; dynamic/API text, some attributes and shared screens can remain in English.
- Shared DataTable row-action menu and selected custom tables: Edit first when present, other actions in a popup, destructive actions last in red with confirmation. Existing custom content is preserved rather than dropped. Selected direct tables get scroll containers; common touch targets and responsive header styling were improved.
- Route-level lazy loading and corrected imports keep the initial production entry below the requested 500 KB threshold. The measured entry is 355,998 bytes plus the 215-byte initial theme script, totaling **356,213 uncompressed bytes** (main entry gzip approximately 110.33 KB). Largest separately listed lazy chunk: AdminDashboard, 385.06 KB. The build script checks the entry budget. Shared loading skeletons and empty states are included.
- Headless Chromium tests at 390×844 with mocked API fixtures passed six screens: student fees, parent home, faculty classes, accountant records, student academic progress, and admin student management. They verify no document overflow, no page runtime errors, visible button touch heights and, on the admin screen, menu Delete placement/color/confirmation. They are not full real-device or authenticated production UI tests.

## 5. Migrations

Current source contains **63** migration directories. Five additive migrations extend the 58-migration canteen baseline:

| Migration | Change |
| --- | --- |
| 202612190001_login_protection | LoginAttempt table, shared counter indexes and Tenant.adminMfaEnforceAt |
| 202612190002_scholarship_receipts | Payment.scholarshipApplied, optional ScholarshipAward request key with scoped uniqueness |
| 202612190003_result_snapshots | Mark.publishedResult JSON and backfill of existing published grades |
| 202612190004_privacy_file_tasks | PrivacyFileDeletion table, tenant/student relationship and scoped reference uniqueness |
| 202612190005_manual_payment_idempotency | Optional Payment.requestKey and unique tenant/request-key index |

The upgrade from 58 to 63 migrations passed in a disposable database; clean deployment of all 63 also passed. These additions do not require dropping existing fee or marks data. Back up the real database and object storage before deploying. Preserve additive columns if application code must be rolled back. If prior deployed migration checksums differ, review them with the DBA; do not manually modify Prisma migration history. No production migration/rollback was performed.

## 6. Commands and verification

Commands executed against local synthetic fixtures and disposable PostgreSQL only. Per-phase validation/build gates ran after security, money, academics and UI integration, followed by the final gate. The final results supersede earlier counts.

| Working directory / command | Result |
| --- | --- |
| backend / npx prisma validate | PASS |
| backend / npx prisma generate | PASS, Prisma 6.19.3 |
| backend / npx prisma migrate deploy | PASS, all 63 migrations on an empty disposable DB |
| backend / NODE_ENV=test npm test | PASS, 121 tests, 0 failed/skipped |
| backend / CONFIRM_DISPOSABLE_POSTGRES=YES NODE_ENV=test node --test --test-concurrency=1 tests/postgres/*.integration.js | PASS, 21 tests including nested cases, 0 failed/skipped |
| Separate disposable upgrade from previous 58-migration source | PASS, all 63 completed; legacy published grade preserved |
| backend / CONFIRM_DISPOSABLE_POSTGRES=YES npm run test:postgres:three-colleges | PASS, support/read/write isolation, authorization, ticket replies and notifications, demo intake, library fines |
| frontend / npm test | PASS, five scripts: site mapping, memo, dark mode, CSP origin and Telugu literal-key checks |
| frontend / npm run build | PASS; entry 356,213 bytes with initial theme, below 500,000 |
| frontend / CHROMIUM_PATH=/tmp/chromium npm run test:mobile | PASS, six fixture browser screens |
| backend / npm audit --json | 4 high, 0 critical |
| backend / npm audit --omit=dev --json | 4 high, 0 critical |
| frontend / npm audit --json and npm audit --omit=dev --json | 0 reported vulnerabilities in both |

The named browser test can be repeated after building by installing Playwright Chromium or setting CHROMIUM_PATH to an installed compatible executable. Use a disposable PostgreSQL database URL and the documented test-only confirmation for integration scripts. Do not point tests at customer records. Audit results depend on the registry advisory database at query time.

### New / extended tests

- backend/tests/browser-session.test.js — cookie scope/flags, CSRF, lockout backoff, MFA grace.
- backend/tests/postgres/browser-login.integration.js — real HTTP login, cookie flags/CSRF, revoked sessions, tenant boundaries, lockout/unlock, reset enumeration safety.
- backend/tests/scholarship-allocation.test.js — randomized conservation, deterministic allocation, pending awards, paise precision.
- backend/tests/postgres/scholarships.integration.js — ordinary and retry-protected manual payment behavior, award idempotency and isolation, defaulter export.
- backend/tests/postgres/academic-programs.integration.js — four program types, publication and grading changes, linked parent/student access, scoped privacy actions.
- frontend/tests/contentPolicy.test.mjs, localization.test.mjs and mobile-smoke.cjs — CSP configuration, localized literals, responsive browser fixture checks.
- frontend/scripts/check-bundle.mjs — production entry budget. Existing backend and frontend regression suites remain.

## 7. Deployment changes and limitations

- All active browser users must sign in again; old locally stored bearer tokens are discarded. Existing cookies are not silently converted. SameSite=None plus HTTPS may still fail when third-party cookies are blocked between Vercel and Render. Configure same-site custom domains or a verified same-origin API proxy for reliable access; the source does not automatically install that proxy.
- Read docs/security/SECURITY-AND-DEPLOYMENT.md and docs/setup/TELUGU-SETUP.md before deployment. Configure the documented root, backend and frontend env examples outside the repository. Review frontend CSP origins before rebuilding. Set required production signing keys and encryption keys without committing secrets.
- This release does not change hosted Render/Vercel configuration, push GitHub commits, process real money or contact real students/parents.
- Not verified: live Render/Vercel login/CORS/cookies (including Safari and Android), live/test-account Razorpay Checkout or payment/refund/reconciliation, WhatsApp/SMS/email delivery, production Redis topology, external private storage and file deletion, managed PostgreSQL backup/restore, production load, RFID devices, physical phones/tablets. Mock fixtures and local integration tests do not substitute for those acceptance checks.

## 8. Remaining risks and unfinished scope (priority order)

1. **High — Prisma dependency advisories:** four high findings through prisma, @prisma/config, effect and deepmerge-ts remain in full and omit-dev audits. CLI is declared dev-only but is present in the audited production tree. Complete the staged major upgrade and repeat migration/regression checks; do not disable TLS verification or bypass security warnings.
2. **High — deployment acceptance:** actual cross-origin cookie behavior, CSP against real provider origins, live payment reconciliation, private object access/deletion and backup restore require staging verification before accepting customer data.
3. **High — financial completeness:** the new receipt, award and retry flows are tested, but not every historical fee/fine mutation has mandatory idempotency and transactional auditing. Unkeyed legacy clients can still retry unsafely. Verify every receipt/refund/cohort-change and external reconciliation against real accounting rules.
4. **High — privacy and authorization breadth:** unknown free-text, files, backups, shared references and external data require manual inventory and verification. The added tests use multiple tenants and role restrictions, not an exhaustive route-by-role security certification.
5. **Medium — academics:** program filters and labels cover selected major workflows, not literally every list, notification and search. Existing results are preserved by snapshots; institution-specific pass, component, backlog, transcript and promotion policies still need real fixtures and department acceptance.
6. **Medium — security administration:** dedicated platform unlock screen and user notification delivery remain; shared-counter lockout is not a proof against all concurrent attack patterns.
7. **Medium — polish:** all dynamic Telugu/errors and every custom table action have not been translated or migrated. Only six sampled phone-sized screens were browser-tested; additional role/page/device/browser coverage is required.

This package intentionally reports partial requirements rather than claiming complete launch readiness. It includes source, migration SQL, tests, documentation, lockfiles and environment examples; excludes installed dependencies, compiled bundles, actual environment files and runtime uploads.
