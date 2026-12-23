# College data isolation and Cloudflare R2

## Logical separation

The application uses one PostgreSQL database with tenant-scoped records. Tenant-owned rows carry a `tenantId`; the authenticated college is resolved for `/api` requests, and controllers use that tenant ID in their Prisma filters. Composite tenant foreign keys and tenant-scoped unique constraints prevent a record in one college from being linked to another college's academic records. College A and College B do not get separate databases; they share the managed PostgreSQL service while their rows remain logically isolated.

## Private file separation

Set `FILE_STORAGE_PROVIDER=r2` and configure the R2 variables in the backend environment. Create a **private** Cloudflare R2 bucket. Each upload is stored under an opaque key in this shape:

```
<tenantId>/<module>/<random-file-id>.<extension>
```

The object key is stored as metadata in PostgreSQL. The bucket itself is not exposed as a public website. API responses receive a signed application URL that is issued only for the current tenant's object path. The API validates that signature and redirects to a short-lived R2 download URL. Storage credentials stay on the backend; never add them to a `VITE_*` variable or commit real values to Git.

The current signed application URL is a time-limited bearer link. Treat it as private while it is valid. For a stricter per-user download boundary, route downloads through an authenticated API endpoint and authorize the user on every request.

## Setup

1. In Cloudflare, create an R2 bucket and an API token limited to that bucket with object read/write/delete access.
2. Set backend environment variables:

   ```env
   FILE_STORAGE_PROVIDER=r2
   CLOUDFLARE_ACCOUNT_ID=your-account-id
   R2_BUCKET=college-erp-private
   R2_ACCESS_KEY_ID=your-r2-access-key
   R2_SECRET_ACCESS_KEY=your-r2-secret
   PUBLIC_API_URL=https://your-api-host.example
   ```

3. Keep PostgreSQL `DATABASE_URL` configured. PostgreSQL stores each record and file metadata; R2 stores file bytes.
4. Deploy and verify uploads with two staging colleges. Confirm each tenant sees only its own listings, downloads, and uploaded objects. Also check storage persistence after an API redeploy and exercise object deletion.

Do not use local disk for production uploads on an ephemeral host. Existing Cloudinary and local records remain supported; new uploads use R2 only after setting the provider and credentials.

## Teacher spreadsheet

On **College Admin → Faculty**, expand **Bulk upload teachers**, download the Excel/CSV template, fill it, preview the rows, and import the valid rows. The teacher-specific template has columns `Name`, `Email`, `TemporaryPassword`, `DepartmentCode`, `EmployeeId`, `Phone`, and `Designation`. Rows are checked against this college's departments, email addresses, employee IDs, and faculty subscription limit. A tenant ID is assigned from the authenticated admin session; it is never accepted from the spreadsheet.
