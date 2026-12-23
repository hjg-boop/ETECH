# Repository restructure — verification report

Base: ETECH main commit `6e11c1e8ecc66d551664346c1a12e5fc1e287fab`.

## Changes

- Reorganized 152 backend route/controller/domain-service files into 12 business modules.
- Reorganized 173 frontend page/component files into feature folders and shared component domains.
- Moved 37 documentation files into categorized docs, added a documentation index and a repository guide.
- Rewrote 1,740 resolved local path references and adjusted path-sensitive test fixtures. Verified 437 runtime source files against their original source with only path-literal rewrites.
- Added the AST-based structure check to the real CI workflow and its deployment template. This checks static imports, deployment entry paths and documentation links.
- Kept the hosting package roots, existing entry points, lazy route loading and API contract. Corrected the Render Blueprint repository-relative root path and deployment instructions.
- Prisma schema, all 70 migration directories and both package lockfiles are byte-identical. No new dependency, migration, environment variable, role permission or API URL is required. The two old repository-root archive artifacts were left untouched.

## Verification

All results below are local, using a clean source snapshot and isolated synthetic records. No production credentials or database were used.

| Command / check | Result |
| --- | --- |
| npm ci (backend and frontend) | Passed |
| npm run db:generate (Prisma 6.19.3) | Passed |
| npm run db:validate | Passed |
| npm run db:migrate:deploy against disposable PostgreSQL 16.16 | All 70 migrations applied |
| npm test (backend, database tests enabled) | 147 passed, 0 failed, 0 skipped |
| node --test --test-concurrency=1 tests/postgres/*.integration.js | 29 passed, 0 failed, 0 skipped |
| npm run audit:routes | Passed: 726 Express routes, 431 matched literal/resolvable calls, 153 dynamic calls requiring runtime coverage; zero unmatched literal routes; API contract matches |
| npm test (frontend) | All 10 test scripts passed |
| npm run build (production, synthetic local API URL) | Passed: 499,227 bytes total entry scripts, below the 500,000-byte budget |
| npm run check:structure | Passed: 482 code files, 2,093 static local references and local Markdown links |
| git diff --check | Passed |

The local integration tests include tenant isolation, wallet races and idempotency, permissions, session revocation, fee workflows, program and attendance configuration, and campus operations. The entry bundle has little spare capacity; retain the existing CI bundle budget.

## Outstanding hosted verification

- Browser-side sidebar and layout smoke tests were not run locally: the Chromium download was blocked by the environment. The existing CI browser test remains enabled.
- GitHub Actions, live Render/Vercel, payment-provider delivery, messaging/email, private uploads and backup restore against the deployed environment require their usual acceptance checks. Simulated payment and provider behavior in the integration tests does not establish real provider delivery.
- Keep the existing production database and encryption credentials. No provider settings were changed in the hosted accounts. Review the branch, wait for green CI and then merge. Roll back with a Git revert if necessary; this refactor needs no database rollback.

See [repository structure](../architecture/REPOSITORY-STRUCTURE.md) and [deployment checks](../../deploy/RENDER-VERCEL.md).
