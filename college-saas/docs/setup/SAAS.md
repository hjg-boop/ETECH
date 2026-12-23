# Multi-tenant College SaaS

Tenant middleware resolves the college from the signed session or public portal address. Prisma queries scope records by college, and composite foreign keys prevent links between colleges. The platform operator uses separate authentication and audit records.

See [setup and deployment](../../README.md) and the [PostgreSQL cutover guide](../../database/postgres/POSTGRESQL_CUTOVER.md).

## Website & Branding (admin-editable public site)

Admin sidebar -> **Website & Branding**. Each college edits its own public site, live on save:
logo, college name, contact details, main/accent colours (the whole site and dashboards re-theme),
tagline and intro, **scrolling highlights bar**, homepage **slider** (up to 8 images), about text,
chief patron/chairman card, "numbers at a glance", **events/achievements posters**, **recruiter logos**,
**rankings & accreditations carousel**, "why choose us", vision/mission and social links.
Fee amounts are edited under Academic Management (fee heads) and show on the public Fee Details page.
Security: all content passes `utils/siteContent.js` (length caps, list caps, only http(s)/`/uploads`
URLs so `javascript:` links are impossible, primary colour must be dark enough for white text).
New colleges start with **example content** (slider, highlights, about, numbers, why-us) built from their
name, flagged in the editor with a "sample content" banner until the admin saves their own. Existing colleges
can load it with **Fill with example content**. No fake recruiter/accreditation logos are ever generated.
**Admissions enquiries:** the public homepage has an "Apply / Enquire now" strip, a programmes section, a
floating enquiry/call button and an enquiry form (spam-protected: honeypot + per-college rate limit +
duplicate guard). Leads land in the admin's **Admission Enquiries** inbox (status, notes, CSV export; the
export is safe against spreadsheet-formula injection). The short name (e.g. SSEC) is editable under
Website & Branding. See `docs/architecture/ROADMAP.md` for version 2.
**Live bus tracking (Transport, Growth plan):** admin adds buses/stops and assigns students; for each bus
generates a secret **driver link** (shown once, only its hash is stored). The driver opens it on his phone and
taps *Start trip*; the phone's GPS position is sent every ~10 s. Students see **My Bus** (only their own bus):
live map, last-seen time and the route timings. Only the latest position is stored (no history) and it is
erased when the trip ends. Limits: the driver's browser must stay open with the screen on (phones pause GPS in
the background), HTTPS is required in production for GPS, and the map is a free OpenStreetMap embed (fine for
light use; use a paid map provider at large scale). For rock-solid tracking later, use a native driver app or
a hardware GPS tracker feeding the same endpoint.
**Parent details & Mid Results:** students now carry father's/mother's name and **parent phone** (admin form,
list column, and optional `FatherName, MotherName, ParentPhone` columns in the Excel import; the phone is
validated, Excel's number/`9.88E+09` display quirk is handled). **Mid Results** (sidebar for faculty, HOD, admin,
student): pick a class and Mid 1/Mid 2, download an Excel template pre-filled with the class's roll numbers and
subject codes, fill marks (AB = absent), upload. Uploading again corrects marks; there is also an in-page
editable grid. Each saved mark gets a grade on the A1-E 10-point scale (percentage bands, so any maximum works).
Students see a printable **Memorandum of Subject Wise Performance** (subject, grade, marks, grade points in
figures and words, grade point average in words) styled like the reference, with Print / Save as PDF.
Who may enter what: faculty only for subjects/classes they are assigned to, HOD for their department, admin all.
The memo carries the college's name and a "college internal examination memorandum" note - it is deliberately
not a copy of any board/university certificate. Grade scale is in `backend/utils/grading.js`.
**Version 2 additions**
- **Email** (`services/providers.js`): password reset, enquiry alerts to the college, welcome email. `EMAIL_PROVIDER=resend`
  in production; `console` only logs (and in production reports "skipped", never a fake "sent").
- **Parent alerts by SMS/WhatsApp** (Growth+): per-college switches (Admin > Alerts & Messaging), monthly allowance per
  plan, usage log, test message, bulk fee reminders. Sent through Twilio. India needs DLT-registered SMS templates
  and approved WhatsApp templates before this works for real.
- **Mid-result publish control:** teachers' uploads are *drafts*; HOD/admin press *Publish*, which makes them visible to
  students and parents and notifies them (in-app, plus SMS/WhatsApp if enabled). Faculty edits to a published result
  send it back to draft.
- **Parent login/portal:** admin creates parent accounts from the Parent phone on student records (siblings share one
  account; passwords shown once, CSV download, optional SMS). Parents sign in with their mobile number and see their
  own children only: attendance, published mid-result memos, fees (read-only), bus location.
- **Legal:** Terms and Privacy pages (templates: have a lawyer review them and set VITE_COMPANY_NAME, VITE_SUPPORT_EMAIL
  etc.), consent checkbox at signup, acceptance time/version stored on the college.
- **Data export:** Admin > Settings > Download all data (one JSON; passwords/tokens are never included, enforced by a test).
- **Insights:** fee collection by month, enquiries per week, admissions funnel, students by branch, pending fees.
- **Installable app (PWA):** manifest + icons + a small service worker that caches only the app shell, never API data.
- **Super-admin:** per-college limit overrides (students, faculty, messages) in the console.

