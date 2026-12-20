# ETECH / Campus Cloud — final security and UI polish release
20 December 2026. Source-only delivery. Previous release: ETECH-Remaining-Phases-Release.zip (69 migrations). All previous source files retained. No production database, GitHub branch or hosted deployment was changed.

## Security fixes

The four previous high audit findings were transitive findings in the Prisma CLI/config dependency chain. The backend package pins scoped overrides under @prisma/config to deepmerge-ts 8.0.0 and effect 3.22.6. Prisma CLI and client remain 6.19.3. A clean npm ci, explicit generation and schema validation succeeded, all 69 migration files ran on a fresh disposable database, and backend unit/contract and PostgreSQL integration tests passed. Full and runtime npm audit results for both packages showed 0 reported vulnerabilities. The fixes address the vulnerable versions without forcing a Prisma major upgrade. The deepmerge-ts override crosses a dependency major; future lockfile changes need the same regression gate and eventually a supported upstream upgrade.

Sources: https://github.com/advisories/GHSA-ggr8-5vv4-36mx and https://github.com/advisories/GHSA-7589-6fvf-x4pw; https://www.prisma.io/docs/guides/upgrade-prisma-orm/v7. Zero audit findings are not a comprehensive penetration test or guarantee of security.

## Telugu UI

- Added centralized Telugu catalog (te-polish.js), including payment, attendance, academic, mentoring, exams, placement, employment, staff workflow and common navigation labels. Four requested role panels and shared routes used by those panels were the main scope; all role sidebar labels included.
- Static text, conditional labels, parameterized strings, translated attributes, common statuses, modals, confirmation dialogs, notifications and known API errors. Template interpolation retains names, roll numbers, dates and financial values. Language changes do not change submitted select values. Explicit key test verifies 1,201 source keys and sidebar labels. User-entered free text and institution/course names remain as entered. Acronyms such as UPI/CGPA remain recognizable.
- Unknown API error text receives Telugu status guidance plus the exact original message for diagnostic context. These details are not claimed to be fully translated. Some arbitrary dynamic backend messages, old platform/admin-only page content and third-party screens/PDFs have not received an exhaustive translation review. Real phone and assistive technology validation remains necessary.

## Row actions

The shared TableActions component identifies English/Telugu Edit labels, preserves forms, buttons requiring confirmation, links and primary actions, and places secondary commands in an overflow menu. Destructive commands are last, red and confirmed. Existing record-specific/typed confirmations are retained, and duplicate confirmations removed where appropriate. Popups support Escape and arrow-key navigation, visibility in a scrollable table, and 44px action controls. Single purposeful primary actions, read-only file/contact links and inline input/form controls stay visible rather than becoming inappropriate menu entries.

AST-based table regression test scans 66 static table definitions, 37 explicit row command buttons and 12 DataTable action column definitions. It reports zero unwrapped explicit table command buttons. This is source coverage, not a claim that every action on every role was exercised with realistic production data.

## Verification results

| Verification | Result |
|---|---|
| Backend clean npm ci + Prisma validate and generate | Passed; 6.19.3 |
| Prisma migrate deploy | Passed; all 69 additive/history-preserved migrations |
| Backend npm test | 130 passed, 0 failed |
| PostgreSQL integration (disposable database) | 29 passed, 0 failed |
| Frontend npm test | Seven test scripts, all passed, including new AST table audit and enhanced localization test |
| Frontend npm run build | Passed; 475,454 uncompressed entry JS bytes plus 215-byte theme script (<500,000) |
| Backend npm audit and npm audit --omit=dev | 0 and 0 findings |
| Frontend npm audit and npm audit --omit=dev | 0 and 0 findings |
| Local Chromium against built app, actual local API and disposable DB | 21 visits; 119 HTTP 200 API responses; zero reported route/API/page issues |
| Telugu layout checks | 20 role/page checks at 390px viewport; zero document horizontal overflow and identical select option values after language switch |
| Edit/Delete menu mutation | Edit opens expected modal; cancellation preserves department; Escape dismisses popup; actual delete of empty disposable department returned 200 and left original Science department unchanged |

Commands: backend npm ci; npx prisma validate; npx prisma generate; npx prisma migrate deploy; NODE_ENV=test npm test; CONFIRM_DISPOSABLE_POSTGRES=YES NODE_ENV=test node --test --test-concurrency=1 tests/postgres/*.integration.js (use disposable DB URL only); npm audit --omit=dev --json; npm audit --json. Frontend npm test; npm run build; the two audit commands. Browser harness: build with local VITE_API_URL then run SIDEBAR_POLISH_ONLY=1 SIDEBAR_ROLES=admin,student,parent,faculty,accountant,platform_admin node tests/sidebar-api-smoke.cjs with disposable DB and optional CHROMIUM_PATH.

No new migration is required for the polish changes. The preceding 66-to-69 populated database upgrade was verified in the previous delivery. Both package lockfiles must be kept; npm ci is the supported reproducible install. Do not use npm audit fix --force on the production repository.

## Remaining acceptance / risks

1. Deploy to a staging environment first. Verify actual Render/Vercel versions, environment configuration, Redis, login cookies/CSRF, private storage and managed backup restore. No hosted deployment or live data access performed.
2. Live Razorpay, Cashfree and PayU captures/refunds/reconciliation, actual WhatsApp/SMS/email delivery and RFID/biometric hardware require provider credentials and controlled acceptance tests. Keep alternative live payments off until reconciliation and financial sign-off.
3. The current dependency audit is clean, but review scoped overrides at future updates and keep regular security testing. Package installation still reports non-security deprecation/install-script notices; explicit Prisma generation passed.
4. Unknown server diagnostics are bilingual (Telugu guidance + exact detail). Not all arbitrary dynamic messages, generated docs or every admin/platform-only page are fully translated. Targeted mobile simulation is not a real phone check.
5. All detected explicit table command buttons use shared row action treatment; the browser mutation check is on a disposable department, not exhaustive mutation tests for every role/table. Form controls, read-only links and appropriate sole primary actions remain inline.

The ZIP excludes node_modules, build output, logs, real .env files and credentials. It includes the existing source and tests, migration history and environment examples, plus the revised documentation.
