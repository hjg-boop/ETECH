CREATE TABLE "canteen_card_tags" (
 "id" VARCHAR(24) PRIMARY KEY, "tenantId" VARCHAR(24) NOT NULL, "studentId" VARCHAR(24) NOT NULL,
 "tagHash" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
 UNIQUE ("tenantId","tagHash"), UNIQUE ("tenantId","studentId"),
 FOREIGN KEY ("tenantId","studentId") REFERENCES "students"("tenantId","id") ON DELETE RESTRICT
);
