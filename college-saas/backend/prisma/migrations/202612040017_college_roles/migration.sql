-- CreateTable
CREATE TABLE "college_roles" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "workspaces" JSONB NOT NULL,

    CONSTRAINT "college_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "college_role_members" (
    "tenantId" VARCHAR(24) NOT NULL,
    "roleId" VARCHAR(24) NOT NULL,
    "userId" VARCHAR(24) NOT NULL,

    CONSTRAINT "college_role_members_pkey" PRIMARY KEY ("tenantId","roleId","userId")
);

-- CreateIndex
CREATE UNIQUE INDEX "college_roles_tenantId_id_key" ON "college_roles"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "college_roles_tenantId_name_key" ON "college_roles"("tenantId", "name");

-- CreateIndex
CREATE INDEX "college_role_members_tenantId_userId_idx" ON "college_role_members"("tenantId", "userId");

-- AddForeignKey
ALTER TABLE "college_roles" ADD CONSTRAINT "college_roles_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "college_role_members" ADD CONSTRAINT "college_role_members_tenantId_roleId_fkey" FOREIGN KEY ("tenantId", "roleId") REFERENCES "college_roles"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "college_role_members" ADD CONSTRAINT "college_role_members_tenantId_userId_fkey" FOREIGN KEY ("tenantId", "userId") REFERENCES "users"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

