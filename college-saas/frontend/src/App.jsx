import {rootDomain} from "./utils/tenant";
import PageSkeleton from "./components/ui/PageSkeleton";
import { lazy as lazyPage } from "react";
const AcademicProgress = React.lazy(() => import("./features/shared/pages/AcademicProgress"));
const PasswordChange = React.lazy(() => import("./features/auth/pages/PasswordChange"));
const AcademicDuties = React.lazy(() => import("./features/shared/pages/AcademicDuties"));
const TeachingRecords = React.lazy(() => import("./features/shared/pages/TeachingRecords"));
const ApplyForCollegeJob = React.lazy(() => import("./features/staff/pages/ApplyForCollegeJob"));
const Hiring = React.lazy(() => import("./features/staff/pages/Hiring"));
const StaffMyProfile = React.lazy(() => import("./features/staff/pages/StaffMyProfile"));
const StaffProfileOffice = React.lazy(() => import("./features/staff/pages/StaffMyProfile").then(m => ({default:m.StaffProfileOffice})));
const EmploymentTerms = React.lazy(() => import("./features/staff/pages/EmploymentTerms"));
const EmploymentExits = React.lazy(() => import("./features/staff/pages/EmploymentExits"));
const CollegeRoles = React.lazy(() => import("./features/staff/pages/CollegeRoles"));
const AdvancedCampus = lazyPage(() => import("./features/staff/pages/AdvancedCampus").then(m => ({ default: m.default })));
const GovernancePage = lazyPage(() => import("./features/staff/pages/AdvancedCampus").then(m => ({ default: m.GovernancePage })));
const MyLeadershipRecords = lazyPage(() => import("./features/staff/pages/AdvancedCampus").then(m => ({ default: m.MyLeadershipRecords })));
const PayrollFilings = React.lazy(() => import("./features/staff/pages/PayrollFilings"));
const DepartmentLeaveReview = React.lazy(() => import("./features/staff/pages/CampusOperations").then(m => ({default:m.DepartmentLeaveReview})));
const MyExamAssignments = React.lazy(() => import("./features/staff/pages/CampusOperations").then(m => ({default:m.MyExamAssignments})));
const MyStaffAttendance = React.lazy(() => import("./features/staff/pages/CampusOperations").then(m => ({default:m.MyStaffAttendance})));
const StaffNotices = React.lazy(() => import("./features/staff/pages/CampusOperations").then(m => ({default:m.StaffNotices})));
const StaffRequests = React.lazy(() => import("./features/staff/pages/CampusOperations").then(m => ({default:m.StaffRequests})));
const StudentPlacement = React.lazy(() => import("./features/staff/pages/CampusOperations").then(m => ({default:m.StudentPlacement})));
const ManageStaffAccess = React.lazy(() => import("./features/staff/pages/StaffWorkspaces").then(m => ({default:m.ManageStaffAccess})));
const MyWorkspaces = React.lazy(() => import("./features/staff/pages/StaffWorkspaces").then(m => ({default:m.MyWorkspaces})));
const StaffWorkspaceByPath = React.lazy(() => import("./features/staff/pages/StaffWorkspaces").then(m => ({default:m.StaffWorkspaceByPath})));
import React from "react";
import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { DashboardPortal } from "./layouts/DashboardLayout";
import ProtectedRoute from "./components/auth/ProtectedRoute";
import { useTenant } from "./context/TenantContext";

