# Placement outcomes and configurable approvals

## Placement outcomes

Students can submit a career outcome from **Placement Training and Career Outcomes**. The submission is linked to the signed-in student's college record and graduation year; students cannot choose another student. Outcomes include seeking work, internship, placed, higher studies, entrepreneurship, and not seeking. The placement office reviews submissions in **Placement Office → Graduate Placement Outcomes**, verifies them, and exports the verified records as CSV. The summary uses verified records only and can show placed students, internships, higher studies, and average reported annual package.

The existing application funnel remains available alongside the graduate outcome tracker. Student-provided information must be verified before it is used in official placement reporting.

## Configurable approval workflows

College administrators configure an approval route at **Approval Workflows**. A route has a college-unique key, name, description, and up to eight ordered reviewer steps. Reviewers can be the college administrator, HOD, faculty, accountant, non-teaching staff, or an assigned workspace such as Principal, HR, or Examination Cell.

Signed-in users submit a titled request with details through **Requests & Approvals**. Each reviewer gets an in-app notification and sees only requests at a step assigned to their account role or workspace. Reviewers can approve, decline, or request changes; returning or declining requires a note. Approvals advance to the next reviewer, terminal decisions notify the requester, and each action is kept in the college audit log. Request and workflow records carry tenant IDs and database relationships enforce same-college references.

This is a general request workflow for college-defined processes. Existing specialized leave, payroll, examination-result, and recruitment screens continue to enforce their current approval rules; this generic workflow does not automatically replace or reconfigure those modules.

## Database deployment

One Prisma migration creates `placement_outcomes`, `approval_workflows`, `approval_cases`, and `approval_decisions`. Apply it through the existing deployment process with `prisma migrate deploy`, then regenerate the Prisma client during the normal backend build/deploy.
