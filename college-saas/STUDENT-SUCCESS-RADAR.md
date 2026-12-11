# Student Success Radar

The Student Success Radar is a rules-based follow-up report for College Admins and HODs. It uses each active student's attendance for their current branch/year/semester/section and the average of that student's published marks in their current semester.

## Alerts

- Attendance below the user-selected threshold (default 75%).
- Published marks average below the user-selected threshold (default 50%).
- Students with both signals are ranked first.
- Missing attendance or published marks are displayed as missing data and do not count as a low score.

HODs see only students in their assigned department. College Admins see their college. The endpoint is authenticated, tenant-scoped, and returns no unpublished assessment marks. The page supports CSV export for a staff follow-up list and an email link where an address exists.

## Route

- Admin: `/admin/student-success`
- HOD: `/hod/student-success`
- API: `GET /api/insights/student-success?attendanceThreshold=75&marksThreshold=50`

The report is a prompt for human support, not a student diagnosis, automated discipline action, or academic decision. Staff should verify source records and follow college policy before contacting a student or family.

No database migration is required for this feature. Deploy the backend and frontend commits together so the new page can call the new API route.
