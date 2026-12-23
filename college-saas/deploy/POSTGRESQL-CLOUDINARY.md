# Deploy College ERP with PostgreSQL and Cloudinary

Use one Git repository containing this project's `render.yaml`, `backend/` and `frontend/`. Use a separate staging deployment and synthetic records for the first run.

## 1. Deploy the API and PostgreSQL on Render

In Render, create a **Blueprint** from the repository. Review the service, database, and persistent disk plans before applying. Use `local` for the first deployment if your Cloudinary account is still being configured, or choose `cloudinary` and enter the credentials below before uploading files. The included disk preserves legacy local uploads if you switch providers.

The Blueprint sets the backend's `DATABASE_URL` from the Render PostgreSQL internal connection string. It generates the Prisma client at build time, runs `npm run db:migrate:deploy` before startup, and checks `/api/ready`. If using an existing managed database and an existing API service, set `DATABASE_URL` in the API service instead of creating a second database. Use the provider-supplied direct migration connection and its required TLS settings. For a Render database in the same account and region, use its internal connection URL.

| Render API environment variable | Value |
| --- | --- |
| `DATABASE_URL` | Leave Blueprint-linked, or set the provider's connection string for this environment. |
| `JWT_SECRET` | Blueprint-generated for a new install. Preserve the existing value across ordinary deploys. |
| `ENCRYPTION_KEY` | Keep the existing key when migrating. On a fresh installation generate one with `openssl rand -hex 32`. |
| `CLIENT_URL` | Exact Vercel origin, such as `https://your-frontend.vercel.app`, without a trailing slash. |
| `PUBLIC_API_URL` | API origin, such as `https://your-api.onrender.com`, without `/api` or a trailing slash. |

A new Blueprint can start with a temporary `CLIENT_URL` until Vercel allocates the final hostname. Update and redeploy the API before testing frontend login. Confirm that `https://your-api.onrender.com/api/ready` returns HTTP 200. For manual API setup use Node.js 22, root directory `backend`, build command `npm ci --include=dev && npm run db:generate`, pre-deploy command `npm run db:migrate:deploy`, and start command `npm start`.

[Render Blueprint documentation](https://render.com/docs/blueprint-spec)

## 2. Connect Cloudinary

Open Cloudinary Console → Settings → API Keys. Copy the credentials for the chosen product environment. Add these variables in the **Render API** environment and redeploy the backend.

```dotenv
FILE_STORAGE_PROVIDER=cloudinary
CLOUDINARY_CLOUD_NAME=your_cloud_name
CLOUDINARY_API_KEY=your_api_key
CLOUDINARY_API_SECRET=your_api_secret
CLOUDINARY_FOLDER=college
PUBLIC_API_URL=https://your-api.onrender.com
```

Use separate Cloudinary environments for staging and production when available. Keep the folder name stable within each environment. Keep the database URL, encryption key, JWT secret and Cloudinary secret out of Git and Vercel's Vite variables.

PostgreSQL stores file references and Cloudinary stores the new file bytes. Website assets and logos use public delivery. New student photos and documents use authenticated uploads and signed download links. Existing local uploads still need their original persistent volume or a copied equivalent. Older Cloudinary assets uploaded under public delivery retain their existing access until migrated. Audit any such sensitive assets and replace or migrate them under authenticated delivery, then verify old public URLs are inaccessible. Changing `FILE_STORAGE_PROVIDER` applies to new uploads.

[Cloudinary credentials](https://cloudinary.com/documentation/developer_onboarding_faq_find_credentials) · [Cloudinary media access controls](https://cloudinary.com/documentation/control_access_to_media)

## 3. Deploy the React frontend on Vercel

Import the same Git repository into Vercel as a Vite project. Set the root directory to `college-saas/frontend` and set `VITE_API_URL=https://your-api.onrender.com/api`. Deploy, then set the actual site origin as `CLIENT_URL` on Render. Redeploy Vercel after changing any `VITE_*` variable.

Use `/signup` at the marketing site to register a synthetic college. After registration, open `/login?tenant=your-college-slug` on a shared Vercel domain. For a single-college installation, `VITE_DEFAULT_TENANT` can set the default slug. For multiple colleges with branded subdomains, set `VITE_ROOT_DOMAIN` on Vercel and `ROOT_DOMAIN` on Render. Configure DNS and domains separately for the chosen hostnames.

To initialize a platform owner, run `npm run create-platform-admin` in the backend service with `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD` set securely for that run. Remove the bootstrap credentials from the environment afterward.

[Vite on Vercel](https://vercel.com/docs/frameworks/frontend/vite) · [Vercel deployment environment variables](https://vercel.com/docs/environment-variables)

## 4. Verify on staging before importing real records

1. Create two synthetic colleges with overlapping student roll numbers and verify data stays isolated.
2. Upload a synthetic PDF and student photo. Confirm both open in the authorized college, the other college cannot get their download links, and the files still work after redeploy. Test one public college logo separately. Verify the browser follows the signed Cloudinary download for your account.
3. Complete Razorpay test-mode checks and verify actual notification delivery.
4. Restore the managed PostgreSQL backup into a separate database, check representative records and logins, and verify file recovery separately.

See [pilot steps](STAGING-PILOT.md) and [recovery and provider checks](RENDER-VERCEL.md).
