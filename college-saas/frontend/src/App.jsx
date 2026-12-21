import {rootDomain} from "./utils/tenant";
import PageSkeleton from "./components/PageSkeleton";
import { lazy as lazyPage } from "react";
const AcademicProgress = React.lazy(() => import("./pages/shared/AcademicProgress"));
const PasswordChange = React.lazy(() => import("./pages/PasswordChange"));
const AcademicDuties = React.lazy(() => import("./pages/shared/AcademicDuties"));
const TeachingRecords = React.lazy(() => import("./pages/shared/TeachingRecords"));
const ApplyForCollegeJob = React.lazy(() => import("./pages/staff/ApplyForCollegeJob"));
const Hiring = React.lazy(() => import("./pages/staff/Hiring"));
const StaffMyProfile = React.lazy(() => import("./pages/staff/StaffMyProfile"));
const StaffProfileOffice = React.lazy(() => import("./pages/staff/StaffMyProfile").then(m => ({default:m.StaffProfileOffice})));
const EmploymentTerms = React.lazy(() => import("./pages/staff/EmploymentTerms"));
const EmploymentExits = React.lazy(() => import("./pages/staff/EmploymentExits"));
const CollegeRoles = React.lazy(() => import("./pages/staff/CollegeRoles"));
const AdvancedCampus = lazyPage(() => import("./pages/staff/AdvancedCampus").then(m => ({ default: m.default })));
const GovernancePage = lazyPage(() => import("./pages/staff/AdvancedCampus").then(m => ({ default: m.GovernancePage })));
const MyLeadershipRecords = lazyPage(() => import("./pages/staff/AdvancedCampus").then(m => ({ default: m.MyLeadershipRecords })));
const PayrollFilings = React.lazy(() => import("./pages/staff/PayrollFilings"));
const DepartmentLeaveReview = React.lazy(() => import("./pages/staff/CampusOperations").then(m => ({default:m.DepartmentLeaveReview})));
const MyExamAssignments = React.lazy(() => import("./pages/staff/CampusOperations").then(m => ({default:m.MyExamAssignments})));
const MyStaffAttendance = React.lazy(() => import("./pages/staff/CampusOperations").then(m => ({default:m.MyStaffAttendance})));
const StaffNotices = React.lazy(() => import("./pages/staff/CampusOperations").then(m => ({default:m.StaffNotices})));
const StaffRequests = React.lazy(() => import("./pages/staff/CampusOperations").then(m => ({default:m.StaffRequests})));
const StudentPlacement = React.lazy(() => import("./pages/staff/CampusOperations").then(m => ({default:m.StudentPlacement})));
const ManageStaffAccess = React.lazy(() => import("./pages/staff/StaffWorkspaces").then(m => ({default:m.ManageStaffAccess})));
const MyWorkspaces = React.lazy(() => import("./pages/staff/StaffWorkspaces").then(m => ({default:m.MyWorkspaces})));
const StaffWorkspaceByPath = React.lazy(() => import("./pages/staff/StaffWorkspaces").then(m => ({default:m.StaffWorkspaceByPath})));
import React from "react";
import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { DashboardPortal } from "./layouts/DashboardLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import { useTenant } from "./context/TenantContext";

