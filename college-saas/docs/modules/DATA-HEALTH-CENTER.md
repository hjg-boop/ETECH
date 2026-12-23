# Data Health Center

College Admins can use **Data Health Center** to find active students with missing email, student phone, parent/guardian phone, or current-academic-year fee account, and active faculty with missing phone. Each check lists the affected person, explains the recommended correction, links to the relevant management page, and can export a CSV issue list.

The report is read-only and scoped to the signed-in tenant. It does not create or modify records automatically. It is intended to catch onboarding and data completeness gaps before they affect college communication or fee reporting.

- UI: `/admin/data-health`
- API: `GET /api/insights/data-health`
- No database migration required.
- The report lists up to 1,000 issues in one response and marks the response as truncated when that cap is reached.
