# PostgreSQL setup and historical data import

The application and its development tools use PostgreSQL through Prisma. Configure `DATABASE_URL` and `JWT_SECRET`, install dependencies, and run these commands from `backend`.

```sh
npm ci
npm run db:generate
npm run db:migrate:deploy
npm start
```

Create a platform operator with `npm run create-platform-admin` after setting `PLATFORM_ADMIN_EMAIL` and `PLATFORM_ADMIN_PASSWORD`. Configure your existing file storage, email, and Razorpay credentials. Use the original application encryption key if importing encrypted college payment credentials.

## Import existing records

Fresh installations can skip this section. Perform historical imports on a separate, backed-up PostgreSQL staging database before switching the deployment.

1. Apply the Prisma migrations. Apply `002_historical_import_archive.sql` to create the PostgreSQL staging table.
2. Load an externally prepared snapshot into `historical_import_records`. Each row contains `source_model`, `source_id`, `tenant_id`, the original document as JSONB `payload`, and optional `source_created_at` and `source_updated_at` timestamps. Encode IDs as strings and dates as ISO timestamps. Keep credential hashes and private payment settings in the protected snapshot if those integrations must continue working. If a previous phase already produced an archive table, copy its six source columns into the new table before processing.
3. Apply `002a_backfill_core.sql`, followed by `003`, `004`, `005`, and `006` in filename order. Core data, parent links, operational records, fee-account items, and receipts keep their historical IDs.
4. Run `007_reconcile_cutover.sql` and compare college-level counts and balances with the source. Review outstanding orders, verify sample logins and receipts, and test backup restoration. Existing file contents remain in their configured storage. Copy the uploads directory if the original installation used local files.
5. Freeze writes at the source for the final capture. Repeat the verified import and reconciliation against the target before moving production traffic.

The staging archive may contain hashes, credentials, and personal data. Restrict access and remove it in line with your retention requirements after reconciliation.

## Tests

`npm test` runs the unit and contract suites. On a disposable PostgreSQL database, set `CONFIRM_DISPOSABLE_POSTGRES=YES` for `npm run test:postgres:campus` and `npm run test:postgres:staging`. Start the backend and run `npm run e2e` for the two-college smoke test. With disposable operator credentials, `CLEANUP=1` exercises tenant deletion.