// SaaS: marketing site + platform back-office
const CollegeLogin = React.lazy(() => import("./pages/marketing/CollegeLogin"));
const AdminErpImport = React.lazy(() => import("./pages/admin/AdminErpImport"));
const Landing = React.lazy(() => import("./pages/marketing/Landing"));
const Signup = React.lazy(() => import("./pages/marketing/Signup"));
const PartnerDashboard=React.lazy(()=>import("./pages/platform/PartnerDashboard"));
const PartnerAdmin=React.lazy(()=>import("./pages/platform/PartnerAdmin"));
const PlatformLogin = React.lazy(() => import("./pages/platform/PlatformLogin"));
const AccountProfile = React.lazy(() => import("./pages/shared/AccountProfile"));
const PlatformPortal=React.lazy(()=>import("./pages/platform/PlatformPortal"));
const PlatformProfile=React.lazy(()=>import("./pages/platform/PlatformPortal").then(m=>({default:m.PlatformProfile})));
const PlatformDashboard = React.lazy(() => import("./pages/platform/PlatformDashboard"));
const DemoRequest = React.lazy(() => import("./pages/marketing/DemoRequest"));
const CampusDemo = React.lazy(() => import("./pages/marketing/CampusDemo"));
const CollegeAdmissionApply = React.lazy(() => import("./pages/marketing/CollegeAdmissionApply"));
const AdminBilling = React.lazy(() => import("./pages/admin/AdminBilling"));
const AdminPlatformSupport = React.lazy(() => import("./pages/admin/AdminPlatformSupport"));
const AdminWebsite = React.lazy(() => import("./pages/admin/AdminWebsite"));
const AdminEnquiries = React.lazy(() => import("./pages/admin/AdminEnquiries"));
const AdminTransport = React.lazy(() => import("./pages/admin/AdminTransport"));
const StudentBus = React.lazy(() => import("./pages/student/StudentBus"));
const StudentMidResults = React.lazy(() => import("./pages/student/StudentMidResults"));
const MidResultsManager = React.lazy(() => import("./pages/shared/MidResultsManager"));
const CanteenPage = React.lazy(() => import("./pages/shared/CanteenPage"));
const ParentPortal = React.lazy(() => import("./pages/parent/ParentPortal"));
const AdminParents = React.lazy(() => import("./pages/admin/AdminParents"));
const AdminMessaging = React.lazy(() => import("./pages/admin/AdminMessaging"));
const AdminInsights = React.lazy(() => import("./pages/admin/AdminInsights"));
const StudentSuccessRadar = React.lazy(() => import("./pages/shared/StudentSuccessRadar"));
const AdminDataHealth = React.lazy(() => import("./pages/admin/AdminDataHealth"));
const AdminCampusTools = React.lazy(() => import("./pages/admin/AdminCampusTools"));
const AdminOperationsPlus = React.lazy(() => import("./pages/admin/AdminOperationsPlus"));
const StudentCampusServices = React.lazy(() => import("./pages/student/StudentCampusServices"));
const AdminApprovalWorkflows = React.lazy(() => import("./pages/admin/AdminApprovalWorkflows"));
const ApprovalCenter = React.lazy(() => import("./pages/shared/ApprovalCenter"));
const AdminOnlinePayments = React.lazy(() => import("./pages/admin/AdminOnlinePayments"));
const StudentAcademicDocs = React.lazy(() => import("./pages/student/StudentAcademicDocs"));
const CustomPage = React.lazy(() => import("./pages/CustomPage"));
import { SITE, hasPage } from "./config/siteConfig";
const HallTicketsManager = React.lazy(() => import("./pages/shared/HallTicketsManager"));
const Terms = React.lazy(() => import("./pages/marketing/Legal").then(m => ({default:m.Terms})));
const Privacy = React.lazy(() => import("./pages/marketing/Legal").then(m => ({default:m.Privacy})));
const VerifyEmail = React.lazy(() => import("./pages/VerifyEmail"));
const Impersonate = React.lazy(() => import("./pages/Impersonate"));
const DriverTrack = React.lazy(() => import("./pages/DriverTrack"));

const Home = React.lazy(() => import("./pages/Home"));
const About = React.lazy(() => import("./pages/About"));
const CollegeInfo = React.lazy(() => import("./pages/CollegeInfo"));
const FeeDetails = React.lazy(() => import("./pages/FeeDetails"));
const Login = React.lazy(() => import("./pages/Login"));
const ForgotPassword = React.lazy(() => import("./pages/ForgotPassword"));
const ResetPassword = React.lazy(() => import("./pages/ResetPassword"));
const VerifyCertificate = React.lazy(() => import("./pages/VerifyCertificate"));
const VerifyId = React.lazy(() => import("./pages/VerifyId"));

// Shared (used by more than one role)
const MyTimetable = React.lazy(() => import("./pages/shared/MyTimetable"));
const MyIdCard = React.lazy(() => import("./pages/shared/MyIdCard"));

// Student
import StudentDashboard, { StudentPromotionHistory } from "./pages/student/StudentDashboard";
const StudentProfile = React.lazy(() => import("./pages/student/StudentProfile"));
const StudentSubjects = React.lazy(() => import("./pages/student/StudentSubjects"));
const StudentDocuments = React.lazy(() => import("./pages/student/StudentDocuments"));
const StudentAttendance = React.lazy(() => import("./pages/student/StudentAttendance"));
const StudentAssignments = React.lazy(() => import("./pages/student/StudentAssignments"));
const StudentExams = React.lazy(() => import("./pages/student/StudentExams"));
const StudentOnlineExams = React.lazy(() => import("./pages/student/StudentOnlineExams"));
const StudentResults = React.lazy(() => import("./pages/student/StudentResults"));
const StudentFees = React.lazy(() => import("./pages/student/StudentFees"));
const StudentReceipts = React.lazy(() => import("./pages/student/StudentReceipts"));
const StudentCertificates = React.lazy(() => import("./pages/student/StudentCertificates"));
const StudentNotices = React.lazy(() => import("./pages/student/StudentNotices"));
const StudentFaculty = React.lazy(() => import("./pages/student/StudentFaculty"));

// Faculty
const FacultyDashboard = React.lazy(() => import("./pages/faculty/FacultyDashboard"));
const FacultyMyClasses = React.lazy(() => import("./pages/faculty/FacultyMyClasses"));
const FacultySubjects = React.lazy(() => import("./pages/faculty/FacultySubjects"));
const FacultyAttendance = React.lazy(() => import("./pages/faculty/FacultyAttendance"));
const FacultyDocuments = React.lazy(() => import("./pages/faculty/FacultyDocuments"));
const FacultyAssignments = React.lazy(() => import("./pages/faculty/FacultyAssignments"));
const FacultyOnlineExams = React.lazy(() => import("./pages/faculty/FacultyOnlineExams"));
const FacultyMarks = React.lazy(() => import("./pages/faculty/FacultyMarks"));
const FacultyProfile = React.lazy(() => import("./pages/faculty/FacultyProfile"));
const FacultyNotices = React.lazy(() => import("./pages/faculty/FacultyNotices"));
const FacultyStudents = React.lazy(() => import("./pages/faculty/FacultyStudents"));

