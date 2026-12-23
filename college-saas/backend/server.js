require("dotenv").config({ path: require("path").join(__dirname, "..", ".env") });
// also support a backend-local .env for convenience
require("dotenv").config();
require("./utils/securityConfig").validateSecurityConfig();
const monitoring=require("./services/monitoring");
monitoring.initialize();



const express = require("express");
const cors = require("cors");
const morgan = require("morgan");

const cookieParser = require("cookie-parser");

const { notFound, errorHandler } = require("./middleware/errorMiddleware");

const authRoutes = require("./modules/identity/routes/authRoutes");
const studentRoutes = require("./modules/people/routes/studentRoutes");
const facultyRoutes = require("./modules/people/routes/facultyRoutes");
const departmentRoutes = require("./modules/academics/routes/departmentRoutes");
const branchRoutes = require("./modules/academics/routes/branchRoutes");
const subjectRoutes = require("./modules/academics/routes/subjectRoutes");
const documentRoutes = require("./modules/data/routes/documentRoutes");
const noticeRoutes = require("./modules/communications/routes/noticeRoutes");
const assignmentRoutes = require("./modules/academics/routes/assignmentRoutes");
const dashboardRoutes = require("./modules/data/routes/dashboardRoutes");
const userRoutes = require("./modules/identity/routes/userRoutes");
const searchRoutes = require("./modules/data/routes/searchRoutes");
const activityLogRoutes = require("./modules/identity/routes/activityLogRoutes");
const notificationRoutes = require("./modules/communications/routes/notificationRoutes");
const sectionRoutes = require("./modules/academics/routes/sectionRoutes");
const facultyAssignmentRoutes = require("./modules/academics/routes/facultyAssignmentRoutes");
const feeHeadRoutes = require("./modules/finance/routes/feeHeadRoutes");
const settingsRoutes = require("./modules/platform/routes/settingsRoutes");
const academicYearRoutes = require("./modules/academics/routes/academicYearRoutes");
const timetableRoutes = require("./modules/academics/routes/timetableRoutes");
const attendanceRoutes = require("./modules/attendance/routes/attendanceRoutes");
const examRoutes = require("./modules/academics/routes/examRoutes");
const marksRoutes = require("./modules/academics/routes/marksRoutes");
const onlineExamRoutes = require("./modules/academics/routes/onlineExamRoutes");
const certificateRoutes = require("./modules/academics/routes/certificateRoutes");
const idCardRoutes = require("./modules/people/routes/idCardRoutes");
const feeRoutes = require("./modules/finance/routes/feeRoutes");
const transportRoutes = require("./modules/campus/routes/transportRoutes");
const hostelRoutes = require("./modules/campus/routes/hostelRoutes");
const libraryRoutes = require("./modules/campus/routes/libraryRoutes");
const securityHeaders = require("./middleware/securityHeaders");
const tenantRoutes = require("./modules/platform/routes/tenantRoutes");
const enquiryRoutes = require("./modules/communications/routes/enquiryRoutes");
const midResultRoutes = require("./modules/academics/routes/midResultRoutes");
const messagingRoutes = require("./modules/communications/routes/messagingRoutes");
const parentRoutes = require("./modules/people/routes/parentRoutes");
const insightsRoutes = require("./modules/data/routes/insightsRoutes");
const onlineFeeRoutes = require("./modules/finance/routes/onlineFeeRoutes");
const academicDocRoutes = require("./modules/academics/routes/academicDocRoutes");
const parentAdminRoutes = require("./modules/people/routes/parentAdminRoutes");
const platformRoutes = require("./modules/platform/routes/platformRoutes");
const billingRoutes = require("./modules/platform/routes/billingRoutes");
const { tenantContext } = require("./middleware/tenantMiddleware");
const { findPostgresTenant } = require("./services/db/tenantDirectory");
const { signUploadResponses, serveUploads, serveCloudFile } = require("./middleware/uploadAccess");

const app = express();
app.use(monitoring.requestId);

// ---- Core middleware ----
// Behind Render/Vercel/any proxy: without this every client shares the proxy's IP,
// which breaks the per-IP rate limiters.
app.set("trust proxy", 1);

