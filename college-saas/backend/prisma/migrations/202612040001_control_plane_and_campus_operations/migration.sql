-- CreateTable
CREATE TABLE "college_settings" (
    "tenantId" VARCHAR(24) NOT NULL,
    "collegeName" TEXT,
    "address" TEXT,
    "email" TEXT,
    "phone" TEXT,
    "logo" JSONB,
    "currentAcademicYear" TEXT,
    "lowAttendanceThreshold" DOUBLE PRECISION NOT NULL DEFAULT 75,
    "site" JSONB NOT NULL DEFAULT '{}',
    "alerts" JSONB NOT NULL DEFAULT '{}',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "college_settings_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "billing_events" (
    "eventId" TEXT NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "type" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "billing_events_pkey" PRIMARY KEY ("eventId")
);

-- CreateTable
CREATE TABLE "platform_admins" (
    "id" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "platform_admins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "platform_audits" (
    "id" VARCHAR(24) NOT NULL,
    "admin" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "tenantSlug" TEXT NOT NULL,
    "tenantName" TEXT NOT NULL,
    "detail" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "platform_audits_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "message_deliveries" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "channel" TEXT NOT NULL,
    "to" TEXT NOT NULL,
    "event" TEXT,
    "status" TEXT NOT NULL,
    "provider" TEXT,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_deliveries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hostels" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "warden" TEXT,
    "wardenPhone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hostels_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hostel_rooms" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "hostelId" VARCHAR(24) NOT NULL,
    "roomNumber" TEXT NOT NULL,
    "capacity" INTEGER NOT NULL DEFAULT 2,

    CONSTRAINT "hostel_rooms_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hostel_occupancies" (
    "tenantId" VARCHAR(24) NOT NULL,
    "roomId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,

    CONSTRAINT "hostel_occupancies_pkey" PRIMARY KEY ("tenantId","roomId","studentId")
);

-- CreateTable
CREATE TABLE "hostel_complaints" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "hostelId" VARCHAR(24) NOT NULL,
    "subject" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'open',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "hostel_complaints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_books" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "isbn" TEXT,
    "category" TEXT,
    "shelfLocation" TEXT,
    "totalCopies" INTEGER NOT NULL DEFAULT 1,
    "availableCopies" INTEGER NOT NULL DEFAULT 1,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_books_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "library_issues" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "bookId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "issueDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "returnDate" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'issued',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "library_issues_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buses" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "busNumber" TEXT NOT NULL,
    "routeName" TEXT NOT NULL,
    "driverName" TEXT,
    "driverPhone" TEXT,
    "stops" JSONB NOT NULL DEFAULT '[]',
    "capacity" INTEGER NOT NULL DEFAULT 40,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "trackKeyHash" TEXT,
    "tripActive" BOOLEAN NOT NULL DEFAULT false,
    "tripStartedAt" TIMESTAMP(3),
    "lastLocation" JSONB,
    "lastPingAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "buses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transport_allocations" (
    "id" VARCHAR(24) NOT NULL,
    "tenantId" VARCHAR(24) NOT NULL,
    "studentId" VARCHAR(24) NOT NULL,
    "busId" VARCHAR(24) NOT NULL,
    "stop" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "transport_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "billing_events_tenantId_createdAt_idx" ON "billing_events"("tenantId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "platform_admins_email_key" ON "platform_admins"("email");

-- CreateIndex
CREATE INDEX "platform_audits_createdAt_idx" ON "platform_audits"("createdAt");

-- CreateIndex
CREATE INDEX "message_deliveries_tenantId_channel_status_createdAt_idx" ON "message_deliveries"("tenantId", "channel", "status", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "hostels_tenantId_id_key" ON "hostels"("tenantId", "id");

-- CreateIndex
CREATE INDEX "hostel_rooms_tenantId_hostelId_idx" ON "hostel_rooms"("tenantId", "hostelId");

-- CreateIndex
CREATE UNIQUE INDEX "hostel_rooms_tenantId_id_key" ON "hostel_rooms"("tenantId", "id");

-- CreateIndex
CREATE INDEX "hostel_occupancies_tenantId_studentId_idx" ON "hostel_occupancies"("tenantId", "studentId");

-- CreateIndex
CREATE INDEX "hostel_complaints_tenantId_studentId_createdAt_idx" ON "hostel_complaints"("tenantId", "studentId", "createdAt");

-- CreateIndex
CREATE INDEX "library_books_tenantId_title_idx" ON "library_books"("tenantId", "title");

-- CreateIndex
CREATE UNIQUE INDEX "library_books_tenantId_id_key" ON "library_books"("tenantId", "id");

-- CreateIndex
CREATE INDEX "library_issues_tenantId_studentId_createdAt_idx" ON "library_issues"("tenantId", "studentId", "createdAt");

-- CreateIndex
CREATE INDEX "library_issues_tenantId_bookId_idx" ON "library_issues"("tenantId", "bookId");

-- CreateIndex
CREATE UNIQUE INDEX "buses_tenantId_id_key" ON "buses"("tenantId", "id");

-- CreateIndex
CREATE UNIQUE INDEX "buses_tenantId_busNumber_key" ON "buses"("tenantId", "busNumber");

-- CreateIndex
CREATE UNIQUE INDEX "buses_tenantId_trackKeyHash_key" ON "buses"("tenantId", "trackKeyHash");

-- CreateIndex
CREATE INDEX "transport_allocations_tenantId_busId_idx" ON "transport_allocations"("tenantId", "busId");

-- CreateIndex
CREATE UNIQUE INDEX "transport_allocations_tenantId_studentId_key" ON "transport_allocations"("tenantId", "studentId");

-- AddForeignKey
ALTER TABLE "college_settings" ADD CONSTRAINT "college_settings_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_events" ADD CONSTRAINT "billing_events_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_deliveries" ADD CONSTRAINT "message_deliveries_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hostels" ADD CONSTRAINT "hostels_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hostel_rooms" ADD CONSTRAINT "hostel_rooms_tenantId_hostelId_fkey" FOREIGN KEY ("tenantId", "hostelId") REFERENCES "hostels"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hostel_occupancies" ADD CONSTRAINT "hostel_occupancies_tenantId_roomId_fkey" FOREIGN KEY ("tenantId", "roomId") REFERENCES "hostel_rooms"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hostel_occupancies" ADD CONSTRAINT "hostel_occupancies_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hostel_complaints" ADD CONSTRAINT "hostel_complaints_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hostel_complaints" ADD CONSTRAINT "hostel_complaints_tenantId_hostelId_fkey" FOREIGN KEY ("tenantId", "hostelId") REFERENCES "hostels"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "hostel_complaints" ADD CONSTRAINT "hostel_complaints_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_books" ADD CONSTRAINT "library_books_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_issues" ADD CONSTRAINT "library_issues_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_issues" ADD CONSTRAINT "library_issues_tenantId_bookId_fkey" FOREIGN KEY ("tenantId", "bookId") REFERENCES "library_books"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "library_issues" ADD CONSTRAINT "library_issues_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buses" ADD CONSTRAINT "buses_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_allocations" ADD CONSTRAINT "transport_allocations_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_allocations" ADD CONSTRAINT "transport_allocations_tenantId_studentId_fkey" FOREIGN KEY ("tenantId", "studentId") REFERENCES "students"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transport_allocations" ADD CONSTRAINT "transport_allocations_tenantId_busId_fkey" FOREIGN KEY ("tenantId", "busId") REFERENCES "buses"("tenantId", "id") ON DELETE CASCADE ON UPDATE CASCADE;