// HOD
const HodDashboard = React.lazy(() => import("./pages/hod/HodDashboard"));
const HodStudents = React.lazy(() => import("./pages/hod/HodStudents"));
const HodFaculty = React.lazy(() => import("./pages/hod/HodFaculty"));
const HodSubjects = React.lazy(() => import("./pages/hod/HodSubjects"));
const HodAttendance = React.lazy(() => import("./pages/hod/HodAttendance"));
const HodResults = React.lazy(() => import("./pages/hod/HodResults"));
const HodReports = React.lazy(() => import("./pages/hod/HodReports"));

// Accountant
const AccountantDashboard = React.lazy(() => import("./pages/accountant/AccountantDashboard"));
const AccountantStudents = React.lazy(() => import("./pages/accountant/AccountantStudents"));
const AccountantFeeStructure = React.lazy(() => import("./pages/accountant/AccountantFeeStructure"));
const AccountantCollectFees = React.lazy(() => import("./pages/accountant/AccountantCollectFees"));
const AccountantPaymentHistory = React.lazy(() => import("./pages/accountant/AccountantPaymentHistory"));
const AccountantReceipts = React.lazy(() => import("./pages/accountant/AccountantReceipts"));
const AccountantStudentFees = React.lazy(() => import("./pages/accountant/AccountantStudentFees"));

// Admin
const AdminDashboard = React.lazy(() => import("./pages/admin/AdminDashboard"));
const AdminStudents = React.lazy(() => import("./pages/admin/AdminStudents"));
const AdminFaculty = React.lazy(() => import("./pages/admin/AdminFaculty"));
const AdminDepartments = React.lazy(() => import("./pages/admin/AdminDepartments"));
const AdminYearsSemesters = React.lazy(() => import("./pages/admin/AdminYearsSemesters"));
const AdminSections = React.lazy(() => import("./pages/admin/AdminSections"));
const AdminSubjects = React.lazy(() => import("./pages/admin/AdminSubjects"));
const AdminHodManagement = React.lazy(() => import("./pages/admin/AdminHodManagement"));
const AdminStudentPromotion = React.lazy(() => import("./pages/admin/AdminStudentPromotion"));
const AdminAcademicManagement = React.lazy(() => import("./pages/admin/AdminAcademicManagement"));
const AdminExams = React.lazy(() => import("./pages/admin/AdminExams"));
const AdminResults = React.lazy(() => import("./pages/admin/AdminResults"));
const CampusGrowth = React.lazy(() => import("./pages/shared/CampusGrowth"));
const AdminTimetable = React.lazy(() => import("./pages/admin/AdminTimetable"));
const AdminNotices = React.lazy(() => import("./pages/admin/AdminNotices"));
const AdminAttendanceImport = React.lazy(() => import("./pages/admin/AdminAttendanceImport"));
const AdminReports = React.lazy(() => import("./pages/admin/AdminReports"));
const AdminFeeConcessions = React.lazy(() => import("./pages/admin/AdminFeeConcessions"));
const StudentLife = React.lazy(() => import("./pages/student/StudentLife"));
const StudentLeaveReview = React.lazy(() => import("./pages/shared/StudentLeaveReview"));
const AdminOnboardingWizard = React.lazy(() => import("./pages/admin/AdminOnboardingWizard"));
const AdminHostel = React.lazy(() => import("./pages/shared/CampusFacilities").then(m => ({default:m.AdminHostel})));
const StudentHostel = React.lazy(() => import("./pages/shared/CampusFacilities").then(m => ({default:m.StudentHostel})));
const AdminLibrary = React.lazy(() => import("./pages/shared/CampusFacilities").then(m => ({default:m.AdminLibrary})));
const StudentLibrary = React.lazy(() => import("./pages/shared/CampusFacilities").then(m => ({default:m.StudentLibrary})));
const FacultyPayroll = React.lazy(() => import("./pages/shared/FacultyPayroll"));
const AdminSettings = React.lazy(() => import("./pages/admin/AdminSettings"));
const AdminDocuments = React.lazy(() => import("./pages/admin/AdminDocuments"));
const AdminCertificates = React.lazy(() => import("./pages/admin/AdminCertificates"));

// An inner page: the college's own content if it wrote any, else (original college only) the built-in page.
const InnerPage = ({ slug, legacy }) => (hasPage(slug) ? <CustomPage slug={slug} /> : SITE.legacy ? legacy : <CustomPage slug={slug} />);

const CampusEntry = () => <div className="campus-entry"><Outlet /></div>;