**Version 3 additions**
- **Online fee payment (Razorpay, college's own account):** Admin > Online Payments: paste the college's Key ID/Secret
  (checked with Razorpay, then stored AES-GCM encrypted) + webhook secret, switch on. Students and parents get "Pay online"
  (partial payments allowed). The browser's confirmation AND Razorpay's webhook both go through one idempotent settle
  procedure, so a payment is recorded exactly once; the same Payment/receipt records as the cash counter are created and the
  balance update is atomic (`recordPayment`). A payment taken but not recordable (e.g. fee changed meanwhile) is flagged
  "needs attention" with an admin Retry. Money goes straight to the college; we never hold it. Needs `ENCRYPTION_KEY`.
- **Private files:** uploads are served only with a short-lived HMAC signature (6 h), bound to the file and the college. Every
  JSON response is signed on the way out, so controllers did not change. Logo and website images live in `public/` and stay
  open. Cloudinary URLs are NOT covered (use Cloudinary's authenticated delivery if you need that).
  Fixed on the way: receipt PDFs could not load the college logo from the per-college upload folder.
- **Hall tickets and report cards (PDF):** students/parents download their own; admin/HOD print a whole class in one PDF.
  Hall tickets come from the Exams schedule; report cards from Marks (credit-weighted SGPA/CGPA).
- **Editable inner pages:** About, Academics, Placements, Campus Life, Achievements - Website & Branding > Pages. Empty pages
  disappear from the menu (the original BITS site keeps its built-in pages until it writes its own).
- **Signup email verification:** new college admins confirm their email; billing and message sending need it. Banner + resend.
- **Super-admin support mode:** "Open as admin" for 30 minutes, always logged, visible banner, and passwords / staff accounts /
  billing / messaging / data export are blocked while in it.
- **Dark mode:** toggle in the top bar, follows the device by default. `dark.css` is generated from the light styles
  (`npm run build:dark` in frontend); first version - check older pages for odd spots.
- **Transport page** restyled to match Admission Enquiries (shared `styles/admin-list.css`).

**Version 3 additions**
- **Online fee payment (students/parents)**: each college connects its OWN Razorpay account (Admin > Online
  Payments: keys are checked with Razorpay, then stored encrypted - set `ENCRYPTION_KEY`). Money goes straight to the
  college; the portal only records it, in the same Payment/receipt records as the cash counter. The server confirms
  every payment with Razorpay (signature + fetching the payment + amount check) and a signed webhook
  (`/api/online-fees/webhook/<tenantId>`) covers closed browsers. Settling is idempotent: a payment is recorded at
  most once even if the browser and the webhook race. The balance update is now one atomic database step (also used
  by the cash counter), so concurrent payments can't overpay. Failed-to-record payments are flagged for the admin
  with a Retry. START WITH TEST KEYS.
- **Private files**: uploads are served only with short-lived HMAC-signed links (6 h), bound to the file and the
  college; every API response is signed on the way out, so no screen needed changing. `<college>/public/` (logo,
  website images) stays public. Cloudinary-hosted files are not covered by this (use Cloudinary authenticated
  delivery if you need that).
- **Hall tickets & report cards (PDF)**: students/parents download their own; admin/HOD print a whole class's hall
  tickets in one PDF. Hall tickets come from the Exams schedule; report cards from the semester Marks (credit-weighted
  SGPA/CGPA).
- **Editable inner pages**: About, Academics, Placements, Campus Life, Achievements (title, intro, sections with
  text and image). A page with no content is hidden from the menu; new colleges get sample text (no invented
  statistics or achievements). The original college keeps its built-in pages until it writes its own.
- **Email verification**: new college admins get a confirmation email; billing and message sending unlock once
  confirmed (older accounts count as verified).
- **Support mode (impersonation)**: platform console > "Open as admin": 30 minutes, logged in the audit trail, banner
  always visible, and passwords/staff accounts/billing/messaging/data export are blocked.
- **Dark mode**: toggle in the top bar; follows the device setting by default. `frontend/src/styles/dark.css` is
  GENERATED from the light styles (`npm run build:dark` in frontend); rerun it after changing the light CSS. Some older
  screens may need small touch-ups after you look at them.
- **Transport page** restyled to match the Admission Enquiries design (shared `styles/admin-list.css`).

## Hostel, day scholar and college bus
Each student record now has **Stay** (Hosteller / Day scholar) and **Uses college bus** (admin form, students table, Excel
columns `Residence`, `UsesBus`). The fee account follows the record: everyone pays the college fee; the hostel fee is added
only for hostellers and the transport fee only for bus users (set up the Hostel/Transport fee heads under Academic
Management first; if missing, the admin gets a warning and the student is still saved). The accountant screens (Collect
Fees, a student's fee page) show the student's details, parent phone, stay/bus status and which fees apply; toggling the
services there updates the student record too. A hostel/bus fee that already has payments is never silently removed.
Older students: `npm run backfill:residence` (dry run; add `-- --apply`) copies what their fee account says.

## End-to-end test (run on your machine)
`npm run dev` (test database), then in another terminal `npm run e2e` in `backend/`. About 150 checks across signup, isolation,
fees, parents, results, files, export and (optionally, with PLATFORM_EMAIL/PASSWORD) the super-admin console.

_First real end-to-end run (87/105 passing) found a tenant-guard bug when saving a fee account twice; fixed and covered by a regression test. Two other failures were mistakes in the test script itself, also fixed._
