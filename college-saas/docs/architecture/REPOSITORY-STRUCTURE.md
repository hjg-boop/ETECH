# ETECH repository organization

This is a source-only refactor. Existing application URLs, registered Express route order, role permissions, tenant scopes, database models, migrations and environment variable names are unchanged. The repository keeps the independently deployed package roots.

```text
ETECH/
  .github/workflows/route-audit.yml
  college-saas/
    backend/
      server.js                 # Express entry, explicit route registrations
      modules/
        academics/              # courses, timetable, exams, documents
        attendance/             # attendance and bulk imports
        people/                 # students, faculty and parents
        identity/               # login, activity and privacy
        finance/                # fees, scholarships and online payments
        canteen/                # wallet, orders, reports and webhooks
        campus/                 # library, hostel and transport
        workforce/              # HR, payroll, leadership and approvals
        platform/               # SaaS tenants, plans and support
        communications/         # notices, messaging and enquiries
        data/                   # imports, reports, search and documents
        operations/             # cross-module campus workflows
      config/ middleware/ services/ utils/
      prisma/ scripts/ tests/ uploads/
    frontend/
      src/
        features/<role-or-area>/pages/
        components/<domain>/
        config/ context/ layouts/ locales/ services/ styles/ utils/
        App.jsx main.jsx
      public/ scripts/ tests/
      vercel.json
    database/                   # historical cutover & recovery materials
    deploy/                     # hosting, backup and CI template
    docs/                       # searchable documentation index
    scripts/check-structure.mjs
    render.yaml
```

Each backend module contains only the route, controller and service folders it uses. Cross-module imports point directly to the single source file; there are no duplicate implementations or alternate tenant-security paths. The common Prisma instance remains at `backend/services/db/prisma.js`. Shared platform-neutral services and middleware keep their existing locations. The frontend preserves per-role routes and lazy loading; shared components have domain folders.

## Deployment

| Item | Value (from Git repository root) |
| --- | --- |
| Render service root | `college-saas/backend` |
| Render Blueprint path | `college-saas/render.yaml` |
| Render build | `npm ci --include=dev && npm run db:generate` |
| Render migration | `npm run db:migrate:deploy` (pre-deploy, existing workflow) |
| Render start | `npm start` |
| Health check | `/api/ready` |
| Vercel project root | `college-saas/frontend` |
| Vercel build | `npm run build` |
| Vercel output | `dist` |

Existing manual dashboard settings that already use these roots need no change. Do not recreate an existing database, overwrite encryption keys or reprovision services just for a directory refactor. The Blueprint now uses the repository-relative service root. Existing production migrations must still be applied by the normal deployment command; this refactor adds no migration.

## Checks before merging

From `college-saas/`:

```sh
npm ci --prefix backend --include=dev
npm ci --prefix frontend --include=dev
npm run check:structure
npm run db:generate --prefix backend
npm run db:validate --prefix backend
npm run audit:routes --prefix backend
npm test --prefix backend
npm test --prefix frontend
npm run build --prefix frontend
```

Prisma needs a valid-format `DATABASE_URL` for validation; use a disposable test database for migration and integration tests. The GitHub Actions workflow retains its existing PostgreSQL integration tests and real browser sidebar check, and adds the static dependency and documentation-link check. A passing local build is not a substitute for hosted acceptance. See [deployment checks](../../deploy/RENDER-VERCEL.md).

## Rollback

Revert the restructuring commit, rather than manually moving folders. No schema changes were introduced, so rollback of this refactor does not need to roll back migrations or restore user data. Keep the existing environment and hosting settings.