// CORS: explicit CLIENT_URL list + the marketing site + any <slug>.ROOT_DOMAIN
// + any tenant custom domain registered in the database.
const normalizeOrigin = (value) => {
  try { return new URL(String(value).trim()).origin; } catch { return null; }
};
const staticOrigins = (process.env.CLIENT_URL || "http://localhost:5173").split(",").map(normalizeOrigin).filter(Boolean);
const ROOT = process.env.ROOT_DOMAIN;
const isAllowedOrigin = async (origin) => {
  if (staticOrigins.includes(normalizeOrigin(origin))) return true;
  let host;
  try {host = new URL(origin).hostname;} catch {return false;}
  if (ROOT && (host === ROOT || host === `www.${ROOT}` || host.endsWith(`.${ROOT}`))) return true;
  const customDomain = host.toLowerCase();
  return (
    Boolean(await findPostgresTenant({ customDomain })));

};
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin) return cb(null, true); // curl, server-to-server, webhooks
      isAllowedOrigin(origin).then((ok) => cb(null, ok), () => cb(null, false));
    },
    credentials: true
  })
);
app.use(securityHeaders);
app.use(
  express.json({
    limit: "1mb",
    // The billing webhook signature is computed over the exact bytes received.
    verify: (req, res, buf) => {if (req.originalUrl.startsWith("/api/billing/webhook") || req.originalUrl.startsWith("/api/online-fees/webhook") || req.originalUrl.startsWith("/api/canteen-webhooks/")) req.rawBody = buf;}
  })
);
app.use(express.urlencoded({ extended: true, limit: "1mb" }));
app.use(cookieParser());
if (process.env.NODE_ENV !== "production") {
  app.use(morgan((tokens, req, res) => ` ${req.method} ${String(req.path || "").replace(/(\/reset-password\/)[^/]+/gi, "$1[redacted]").replace(/(\/cloud-files\/).*/gi, "$1[redacted]").replace(/(\/uploads\/).*/gi, "$1[redacted]")} ${tokens.status(req, res)}`));
}

// Serve uploaded files statically (local storage mode)
app.get("/cloud-files/*", serveCloudFile);
app.get("/uploads/*", serveUploads); // signed links only (public/ folders excepted) - see middleware/uploadAccess.js

// ---- Health check ----
const sendApiHealth = async (req,res) => {
  res.set("Cache-Control","no-store");
  const health=require("./services/health");
  try {
    const migrations=await health.status(require("./services/db/prisma"));
    return res.status(migrations.current?200:503).json({success:migrations.current,version:health.version,routeRevision:apiRouteRevision,schemaRevision:health.schemaRevision,migrations});
  } catch {
    return res.status(503).json({success:false,version:health.version,routeRevision:apiRouteRevision,schemaRevision:health.schemaRevision,message:"Database or migrations unavailable"});
  }
};
app.get("/api/health", sendApiHealth);
app.get("/api/ready", sendApiHealth);

// ---- Tenant resolution: everything under /api below runs inside ONE college's context ----
const browserSession = require("./middleware/browserSession");
app.get("/api/session/csrf", browserSession.csrf);
app.use("/api", browserSession.protectWrites);
app.use("/api", tenantContext);
app.use("/api", require("./middleware/criticalAudit"));
app.use("/api", signUploadResponses); // every upload URL in an API response gets a fresh, tenant-bound signature

// ---- SaaS control plane ----
app.use("/api/tenants", tenantRoutes);
app.use("/api/platform", platformRoutes);
app.use("/api/privacy", require("./modules/identity/routes/privacyRoutes"));
app.use("/api/demo-requests", require("./modules/platform/routes/demoRequestsRoutes"));
app.use("/api/billing", billingRoutes);

