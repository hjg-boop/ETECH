# College ERP fixes: fees, classes, faculty and mobile

## Included

- Student Fee Records creates or reconciles missing fee accounts as each student page loads. It includes configured college and other/special fee heads, plus hostel and transport charges for opted-in students. Updating an unpaid fee rule updates linked unpaid balances; paid amounts remain preserved.
- Fee rules can target an admission cohort, program duration, and optional branch. Example: configure the 2024 intake at ₹15,000 for four years, then create a separate 2025 intake rule at the new amount. Configure hostel fees separately so only hostellers are charged.
- New student roll numbers follow `YY + branch code + sequence`, for example `24CSE002`. Admin can generate the next available number. Admission year is added to the bulk-import template and inferred from formatted roll numbers.
- HOD students are grouped by branch, year, and section; student rows sort naturally by roll number.
- Faculty student lists are restricted server-side to their assigned class sections, drawing assignments from Faculty Assignments and the timetable. Marks selection now shows class/section to avoid mixing classes.
- Timetable and attendance/marks authorization recognize timetable faculty assignments. The active class clock uses India time.
- Timetable print uses landscape layout, class heading, stronger table grid, and hides draft “Assign period” placeholders.
- CORS normalizes `CLIENT_URL` so a trailing slash does not block the Vercel browser origin. The frontend shows a clearer API connection message.
- Fee-head form uses a responsive layout and a plus-only add button.

## Deploy

1. Upload/push this project source to the Git branch connected to Render and Vercel.
2. Render runs `npm run db:migrate:deploy` as its pre-deploy step from `backend/`; confirm the migration succeeds before testing the new fee form. Do not delete or recreate the production database.
3. In Vercel, confirm `VITE_API_URL` is the Render API URL ending in `/api`, then redeploy the frontend. On Render, set `CLIENT_URL` to the Vercel site origin. A trailing slash is accepted.
4. Create branch codes and program durations first. In Academic Management, add one cohort fee rule per incoming batch, with the fee amount, admission year, duration, and branch. Add hostel/transport cohort rules separately if their rates should also stay fixed. In Student Fee Records, refresh or open the student list to populate accounts.
5. For mobile testing, set the browser/device network emulation to **Online**. The supplied DevTools screenshot showed **Offline**, which causes every API request to fail. If it still reports an API error while Online, check that Vercel’s `VITE_API_URL` points to the ready Render service.

## Verification performed

- Frontend production build: passed.
- Frontend tests: passed.
- Prisma schema validation: passed.
- Backend unit and fee/teaching contract tests: 91 passed after generating Prisma Client.
- Cohort fee helper tests: admission-year parsing, 4-year applicability, branch isolation, and duplicate-name selection passed.
- Production PostgreSQL migration and live Vercel/Render browser testing were not run from this workspace. Verify the Render pre-deploy migration and test with a staging college before relying on the changed fee rules.