// SaaS: marketing site + platform back-office
const CollegeLogin = React.lazy(() => import("./features/marketing/pages/CollegeLogin"));
const AdminErpImport = React.lazy(() => import("./features/admin/pages/AdminErpImport"));
const Landing = React.lazy(() => import("./features/marketing/pages/Landing"));
const Signup = React.lazy(() => import("./features/marketing/pages/Signup"));
const PartnerDashboard=React.lazy(()=>import("./features/platform/pages/PartnerDashboard"));
const PartnerAdmin=React.lazy(()=>import("./features/platform/pages/PartnerAdmin"));
const PlatformLogin = React.lazy(() => import("./features/platform/pages/PlatformLogin"));
const AccountProfile = React.lazy(() => import("./features/shared/pages/AccountProfile"));
const PlatformPortal=React.lazy(()=>import("./features/platform/pages/PlatformPortal"));
const PlatformProfile=React.lazy(()=>import("./features/platform/pages/PlatformPortal").then(m=>({default:m.PlatformProfile})));
const PlatformDashboard = React.lazy(() => import("./features/platform/pages/PlatformDashboard"));
const DemoRequest = React.lazy(() => import("./features/marketing/pages/DemoRequest"));
const CampusDemo = React.lazy(() => import("./features/marketing/pages/CampusDemo"));
const CollegeAdmissionApply = React.lazy(() => import("./features/marketing/pages/CollegeAdmissionApply"));
const AdminBilling = React.lazy(() => import("./features/admin/pages/AdminBilling"));
const AdminPlatformSupport = React.lazy(() => import("./features/admin/pages/AdminPlatformSupport"));
const AdminWebsite = React.lazy(() => import("./features/admin/pages/AdminWebsite"));
const AdminEnquiries = React.lazy(() => import("./features/admin/pages/AdminEnquiries"));
const AdminTransport = React.lazy(() => import("./features/admin/pages/AdminTransport"));
const StudentBus = React.lazy(() => import("./features/student/pages/StudentBus"));
const StudentMidResults = React.lazy(() => import("./features/student/pages/StudentMidResults"));
const MidResultsManager = React.lazy(() => import("./features/shared/pages/MidResultsManager"));
const CanteenPage = React.lazy(() => import("./features/shared/pages/CanteenPage"));
const ParentPortal = React.lazy(() => import("./features/parent/pages/ParentPortal"));
const AdminParents = React.lazy(() => import("./features/admin/pages/AdminParents"));
const AdminMessaging = React.lazy(() => import("./features/admin/pages/AdminMessaging"));
const AdminInsights = React.lazy(() => import("./features/admin/pages/AdminInsights"));
const StudentSuccessRadar = React.lazy(() => import("./features/shared/pages/StudentSuccessRadar"));
const AdminDataHealth = React.lazy(() => import("./features/admin/pages/AdminDataHealth"));
const AdminCampusTools = React.lazy(() => import("./features/admin/pages/AdminCampusTools"));
const AdminOperationsPlus = React.lazy(() => import("./features/admin/pages/AdminOperationsPlus"));
const StudentCampusServices = React.lazy(() => import("./features/student/pages/StudentCampusServices"));
const AdminApprovalWorkflows = React.lazy(() => import("./features/admin/pages/AdminApprovalWorkflows"));
const ApprovalCenter = React.lazy(() => import("./features/shared/pages/ApprovalCenter"));
const AdminOnlinePayments = React.lazy(() => import("./features/admin/pages/AdminOnlinePayments"));
const StudentAcademicDocs = React.lazy(() => import("./features/student/pages/StudentAcademicDocs"));
const CustomPage = React.lazy(() => import("./features/public/pages/CustomPage"));
import { SITE, hasPage } from "./config/siteConfig";
const HallTicketsManager = React.lazy(() => import("./features/shared/pages/HallTicketsManager"));
const Terms = React.lazy(() => import("./features/marketing/pages/Legal").then(m => ({default:m.Terms})));
const Privacy = React.lazy(() => import("./features/marketing/pages/Legal").then(m => ({default:m.Privacy})));
const VerifyEmail = React.lazy(() => import("./features/auth/pages/VerifyEmail"));
const Impersonate = React.lazy(() => import("./features/auth/pages/Impersonate"));
const DriverTrack = React.lazy(() => import("./features/public/pages/DriverTrack"));

