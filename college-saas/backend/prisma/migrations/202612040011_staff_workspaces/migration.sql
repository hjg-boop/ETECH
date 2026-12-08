CREATE TYPE "StaffWorkspace" AS ENUM ('hostel_warden', 'librarian', 'transport_manager', 'admission_officer', 'website_manager');

CREATE TABLE "staff_workspace_grants" (
    "tenantId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,
    "workspace" "StaffWorkspace" NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_workspace_grants_pkey" PRIMARY KEY ("tenantId", "userId", "workspace"),
    CONSTRAINT "staff_workspace_grants_tenantId_userId_fkey"
        FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id")
        ON DELETE CASCADE ON UPDATE CASCADE
);
