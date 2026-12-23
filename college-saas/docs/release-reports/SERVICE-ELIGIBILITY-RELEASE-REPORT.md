# ETECH continuation report — phases 1–2
Date: 19 December 2026. Baseline: ETECH-Updated-Release.zip; API/frontend contract 1.1.0.

## Delivered
- Phase 1: registered Express method/path inventory, dynamic-call review, route-mismatch response code and friendly deployment banner; corrected staff approval, academic progress, canteen and settings concurrency errors.
- CI: repository-root .github/workflows/route-audit.yml runs route contracts, PostgreSQL tests, frontend tests/build and Chromium sidebar checks.
- Phase 2: effective hostel eligibility (residence or active allocation); bus eligibility (flag); student menu/direct-route guards and linked-child parent tabs plus API checks.
- Data consistency: transactional allocation/profile/fee updates; explicit correction of legacy mismatches; warn admin, warden and fee users about missing or inconsistent service data.
- Current-year service corrections release allocations and remove eligible unfunded fees only. Paid, scholarship-funded, installment-linked and committed online-order charges are retained and flagged. Old fee history is not changed by residence edits.
- Added two-tenant integration tests for route/permission/settings races and service access, allocation, fee retention, correction and audit; frontend eligibility tests and real browser coverage.
- No new database models or migrations; all 63 existing migrations applied on disposable PostgreSQL. No new runtime dependencies or real secrets.

## Verification (local)
| Check | Result |
| --- | --- |
| Prisma validate / generate / migrate deploy | Passed; 63 migrations |
| Backend npm test | 123 passed, 0 failed |
| PostgreSQL integration (isolated database) | 23 passed, 0 failed |
| Frontend npm test | 6 scripts passed |
| Frontend production build | Passed; 358,925 bytes entry and initial-theme JS, below 500 KB |
| Static route inventory | 656 registrations; 524 call sites: 407 matched, 117 computed/unresolved, zero literal unmatched |
| Chromium / real Express / PostgreSQL | Passed: 340 visits, 22 personas, 1,660 responses all HTTP 200, 0 issues; direct URL and linked-child tab assertions passed |

## Changes to expected behavior
- Allocating hostel or bus service now applies the configured current-year fee, if present. Noneligible direct URLs show a clear access message. Duplicate hostel allocation is rejected; use profile correction before reassignment.
- Deploy backend before frontend; update any explicitly configured VITE_EXPECTED_API_VERSION to 1.1.0. No production database, GitHub branch or deployed service was changed.

## Remaining risks / next checkpoint
1. Unverified live: Render/Vercel connectivity, real Razorpay, WhatsApp/SMS/email delivery, storage, managed backup restore and physical phones. GitHub Actions workflow is supplied, not remotely executed.
2. Static computed calls and unexercised mutation paths are not covered by a sidebar initialization sweep. Legacy protected charges and missing templates need accountant review.
3. Phases 3–7 remain pending: period carry-over and consolidated absence alerts; historical attendance import; staff My Profile; gateway adapters/ERP migration/college code login; full Telugu/table/white-label polish.
4. See docs/release-reports/PROGRESS.md for exact restart point. This is a tested partial release, not a claim of full production readiness.