const Home = React.lazy(() => import("./features/public/pages/Home"));
const About = React.lazy(() => import("./features/public/pages/About"));
const CollegeInfo = React.lazy(() => import("./features/public/pages/CollegeInfo"));
const FeeDetails = React.lazy(() => import("./features/public/pages/FeeDetails"));
const Login = React.lazy(() => import("./features/auth/pages/Login"));
const ForgotPassword = React.lazy(() => import("./features/auth/pages/ForgotPassword"));
const ResetPassword = React.lazy(() => import("./features/auth/pages/ResetPassword"));
const VerifyCertificate = React.lazy(() => import("./features/public/pages/VerifyCertificate"));
const VerifyId = React.lazy(() => import("./features/public/pages/VerifyId"));

// Shared (used by more than one role)
const MyTimetable = React.lazy(() => import("./features/shared/pages/MyTimetable"));
const MyIdCard = React.lazy(() => import("./features/shared/pages/MyIdCard"));

// Student
import StudentDashboard, { StudentPromotionHistory } from "./features/student/pages/StudentDashboard";
const StudentProfile = React.lazy(() => import("./features/student/pages/StudentProfile"));
const StudentSubjects = React.lazy(() => import("./features/student/pages/StudentSubjects"));
const StudentDocuments = React.lazy(() => import("./features/student/pages/StudentDocuments"));
const StudentAttendance = React.lazy(() => import("./features/student/pages/StudentAttendance"));
const StudentAssignments = React.lazy(() => import("./features/student/pages/StudentAssignments"));
const StudentExams = React.lazy(() => import("./features/student/pages/StudentExams"));
const StudentOnlineExams = React.lazy(() => import("./features/student/pages/StudentOnlineExams"));
const StudentResults = React.lazy(() => import("./features/student/pages/StudentResults"));
const StudentFees = React.lazy(() => import("./features/student/pages/StudentFees"));
const StudentReceipts = React.lazy(() => import("./features/student/pages/StudentReceipts"));
const StudentCertificates = React.lazy(() => import("./features/student/pages/StudentCertificates"));
const StudentNotices = React.lazy(() => import("./features/student/pages/StudentNotices"));
const StudentFaculty = React.lazy(() => import("./features/student/pages/StudentFaculty"));

// Faculty
const FacultyDashboard = React.lazy(() => import("./features/faculty/pages/FacultyDashboard"));
const FacultyMyClasses = React.lazy(() => import("./features/faculty/pages/FacultyMyClasses"));
const FacultySubjects = React.lazy(() => import("./features/faculty/pages/FacultySubjects"));
const FacultyAttendance = React.lazy(() => import("./features/faculty/pages/FacultyAttendance"));
const FacultyDocuments = React.lazy(() => import("./features/faculty/pages/FacultyDocuments"));
const FacultyAssignments = React.lazy(() => import("./features/faculty/pages/FacultyAssignments"));
const FacultyOnlineExams = React.lazy(() => import("./features/faculty/pages/FacultyOnlineExams"));
const FacultyMarks = React.lazy(() => import("./features/faculty/pages/FacultyMarks"));
const FacultyProfile = React.lazy(() => import("./features/faculty/pages/FacultyProfile"));
const FacultyNotices = React.lazy(() => import("./features/faculty/pages/FacultyNotices"));
const FacultyStudents = React.lazy(() => import("./features/faculty/pages/FacultyStudents"));

// HOD
const HodDashboard = React.lazy(() => import("./features/hod/pages/HodDashboard"));
const HodStudents = React.lazy(() => import("./features/hod/pages/HodStudents"));
const HodFaculty = React.lazy(() => import("./features/hod/pages/HodFaculty"));
const HodSubjects = React.lazy(() => import("./features/hod/pages/HodSubjects"));
const HodAttendance = React.lazy(() => import("./features/hod/pages/HodAttendance"));
const HodResults = React.lazy(() => import("./features/hod/pages/HodResults"));
const HodReports = React.lazy(() => import("./features/hod/pages/HodReports"));

