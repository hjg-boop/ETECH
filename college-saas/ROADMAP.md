# Version 2 roadmap

## How to build v2 safely (process)
1. **Never develop on the live site.** Keep three environments: local -> staging (separate Render + Vercel + a
   separate test database) -> production.
2. **Git:** `main` = what is live. Work on a branch per feature (`feature/online-fees`), open a pull request,
   run `npm test` (backend) and `npm test` (frontend), merge, tag a release (`v1.0`, `v2.0`).
3. **Database changes:** every schema change ships with a small migration script and is tried on a copy of
   production data first. Always snapshot the database before deploying.
4. **Feature flags per plan:** new modules go behind `config/plans.js` features so you can sell them as
   upgrades and switch them on for one pilot college first.
5. **Release in small steps** (weekly), each one tested with 2-3 pilot colleges. Roll back = redeploy the
   previous tag.

## What to build first (suggested order)
| # | Feature | Why |
|---|---|---|
| 1 | **Email + SMS/WhatsApp** (password reset, signup verification, enquiry alerts to admin, fee reminders) | Reset is broken in production without it; biggest trust gap |
| 2 | **Online fee payment** (each college connects its own Razorpay account; money goes to the college) | Most requested by parents; payments land in the same receipts/history |
| 3 | **Parent login/portal** (attendance, results, fee dues, notices for their child) | Attracts parents; reason to choose the college |
| 4 | **Private files + backups + per-college data export** | Needed for trust and DPDP compliance |
| 5 | **Editable inner pages** (Academics, Placements, Campus Life, About) per college | Today only the homepage is fully editable |
| 6 | **Support tools for you:** impersonate-with-audit, limit overrides UI, invoices/GST | Run the business smoothly |
| 7 | **Mobile app / PWA**, push notifications | Daily use by students and parents |
| 8 | **Analytics** (admissions funnel, fee collection, attendance trends) | Sells the Growth/Enterprise plans |

## Business items alongside the code
Terms & privacy policy, GST invoices, support email/WhatsApp, pilot colleges with written feedback,
real pricing (`backend/config/plans.js`).

## Status after the latest round
Done: email wiring, parent alerts, parent login, result publish control, legal pages + consent, data export,
insights, PWA, limit overrides.
Not done yet: online fee payment, private/signed file URLs, hall tickets / report cards / bonafide PDFs, editable inner
pages, email verification at signup, super-admin impersonation, Telugu UI and dark mode, a native mobile app.

## Status after round 3
Done: online fee payment (college's own Razorpay), private signed files, hall tickets + report cards, editable inner pages,
signup email verification, super-admin support mode, dark mode.
Still open: native mobile app, Telugu UI, refunds from the portal, email/SMS templates per college, bank reconciliation,
signed URLs for Cloudinary-hosted files.

## Status after round 3
Done: online fee payment (per-college Razorpay), signed private uploads, hall tickets and report-card PDFs, editable
inner pages, signup email verification, support mode (impersonation), dark mode, Transport page restyle.
Still open: real-device testing of everything above, native mobile app, Telugu UI, refunds for online payments
(done in the Razorpay dashboard for now), GST invoices for subscriptions, per-college custom domains UI.
