# ETECH Design 2 — December 2026

The approved Design 2 is applied through the shared frontend theme and both authenticated portal shells. All existing role routes continue to use their existing components and permissions. The selected visual system uses a graphite sidebar, ivory workspace, sage primary actions, compact tables, neutral cards, consistent typography, and responsive spacing. Existing institution logos, public website content and configurable public branding are retained. The login screen now displays the selected institution name instead of the original college's hardcoded name.

## Student directory

- Search, program, branch, academic status, year and section filtering remain usable; the year/section filters work on the tenant-scoped returned records.
- Summary counts reflect the current filtered results, not invented metrics. Pagination displays 20 records per page. Compact view and Show all columns retain access to the original columns and service warnings.
- Select a student name to display the profile area, with actual student information, attendance through the existing `/attendance/student/:studentId` endpoint, and recent payments through `/fees/payments/student/:studentId`. The fee button opens the existing fee-account screen. Attendance, payments and errors are displayed from the existing APIs; missing records are not replaced with demo figures.
- Existing add, edit, lifecycle, password reset, delete, import preview and import flows remain available. Profile selection is reset when filters or pages change.

## Apply to the existing project

`ETECH-Design-2.patch` is incremental against the source after the previously delivered `ETECH-Campus-Growth-and-UI.patch`. The full `ETECH-Design-2-Source.zip` includes the recovered final source, the API route protection patch, and the cumulative campus growth and UI patch, with Design 2 on top. The ZIP contains source files and existing migration history, excluding real `.env` files, node_modules, dist and Git metadata.

From the repository root containing `college-saas/`, use:

```powershell
git apply --check "C:\Users\kalam\Downloads\ETECH-Design-2.patch"
git apply "C:\Users\kalam\Downloads\ETECH-Design-2.patch"
cd college-saas/frontend
npm ci
npm run build
```

Stop if the patch applicability check fails; the local copy is on a different baseline. The full source ZIP is available as an alternative. Design 2 itself introduces no backend/API/schema changes and requires no new database migration beyond earlier release requirements.

## Verification and remaining acceptance

The frontend production build completed successfully. The entry scripts total 495,907 bytes, under the existing 500,000-byte build budget. No automated test suite or role-by-role browser acceptance testing was performed for this design update. Real hosted authentication, actual API responses, mobile layout and existing role-specific edge cases still need acceptance checks before deployment. The reconstructed source was used because the deployed repository was inaccessible from this session; the live Vercel/Render applications were not modified.