// Accountant
const AccountantDashboard = React.lazy(() => import("./features/accountant/pages/AccountantDashboard"));
const AccountantStudents = React.lazy(() => import("./features/accountant/pages/AccountantStudents"));
const AccountantFeeStructure = React.lazy(() => import("./features/accountant/pages/AccountantFeeStructure"));
const AccountantCollectFees = React.lazy(() => import("./features/accountant/pages/AccountantCollectFees"));
const AccountantPaymentHistory = React.lazy(() => import("./features/accountant/pages/AccountantPaymentHistory"));
const AccountantReceipts = React.lazy(() => import("./features/accountant/pages/AccountantReceipts"));
const AccountantStudentFees = React.lazy(() => import("./features/accountant/pages/AccountantStudentFees"));

// Admin
const AdminDashboard = React.lazy(() => import("./features/admin/pages/AdminDashboard"));
const AdminStudents = React.lazy(() => import("./features/admin/pages/AdminStudents"));
const AdminFaculty = React.lazy(() => import("./features/admin/pages/AdminFaculty"));
const AdminDepartments = React.lazy(() => import("./features/admin/pages/AdminDepartments"));
const AdminYearsSemesters = React.lazy(() => import("./features/admin/pages/AdminYearsSemesters"));
const AdminSections = React.lazy(() => import("./features/admin/pages/AdminSections"));
const AdminSubjects = React.lazy(() => import("./features/admin/pages/AdminSubjects"));
const AdminHodManagement = React.lazy(() => import("./features/admin/pages/AdminHodManagement"));
const AdminStudentPromotion = React.lazy(() => import("./features/admin/pages/AdminStudentPromotion"));
const AdminAcademicManagement = React.lazy(() => import("./features/admin/pages/AdminAcademicManagement"));
const AdminExams = React.lazy(() => import("./features/admin/pages/AdminExams"));
const AdminResults = React.lazy(() => import("./features/admin/pages/AdminResults"));
const CampusGrowth = React.lazy(() => import("./features/shared/pages/CampusGrowth"));
const AdminTimetable = React.lazy(() => import("./features/admin/pages/AdminTimetable"));
const AdminNotices = React.lazy(() => import("./features/admin/pages/AdminNotices"));
const AdminAttendanceImport = React.lazy(() => import("./features/admin/pages/AdminAttendanceImport"));
const AdminReports = React.lazy(() => import("./features/admin/pages/AdminReports"));
const AdminFeeConcessions = React.lazy(() => import("./features/admin/pages/AdminFeeConcessions"));
const StudentLife = React.lazy(() => import("./features/student/pages/StudentLife"));
const StudentLeaveReview = React.lazy(() => import("./features/shared/pages/StudentLeaveReview"));
const AdminOnboardingWizard = React.lazy(() => import("./features/admin/pages/AdminOnboardingWizard"));
const AdminHostel = React.lazy(() => import("./features/shared/pages/CampusFacilities").then(m => ({default:m.AdminHostel})));
const StudentHostel = React.lazy(() => import("./features/shared/pages/CampusFacilities").then(m => ({default:m.StudentHostel})));
const AdminLibrary = React.lazy(() => import("./features/shared/pages/CampusFacilities").then(m => ({default:m.AdminLibrary})));
const StudentLibrary = React.lazy(() => import("./features/shared/pages/CampusFacilities").then(m => ({default:m.StudentLibrary})));
const FacultyPayroll = React.lazy(() => import("./features/shared/pages/FacultyPayroll"));
const AdminSettings = React.lazy(() => import("./features/admin/pages/AdminSettings"));
const AdminDocuments = React.lazy(() => import("./features/admin/pages/AdminDocuments"));
const AdminCertificates = React.lazy(() => import("./features/admin/pages/AdminCertificates"));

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