// ---- API routes (tenant-scoped) ----
app.use("/api/auth", authRoutes);
app.use("/api/enquiries", enquiryRoutes);
app.use("/api/mid-results", midResultRoutes);
app.use("/api/exam-cell-results", midResultRoutes);
app.use("/api/messaging", messagingRoutes);
app.use("/api/parent", parentRoutes);
app.use("/api/payroll", require("./modules/workforce/routes/payrollRoutes"));
app.use("/api/payroll-filings", require("./modules/workforce/routes/payrollFilingRoutes"));
app.use("/api/insights", insightsRoutes);
app.use("/api/online-fees", onlineFeeRoutes);
app.use("/api/academic-docs", academicDocRoutes);
app.use("/api/documents", documentRoutes);
app.use("/api/parents", parentAdminRoutes);
app.use("/api/students", studentRoutes);
app.use("/api/faculty", facultyRoutes);
app.use("/api/departments", departmentRoutes);
app.use("/api/branches", branchRoutes);
app.use("/api/subjects", subjectRoutes);
app.use("/api/notices", noticeRoutes);
app.use("/api/assignments", assignmentRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/users", userRoutes);
app.use("/api/search", searchRoutes);
app.use("/api/activity-logs", activityLogRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/sections", sectionRoutes);
app.use("/api/faculty-assignments", facultyAssignmentRoutes);
app.use("/api/fee-heads", feeHeadRoutes);
app.use("/api/setup", require("./modules/platform/routes/setupRoutes"));
app.use("/api/erp-import", require("./modules/data/routes/erpImportRoutes"));
app.use("/api/settings", settingsRoutes);
app.use("/api/academic-years", academicYearRoutes);
app.use("/api/timetable", timetableRoutes);
app.use("/api/attendance", attendanceRoutes);
app.use("/api/exams", examRoutes);
app.use("/api/exam-cell-exams", examRoutes);
app.use("/api/marks", marksRoutes);
app.use("/api/online-exams", onlineExamRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/id-card", idCardRoutes);
app.use("/api/fees", feeRoutes);
app.use("/api/transport", transportRoutes);
app.use("/api/hostel", hostelRoutes);
app.use("/api/hiring", require("./modules/workforce/routes/hiringRoutes"));
app.use("/api/staff-profile", require("./modules/workforce/routes/staffProfileRoutes"));
app.use("/api/employment-exits", require("./modules/workforce/routes/employmentExitRoutes"));
app.use("/api/employment-terms", require("./modules/workforce/routes/employmentActionRoutes"));
app.use("/api/college-governance", require("./modules/workforce/routes/governanceRoutes"));
app.use("/api/teaching-records", require("./modules/academics/routes/teachingRecordsRoutes"));
app.use("/api/academic-duties", require("./modules/academics/routes/academicDutiesRoutes"));
app.use("/api/student-life", require("./modules/people/routes/studentWorkflowRoutes"));
app.use("/api/college-roles", require("./modules/workforce/routes/collegeRoleRoutes"));
app.use("/api/staff-access", require("./modules/workforce/routes/staffAccessRoutes"));
app.use("/api/leadership", require("./modules/workforce/routes/leadershipRoutes"));
app.use("/api/approval-workflows", require("./modules/workforce/routes/approvalWorkflowRoutes"));
app.use("/api/advanced-campus", require("./modules/operations/routes/advancedCampusRoutes"));
app.use("/api/extended-operations", require("./modules/operations/routes/extendedOperationsRoutes"));
app.use("/api/campus-operations", require("./modules/operations/routes/campusOperationsRoutes"));
app.use("/api/college-support", require("./modules/platform/routes/collegeSupportRoutes"));
app.use("/api/canteen-webhooks", require("./modules/canteen/routes/canteenWebhooks"));
app.use("/api/canteen", require("./modules/canteen/routes/canteenRoutes"));
app.use("/api/campus-growth", require("./modules/operations/routes/campusGrowthRoutes"));
app.use("/api/campus-modules", require("./modules/operations/routes/campusModulesRoutes"));
app.use("/api/result-reviews", require("./modules/academics/routes/resultReviewRoutes"));
app.use("/api/library", libraryRoutes);

// ---- Error handling (must be last) ----
app.use(notFound);
app.use(errorHandler);

// Fingerprint what is actually registered in this running backend. A reused
// package version alone cannot distinguish an old deployment.
const apiRouteRevision = require("./services/routeContract").routeRevision(app._router.stack);

// Listen + connect only when run directly (`node server.js`); tests import `app`.
async function start() {
  try {
    const database = process.env.DATABASE_URL || "";
    if (!/^postgres(?:ql)?:\/\//i.test(database)) throw new Error("Set DATABASE_URL to a PostgreSQL connection URL.");
    const secret = process.env.JWT_SECRET?.trim();
    if (!secret) throw new Error("Set JWT_SECRET before starting the API.");
    if (process.env.NODE_ENV === "production" && Buffer.byteLength(secret) < 32) {
      throw new Error("Use a JWT_SECRET of at least 32 bytes in production.");
    }
    require("./utils/secretBox").validateEncryptionKey();
    require("./services/fileStorage").validateStorageConfig();
  } catch (error) {
    error.name = "StartupConfigurationError";
    throw error;
  }
  await require("./services/db/prisma").$connect();

  const port = process.env.PORT || 5000;
  const server = app.listen(port, () => console.log(`Server running on port ${port}`));
  require("./modules/canteen/services/canteenNotifications").start(server);
  require("./modules/attendance/services/attendanceDayScheduler").start(server);
  require("./modules/operations/services/campusReminders").startCampusReminders(server);
  require("./modules/academics/services/timetableDrafts").startScheduledTimetables(server);
  require("./modules/operations/services/campusGrowth").startGrowthReports(server);
  return server;
}

function run() {
  return start().catch((error) => {
    console.error("Application startup failed:", error.name === "StartupConfigurationError" ? error.message : error.code || error.name);
    process.exitCode = 1;
  });
}

if (require.main === module) run();
app.startServer = run;
module.exports = app;