function App() {
  const loginFirst=Boolean(rootDomain && window.location.hostname.endsWith("."+rootDomain) && window.location.hostname!=="www."+rootDomain);
  const { isMarketing } = useTenant();

  // Root domain (no college selected): marketing, sign-up and the operator console.
  if (isMarketing) {
    return (
      <React.Suspense fallback={<PageSkeleton />}><Routes>
        <Route element={<CampusEntry />}>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<CollegeLogin />} />
        <Route path="/college-login" element={<CollegeLogin />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/demo" element={<DemoRequest />} />
        <Route path="/try-demo" element={<CampusDemo />} />
        <Route path="/careers/apply/:tenant/:requisitionId" element={<ApplyForCollegeJob />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/platform" element={<PlatformLogin />} />
        </Route>
        <Route element={<PlatformPortal/>}>
          <Route path="/platform/dashboard" element={<PlatformDashboard />} />
          <Route path="/platform/partner" element={<PartnerDashboard />} />
          <Route path="/platform/partners" element={<PartnerAdmin />} />
          <Route path="/platform/profile" element={<PlatformProfile/>}/>
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes></React.Suspense>
    );
  }

  return (
    <React.Suspense fallback={<PageSkeleton />}><Routes>
      {/* Public pages - each is its own route */}
      <Route path="/" element={loginFirst?<Navigate to="/login" replace/>:<Home />} />
      <Route path="/home" element={<Home />} />
      <Route path="/try-demo" element={<CampusDemo />} />
      <Route path="/demo" element={<DemoRequest />} />
      <Route path="/apply" element={<CollegeAdmissionApply />} />
      <Route path="/academics" element={<InnerPage slug="academics" legacy={<CollegeInfo page="academics" />} />} />
      <Route path="/placements" element={<InnerPage slug="placements" legacy={<CollegeInfo page="placements" />} />} />
      <Route path="/campus-life" element={<InnerPage slug="campus-life" legacy={<CollegeInfo page="campus-life" />} />} />
      <Route path="/achievements" element={<InnerPage slug="achievements" legacy={<CollegeInfo page="achievements" />} />} />
      <Route path="/about" element={<InnerPage slug="about" legacy={<About />} />} />
      <Route path="/fee-details" element={<FeeDetails />} />
      <Route element={<CampusEntry />}>
      <Route path="/change-password" element={<PasswordChange />} />
      <Route path="/college-login" element={<CollegeLogin />} />
      <Route path="/login" element={<Login />} />
      <Route path="/forgot-password" element={<ForgotPassword />} />
      <Route path="/reset-password/:token" element={<ResetPassword />} />
      </Route>
      <Route path="/verify/:code" element={<VerifyCertificate />} />
      <Route path="/verify-id/:kind/:id/:code" element={<VerifyId />} />

      <Route path="/terms" element={<Terms />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route path="/verify-email/:token" element={<VerifyEmail />} />
      <Route path="/impersonate" element={<Impersonate />} />
      <Route path="/driver/:token" element={<DriverTrack />} />
      <Route path="/careers/apply/:tenant/:requisitionId" element={<ApplyForCollegeJob />} />
      <Route element={<ProtectedRoute><DashboardPortal /></ProtectedRoute>}>
      <Route path="/account/profile" element={<ProtectedRoute roles={["admin","parent"]}><AccountProfile /></ProtectedRoute>} />
      {/* Student */}
      <Route path="/student" element={<ProtectedRoute roles={["student"]}><StudentDashboard /></ProtectedRoute>} />
      <Route path="/student/profile" element={<ProtectedRoute roles={["student"]}><StudentProfile /></ProtectedRoute>} />
      <Route path="/student/promotion-history" element={<ProtectedRoute roles={["student"]}><StudentPromotionHistory /></ProtectedRoute>} />
      <Route path="/student/subjects" element={<ProtectedRoute roles={["student"]}><StudentSubjects /></ProtectedRoute>} />
      <Route path="/student/timetable" element={<ProtectedRoute roles={["student"]}><MyTimetable /></ProtectedRoute>} />
      <Route path="/student/attendance" element={<ProtectedRoute roles={["student"]}><StudentAttendance /></ProtectedRoute>} />
      <Route path="/student/materials" element={<ProtectedRoute roles={["student"]}><StudentDocuments /></ProtectedRoute>} />
      <Route path="/student/assignments" element={<ProtectedRoute roles={["student"]}><StudentAssignments /></ProtectedRoute>} />
      <Route path="/student/exams" element={<ProtectedRoute roles={["student"]}><StudentExams /></ProtectedRoute>} />
      <Route path="/student/online-exams" element={<ProtectedRoute roles={["student"]}><StudentOnlineExams /></ProtectedRoute>} />
      <Route path="/academic-progress" element={<ProtectedRoute roles={["admin","hod","faculty","student","parent","staff"]}><AcademicProgress /></ProtectedRoute>} />
      <Route path="/student/results" element={<ProtectedRoute roles={["student"]}><StudentResults /></ProtectedRoute>} />
      <Route path="/student/fees" element={<ProtectedRoute roles={["student"]}><StudentFees /></ProtectedRoute>} />
      <Route path="/student/life" element={<ProtectedRoute roles={["student"]}><StudentLife /></ProtectedRoute>} />
      <Route path="/student/receipts" element={<ProtectedRoute roles={["student"]}><StudentReceipts /></ProtectedRoute>} />
      <Route path="/student/id-card" element={<ProtectedRoute roles={["student"]}><MyIdCard /></ProtectedRoute>} />
      <Route path="/student/certificates" element={<ProtectedRoute roles={["student"]}><StudentCertificates /></ProtectedRoute>} />
      <Route path="/student/notices" element={<ProtectedRoute roles={["student"]}><StudentNotices /></ProtectedRoute>} />
      <Route path="/student/faculty" element={<ProtectedRoute roles={["student"]}><StudentFaculty /></ProtectedRoute>} />
      <Route path="/student/mentor" element={<ProtectedRoute roles={["student"]}><AcademicDuties /></ProtectedRoute>} />

      {/* Faculty */}
      <Route path="/faculty" element={<ProtectedRoute roles={["faculty"]}><FacultyDashboard /></ProtectedRoute>} />
      <Route path="/faculty/classes" element={<ProtectedRoute roles={["faculty"]}><FacultyMyClasses /></ProtectedRoute>} />
      <Route path="/faculty/teaching-records" element={<ProtectedRoute roles={["faculty"]}><TeachingRecords /></ProtectedRoute>} />
      <Route path="/faculty/academic-duties" element={<ProtectedRoute roles={["faculty"]}><AcademicDuties /></ProtectedRoute>} />
      <Route path="/faculty/subjects" element={<ProtectedRoute roles={["faculty"]}><FacultySubjects /></ProtectedRoute>} />
      <Route path="/faculty/timetable" element={<ProtectedRoute roles={["faculty"]}><MyTimetable /></ProtectedRoute>} />
      <Route path="/faculty/attendance" element={<ProtectedRoute roles={["faculty"]}><FacultyAttendance /></ProtectedRoute>} />
      <Route path="/faculty/materials" element={<ProtectedRoute roles={["faculty"]}><FacultyDocuments /></ProtectedRoute>} />
      <Route path="/faculty/assignments" element={<ProtectedRoute roles={["faculty"]}><FacultyAssignments /></ProtectedRoute>} />
      <Route path="/faculty/online-exams" element={<ProtectedRoute roles={["faculty"]}><FacultyOnlineExams /></ProtectedRoute>} />
      <Route path="/faculty/marks" element={<ProtectedRoute roles={["faculty"]}><FacultyMarks /></ProtectedRoute>} />
      <Route path="/faculty/profile" element={<ProtectedRoute roles={["faculty"]}><Navigate to="/staff/profile?tab=personal" replace /></ProtectedRoute>} />
      <Route path="/faculty/notices" element={<ProtectedRoute roles={["faculty"]}><FacultyNotices /></ProtectedRoute>} />
      <Route path="/faculty/students" element={<ProtectedRoute roles={["faculty"]}><FacultyStudents /></ProtectedRoute>} />

      {/* HOD - department-scoped, enforced server-side */}
      <Route path="/hod" element={<ProtectedRoute roles={["hod"]}><HodDashboard /></ProtectedRoute>} />
      <Route path="/hod/leave-review" element={<ProtectedRoute roles={["hod"]}><DepartmentLeaveReview /></ProtectedRoute>} />
      <Route path="/hod/students" element={<ProtectedRoute roles={["hod"]}><HodStudents /></ProtectedRoute>} />
      <Route path="/hod/faculty" element={<ProtectedRoute roles={["hod"]}><HodFaculty /></ProtectedRoute>} />
      <Route path="/hod/subjects" element={<ProtectedRoute roles={["hod"]}><HodSubjects /></ProtectedRoute>} />
      <Route path="/hod/sections" element={<ProtectedRoute roles={["hod"]}><AdminSections /></ProtectedRoute>} />
      <Route path="/hod/attendance" element={<ProtectedRoute roles={["hod"]}><HodAttendance /></ProtectedRoute>} />
      <Route path="/hod/timetable" element={<ProtectedRoute roles={["hod"]}><AdminTimetable /></ProtectedRoute>} />
      <Route path="/hod/exams" element={<ProtectedRoute roles={["hod"]}><AdminExams /></ProtectedRoute>} />
      <Route path="/hod/results" element={<ProtectedRoute roles={["hod"]}><HodResults /></ProtectedRoute>} />
      <Route path="/hod/reports" element={<ProtectedRoute roles={["hod"]}><HodReports /></ProtectedRoute>} />
      <Route path="/hod/student-success" element={<ProtectedRoute roles={["hod"]}><StudentSuccessRadar /></ProtectedRoute>} />
      <Route path="/hod/teaching-records" element={<ProtectedRoute roles={["hod"]}><TeachingRecords /></ProtectedRoute>} />
      <Route path="/hod/academic-duties" element={<ProtectedRoute roles={["hod"]}><AcademicDuties /></ProtectedRoute>} />

      {/* Accountant */}
      <Route path="/accountant" element={<ProtectedRoute roles={["accountant"]}><AccountantDashboard /></ProtectedRoute>} />
      <Route path="/accountant/students" element={<ProtectedRoute roles={["accountant"]}><AccountantStudents /></ProtectedRoute>} />
      <Route path="/accountant/fee-structure" element={<ProtectedRoute roles={["accountant", "admin"]}><AccountantFeeStructure /></ProtectedRoute>} />
      <Route path="/admin/fee-structure" element={<ProtectedRoute roles={["admin"]}><AccountantFeeStructure /></ProtectedRoute>} />
      <Route path="/accountant/collect-fees" element={<ProtectedRoute roles={["accountant"]}><AccountantCollectFees /></ProtectedRoute>} />
      <Route path="/accountant/payment-history" element={<ProtectedRoute roles={["accountant"]}><AccountantPaymentHistory /></ProtectedRoute>} />
      <Route path="/accountant/receipts" element={<ProtectedRoute roles={["accountant"]}><AccountantReceipts /></ProtectedRoute>} />
      <Route path="/accountant/students/:studentId" element={<ProtectedRoute roles={["accountant"]}><AccountantStudentFees /></ProtectedRoute>} />

      {/* Admin */}
      <Route path="/admin" element={<ProtectedRoute roles={["admin"]}><AdminDashboard /></ProtectedRoute>} />
      <Route path="/admin/erp-import" element={<ProtectedRoute roles={["admin"]}><AdminErpImport /></ProtectedRoute>} />
      <Route path="/admin/onboarding" element={<ProtectedRoute roles={["admin"]}><AdminOnboardingWizard /></ProtectedRoute>} />
      <Route path="/admin/students" element={<ProtectedRoute roles={["admin"]}><AdminStudents /></ProtectedRoute>} />
      <Route path="/admin/faculty" element={<ProtectedRoute roles={["admin"]}><AdminFaculty /></ProtectedRoute>} />
      <Route path="/admin/departments" element={<ProtectedRoute roles={["admin"]}><AdminDepartments /></ProtectedRoute>} />
      <Route path="/admin/years-semesters" element={<ProtectedRoute roles={["admin"]}><AdminYearsSemesters /></ProtectedRoute>} />
      <Route path="/admin/sections" element={<ProtectedRoute roles={["admin"]}><AdminSections /></ProtectedRoute>} />
      <Route path="/admin/subjects" element={<ProtectedRoute roles={["admin"]}><AdminSubjects /></ProtectedRoute>} />
      <Route path="/admin/teaching-records" element={<ProtectedRoute roles={["admin"]}><TeachingRecords /></ProtectedRoute>} />
      <Route path="/admin/academic-duties" element={<ProtectedRoute roles={["admin"]}><AcademicDuties /></ProtectedRoute>} />
      <Route path="/admin/hod-management" element={<ProtectedRoute roles={["admin"]}><AdminHodManagement /></ProtectedRoute>} />
      <Route path="/admin/student-promotion" element={<ProtectedRoute roles={["admin"]}><AdminStudentPromotion /></ProtectedRoute>} />
      <Route path="/admin/academic-management" element={<ProtectedRoute roles={["admin"]}><AdminAcademicManagement /></ProtectedRoute>} />
      <Route path="/admin/exams" element={<ProtectedRoute roles={["admin"]}><AdminExams /></ProtectedRoute>} />
      <Route path="/admin/results" element={<ProtectedRoute roles={["admin"]}><AdminResults /></ProtectedRoute>} />
      <Route path="/admin/timetable" element={<ProtectedRoute roles={["admin"]}><AdminTimetable /></ProtectedRoute>} />
      <Route path="/admin/notices" element={<ProtectedRoute roles={["admin"]}><AdminNotices /></ProtectedRoute>} />
      <Route path="/admin/attendance-import" element={<ProtectedRoute roles={["admin"]}><AdminAttendanceImport /></ProtectedRoute>} />
      <Route path="/admin/reports" element={<ProtectedRoute roles={["admin"]}><AdminReports /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute roles={["admin"]}><AdminSettings /></ProtectedRoute>} />
      <Route path="/admin/transport" element={<ProtectedRoute roles={["admin"]}><AdminTransport /></ProtectedRoute>} />
      <Route path="/faculty/mid-results" element={<ProtectedRoute roles={["faculty"]}><MidResultsManager /></ProtectedRoute>} />
      <Route path="/hod/mid-results" element={<ProtectedRoute roles={["hod"]}><MidResultsManager /></ProtectedRoute>} />
      <Route path="/admin/mid-results" element={<ProtectedRoute roles={["admin"]}><MidResultsManager /></ProtectedRoute>} />
      <Route path="/admin/canteen" element={<ProtectedRoute roles={["admin"]}><CanteenPage mode="admin" /></ProtectedRoute>} />
      <Route path="/accountant/canteen" element={<ProtectedRoute roles={["accountant"]}><CanteenPage mode="accountant" /></ProtectedRoute>} />
      <Route path="/student/canteen" element={<ProtectedRoute roles={["student"]}><CanteenPage mode="student" /></ProtectedRoute>} />
      <Route path="/parent/canteen" element={<ProtectedRoute roles={["parent"]}><CanteenPage mode="parent" /></ProtectedRoute>} />
      <Route path="/staff/canteen-purchases" element={<ProtectedRoute roles={["staff","faculty","hod","accountant"]}><CanteenPage mode="purchase" /></ProtectedRoute>} />
      <Route path="/parent" element={<ProtectedRoute roles={["parent"]}><ParentPortal /></ProtectedRoute>} />
      <Route path="/student/hall-ticket" element={<ProtectedRoute roles={["student"]}><StudentAcademicDocs /></ProtectedRoute>} />
      <Route path="/admin/hall-tickets" element={<ProtectedRoute roles={["admin"]}><HallTicketsManager /></ProtectedRoute>} />
      <Route path="/hod/hall-tickets" element={<ProtectedRoute roles={["hod"]}><HallTicketsManager /></ProtectedRoute>} />
      <Route path="/admin/online-payments" element={<ProtectedRoute roles={["admin"]}><AdminOnlinePayments /></ProtectedRoute>} />
      <Route path="/admin/growth" element={<ProtectedRoute roles={["admin"]}><CampusGrowth mode="admin" /></ProtectedRoute>} />
      <Route path="/student/development" element={<ProtectedRoute roles={["student"]}><CampusGrowth mode="student" /></ProtectedRoute>} />
      <Route path="/faculty/substitutions" element={<ProtectedRoute roles={["faculty", "hod"]}><CampusGrowth mode="faculty" /></ProtectedRoute>} />
      <Route path="/accountant/campus-charges" element={<ProtectedRoute roles={["accountant"]}><CampusGrowth mode="accountant" /></ProtectedRoute>} />
      <Route path="/staff/growth/:mode" element={<ProtectedRoute roles={["faculty", "hod", "accountant", "staff"]}><CampusGrowth mode="staff" /></ProtectedRoute>} />
      <Route path="/admin/insights" element={<ProtectedRoute roles={["admin"]}><AdminInsights /></ProtectedRoute>} />
      <Route path="/admin/student-success" element={<ProtectedRoute roles={["admin"]}><StudentSuccessRadar /></ProtectedRoute>} />
      <Route path="/admin/data-health" element={<ProtectedRoute roles={["admin"]}><AdminDataHealth /></ProtectedRoute>} />
      <Route path="/admin/campus-tools" element={<ProtectedRoute roles={["admin"]}><AdminCampusTools /></ProtectedRoute>} />
      <Route path="/admin/campus-operations-plus" element={<ProtectedRoute roles={["admin"]}><AdminOperationsPlus /></ProtectedRoute>} />
      <Route path="/student/campus" element={<ProtectedRoute roles={["student"]}><StudentCampusServices /></ProtectedRoute>} />
      <Route path="/admin/approval-workflows" element={<ProtectedRoute roles={["admin"]}><AdminApprovalWorkflows /></ProtectedRoute>} />
      <Route path="/approvals" element={<ProtectedRoute roles={["admin", "faculty", "hod", "accountant", "staff", "student"]}><ApprovalCenter /></ProtectedRoute>} />
      <Route path="/admin/messaging" element={<ProtectedRoute roles={["admin"]}><AdminMessaging /></ProtectedRoute>} />
      <Route path="/admin/parents" element={<ProtectedRoute roles={["admin"]}><AdminParents /></ProtectedRoute>} />
      <Route path="/student/mid-results" element={<ProtectedRoute roles={["student"]}><StudentMidResults /></ProtectedRoute>} />
      <Route path="/student/bus" element={<ProtectedRoute roles={["student"]} service="transport"><StudentBus /></ProtectedRoute>} />
      <Route path="/admin/enquiries" element={<ProtectedRoute roles={["admin"]}><AdminEnquiries /></ProtectedRoute>} />
      <Route path="/admin/website" element={<ProtectedRoute roles={["admin"]}><AdminWebsite /></ProtectedRoute>} />
      <Route path="/admin/billing" element={<ProtectedRoute roles={["admin"]}><AdminBilling /></ProtectedRoute>} />
      <Route path="/admin/platform-support" element={<ProtectedRoute roles={["admin"]}><AdminPlatformSupport /></ProtectedRoute>} />
      {/* Not in the sidebar (Admin's list is deliberately short per spec) but
          kept reachable - materials/certificates still need somewhere to live. */}
      <Route path="/admin/materials" element={<ProtectedRoute roles={["admin"]}><AdminDocuments /></ProtectedRoute>} />
      <Route path="/admin/fees" element={<ProtectedRoute roles={["admin"]}><AccountantStudents /></ProtectedRoute>} />
      <Route path="/admin/fees/:studentId" element={<ProtectedRoute roles={["admin"]}><AccountantStudentFees /></ProtectedRoute>} />
      <Route path="/admin/fee-concessions" element={<ProtectedRoute roles={["admin"]}><AdminFeeConcessions /></ProtectedRoute>} />
      <Route path="/staff/fee-concessions" element={<ProtectedRoute roles={["admin", "faculty", "hod", "accountant", "staff"]}><AdminFeeConcessions /></ProtectedRoute>} />
      <Route path="/admin/student-leaves" element={<ProtectedRoute roles={["admin"]}><StudentLeaveReview /></ProtectedRoute>} />
      <Route path="/hod/student-leaves" element={<ProtectedRoute roles={["hod"]}><StudentLeaveReview /></ProtectedRoute>} />
      <Route path="/faculty/student-leaves" element={<ProtectedRoute roles={["faculty"]}><StudentLeaveReview /></ProtectedRoute>} />
      <Route path="/admin/collect-fees" element={<ProtectedRoute roles={["admin"]}><AccountantCollectFees /></ProtectedRoute>} />
      <Route path="/admin/certificates" element={<ProtectedRoute roles={["admin"]}><AdminCertificates /></ProtectedRoute>} />

      <Route path="/admin/hostel" element={<ProtectedRoute roles={["admin"]}><AdminHostel /></ProtectedRoute>} />
      <Route path="/admin/library" element={<ProtectedRoute roles={["admin"]}><AdminLibrary /></ProtectedRoute>} />
      <Route path="/student/hostel" element={<ProtectedRoute roles={["student"]} service="hostel"><StudentHostel /></ProtectedRoute>} />
      <Route path="/student/library" element={<ProtectedRoute roles={["student"]}><StudentLibrary /></ProtectedRoute>} />
      <Route path="/admin/governance" element={<ProtectedRoute roles={["admin"]}><GovernancePage /></ProtectedRoute>} />
      <Route path="/staff/profile" element={<ProtectedRoute roles={["staff", "faculty", "hod", "accountant"]}><StaffMyProfile /></ProtectedRoute>} />
      <Route path="/admin/staff-profiles" element={<ProtectedRoute roles={["admin"]}><StaffProfileOffice /></ProtectedRoute>} />
      <Route path="/staff/hiring" element={<ProtectedRoute roles={["admin", "staff", "faculty", "hod", "accountant"]}><Hiring /></ProtectedRoute>} />
      <Route path="/staff/onboarding" element={<ProtectedRoute roles={["staff", "faculty", "hod", "accountant"]}><Navigate to="/staff/profile?tab=onboarding" replace /></ProtectedRoute>} />
      <Route path="/staff/employment-terms" element={<ProtectedRoute roles={["admin", "staff", "faculty", "hod", "accountant"]}><EmploymentTerms /></ProtectedRoute>} />
      <Route path="/staff/my-employment" element={<ProtectedRoute roles={["staff", "faculty", "hod", "accountant"]}><Navigate to="/staff/profile?tab=employment" replace /></ProtectedRoute>} />
      <Route path="/staff/exit" element={<ProtectedRoute roles={["staff", "faculty", "hod", "accountant"]}><Navigate to="/staff/profile?tab=exit" replace /></ProtectedRoute>} />
      <Route path="/staff/exit-office" element={<ProtectedRoute roles={["admin", "staff", "faculty", "hod", "accountant"]}><EmploymentExits /></ProtectedRoute>} />
      <Route path="/staff/assignments" element={<ProtectedRoute roles={["staff", "faculty", "hod", "accountant"]}><Navigate to="/staff/profile?tab=duties" replace /></ProtectedRoute>} />
      <Route path="/admin/custom-roles" element={<ProtectedRoute roles={["admin"]}><CollegeRoles /></ProtectedRoute>} />
      <Route path="/admin/staff-access" element={<ProtectedRoute roles={["admin"]}><ManageStaffAccess /></ProtectedRoute>} />
      <Route path="/staff/advanced/:mode" element={<ProtectedRoute roles={["faculty", "hod", "accountant", "staff", "admin"]}><AdvancedCampus /></ProtectedRoute>} />
      <Route path="/student/exam-services" element={<ProtectedRoute roles={["student"]}><AdvancedCampus section="exam-student" /></ProtectedRoute>} />
      <Route path="/student/placement-training" element={<ProtectedRoute roles={["student"]}><AdvancedCampus section="placement-student" /></ProtectedRoute>} />
      <Route path="/staff/attendance" element={<ProtectedRoute roles={["staff"]}><Navigate to="/staff/profile?tab=attendance" replace /></ProtectedRoute>} />
      <Route path="/staff/payslips" element={<ProtectedRoute roles={["staff"]}><Navigate to="/staff/profile?tab=salary" replace /></ProtectedRoute>} />
      <Route path="/staff/exam-duties" element={<ProtectedRoute roles={["staff", "faculty", "hod"]}><Navigate to="/staff/profile?tab=duties" replace /></ProtectedRoute>} />
      <Route path="/student/exam-seats" element={<ProtectedRoute roles={["student"]}><MyExamAssignments /></ProtectedRoute>} />
      <Route path="/staff/notices" element={<ProtectedRoute roles={["staff"]}><Navigate to="/staff/profile?tab=duties" replace /></ProtectedRoute>} />
      <Route path="/staff/requests" element={<ProtectedRoute roles={["faculty", "hod", "accountant", "staff"]}><StaffRequests /></ProtectedRoute>} />
      <Route path="/student/requests" element={<ProtectedRoute roles={["student"]}><StaffRequests /></ProtectedRoute>} />
      <Route path="/student/placements" element={<ProtectedRoute roles={["student"]}><StudentPlacement /></ProtectedRoute>} />
      <Route path="/staff" element={<ProtectedRoute roles={["faculty", "hod", "accountant", "staff"]}><MyWorkspaces /></ProtectedRoute>} />
      <Route path="/staff/:workspacePath" element={
        <ProtectedRoute roles={["faculty", "hod", "accountant", "staff"]}><StaffWorkspaceByPath /></ProtectedRoute>
      } />
      <Route path="/staff/payroll-filings" element={<ProtectedRoute roles={["admin", "staff", "faculty", "hod", "accountant"]}><PayrollFilings /></ProtectedRoute>} />
      <Route path="/admin/payroll" element={<ProtectedRoute roles={["admin"]}><FacultyPayroll admin /></ProtectedRoute>} />
      <Route path="/faculty/payslips" element={<ProtectedRoute roles={["faculty"]}><Navigate to="/staff/profile?tab=salary" replace /></ProtectedRoute>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes></React.Suspense>
  );
}

export default App;
