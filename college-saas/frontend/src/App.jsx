import AcademicDuties from "./pages/shared/AcademicDuties";
import TeachingRecords from "./pages/shared/TeachingRecords";
import ApplyForCollegeJob from "./pages/staff/ApplyForCollegeJob";
import Hiring from "./pages/staff/Hiring";
import EmploymentTerms from "./pages/staff/EmploymentTerms";
import EmploymentExits from "./pages/staff/EmploymentExits";
import CollegeRoles from "./pages/staff/CollegeRoles";
import AdvancedCampus, { GovernancePage, MyLeadershipRecords } from "./pages/staff/AdvancedCampus";
import PayrollFilings from "./pages/staff/PayrollFilings";
import { DepartmentLeaveReview, MyExamAssignments, MyStaffAttendance, StaffNotices, StaffRequests, StudentPlacement } from "./pages/staff/CampusOperations";
import { ManageStaffAccess, MyWorkspaces, StaffWorkspace, staffWorkspacePaths } from "./pages/staff/StaffWorkspaces";
import React from "react";
import { Routes, Route, Navigate, Outlet } from "react-router-dom";
import { DashboardPortal } from "./layouts/DashboardLayout";
import ProtectedRoute from "./components/ProtectedRoute";
import { useTenant } from "./context/TenantContext";

// SaaS: marketing site + platform back-office
import Landing from "./pages/marketing/Landing";
import Signup from "./pages/marketing/Signup";
import PlatformLogin from "./pages/platform/PlatformLogin";
import PlatformDashboard from "./pages/platform/PlatformDashboard";
import DemoRequest from "./pages/marketing/DemoRequest";
import CampusDemo from "./pages/marketing/CampusDemo";
import CollegeAdmissionApply from "./pages/marketing/CollegeAdmissionApply";
import AdminBilling from "./pages/admin/AdminBilling";
import AdminPlatformSupport from "./pages/admin/AdminPlatformSupport";
import AdminWebsite from "./pages/admin/AdminWebsite";
import AdminEnquiries from "./pages/admin/AdminEnquiries";
import AdminTransport from "./pages/admin/AdminTransport";
import StudentBus from "./pages/student/StudentBus";
import StudentMidResults from "./pages/student/StudentMidResults";
import MidResultsManager from "./pages/shared/MidResultsManager";
import ParentPortal from "./pages/parent/ParentPortal";
import AdminParents from "./pages/admin/AdminParents";
import AdminMessaging from "./pages/admin/AdminMessaging";
import AdminInsights from "./pages/admin/AdminInsights";
import StudentSuccessRadar from "./pages/shared/StudentSuccessRadar";
import AdminDataHealth from "./pages/admin/AdminDataHealth";
import AdminCampusTools from "./pages/admin/AdminCampusTools";
import AdminOperationsPlus from "./pages/admin/AdminOperationsPlus";
import StudentCampusServices from "./pages/student/StudentCampusServices";
import AdminApprovalWorkflows from "./pages/admin/AdminApprovalWorkflows";
import ApprovalCenter from "./pages/shared/ApprovalCenter";
import AdminOnlinePayments from "./pages/admin/AdminOnlinePayments";
import StudentAcademicDocs from "./pages/student/StudentAcademicDocs";
import CustomPage from "./pages/CustomPage";
import { SITE, hasPage } from "./config/siteConfig";
import HallTicketsManager from "./pages/shared/HallTicketsManager";
import { Terms, Privacy } from "./pages/marketing/Legal";
import VerifyEmail from "./pages/VerifyEmail";
import Impersonate from "./pages/Impersonate";
import DriverTrack from "./pages/DriverTrack";

import Home from "./pages/Home";
import About from "./pages/About";
import CollegeInfo from "./pages/CollegeInfo";
import FeeDetails from "./pages/FeeDetails";
import Login from "./pages/Login";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import VerifyCertificate from "./pages/VerifyCertificate";
import VerifyId from "./pages/VerifyId";

// Shared (used by more than one role)
import MyTimetable from "./pages/shared/MyTimetable";
import MyIdCard from "./pages/shared/MyIdCard";

// Student
import StudentDashboard, { StudentPromotionHistory } from "./pages/student/StudentDashboard";
import StudentProfile from "./pages/student/StudentProfile";
import StudentSubjects from "./pages/student/StudentSubjects";
import StudentDocuments from "./pages/student/StudentDocuments";
import StudentAttendance from "./pages/student/StudentAttendance";
import StudentAssignments from "./pages/student/StudentAssignments";
import StudentExams from "./pages/student/StudentExams";
import StudentOnlineExams from "./pages/student/StudentOnlineExams";
import StudentResults from "./pages/student/StudentResults";
import StudentFees from "./pages/student/StudentFees";
import StudentReceipts from "./pages/student/StudentReceipts";
import StudentCertificates from "./pages/student/StudentCertificates";
import StudentNotices from "./pages/student/StudentNotices";
import StudentFaculty from "./pages/student/StudentFaculty";

// Faculty
import FacultyDashboard from "./pages/faculty/FacultyDashboard";
import FacultyMyClasses from "./pages/faculty/FacultyMyClasses";
import FacultySubjects from "./pages/faculty/FacultySubjects";
import FacultyAttendance from "./pages/faculty/FacultyAttendance";
import FacultyDocuments from "./pages/faculty/FacultyDocuments";
import FacultyAssignments from "./pages/faculty/FacultyAssignments";
import FacultyOnlineExams from "./pages/faculty/FacultyOnlineExams";
import FacultyMarks from "./pages/faculty/FacultyMarks";
import FacultyProfile from "./pages/faculty/FacultyProfile";
import FacultyNotices from "./pages/faculty/FacultyNotices";
import FacultyStudents from "./pages/faculty/FacultyStudents";

// HOD
import HodDashboard from "./pages/hod/HodDashboard";
import HodStudents from "./pages/hod/HodStudents";
import HodFaculty from "./pages/hod/HodFaculty";
import HodSubjects from "./pages/hod/HodSubjects";
import HodAttendance from "./pages/hod/HodAttendance";
import HodResults from "./pages/hod/HodResults";
import HodReports from "./pages/hod/HodReports";

// Accountant
import AccountantDashboard from "./pages/accountant/AccountantDashboard";
import AccountantStudents from "./pages/accountant/AccountantStudents";
import AccountantFeeStructure from "./pages/accountant/AccountantFeeStructure";
import AccountantCollectFees from "./pages/accountant/AccountantCollectFees";
import AccountantPaymentHistory from "./pages/accountant/AccountantPaymentHistory";
import AccountantReceipts from "./pages/accountant/AccountantReceipts";
import AccountantStudentFees from "./pages/accountant/AccountantStudentFees";

// Admin
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminStudents from "./pages/admin/AdminStudents";
import AdminFaculty from "./pages/admin/AdminFaculty";
import AdminDepartments from "./pages/admin/AdminDepartments";
import AdminYearsSemesters from "./pages/admin/AdminYearsSemesters";
import AdminSections from "./pages/admin/AdminSections";
import AdminSubjects from "./pages/admin/AdminSubjects";
import AdminHodManagement from "./pages/admin/AdminHodManagement";
import AdminStudentPromotion from "./pages/admin/AdminStudentPromotion";
import AdminAcademicManagement from "./pages/admin/AdminAcademicManagement";
import AdminExams from "./pages/admin/AdminExams";
import AdminResults from "./pages/admin/AdminResults";
import AdminTimetable from "./pages/admin/AdminTimetable";
import AdminNotices from "./pages/admin/AdminNotices";
import AdminReports from "./pages/admin/AdminReports";
import AdminFeeConcessions from "./pages/admin/AdminFeeConcessions";
import StudentLife from "./pages/student/StudentLife";
import StudentLeaveReview from "./pages/shared/StudentLeaveReview";
import AdminOnboardingWizard from "./pages/admin/AdminOnboardingWizard";
import { AdminHostel, StudentHostel, AdminLibrary, StudentLibrary } from "./pages/shared/CampusFacilities";
import FacultyPayroll from "./pages/shared/FacultyPayroll";
import AdminSettings from "./pages/admin/AdminSettings";
import AdminDocuments from "./pages/admin/AdminDocuments";
import AdminCertificates from "./pages/admin/AdminCertificates";

// An inner page: the college's own content if it wrote any, else (original college only) the built-in page.
const InnerPage = ({ slug, legacy }) => (hasPage(slug) ? <CustomPage slug={slug} /> : SITE.legacy ? legacy : <CustomPage slug={slug} />);

const CampusEntry = () => <div className="campus-entry"><Outlet /></div>;

function App() {
  const { isMarketing } = useTenant();

  // Root domain (no college selected): marketing, sign-up and the operator console.
  if (isMarketing) {
    return (
      <Routes>
        <Route element={<CampusEntry />}>
        <Route path="/" element={<Landing />} />
        <Route path="/signup" element={<Signup />} />
        <Route path="/demo" element={<DemoRequest />} />
        <Route path="/try-demo" element={<CampusDemo />} />
        <Route path="/careers/apply/:tenant/:requisitionId" element={<ApplyForCollegeJob />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/platform" element={<PlatformLogin />} />
        </Route>
        <Route path="/platform/dashboard" element={<PlatformDashboard />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    );
  }

  return (
    <Routes>
      {/* Public pages - each is its own route */}
      <Route path="/" element={<Home />} />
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
      <Route path="/faculty/profile" element={<ProtectedRoute roles={["faculty"]}><FacultyProfile /></ProtectedRoute>} />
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
      <Route path="/admin/reports" element={<ProtectedRoute roles={["admin"]}><AdminReports /></ProtectedRoute>} />
      <Route path="/admin/settings" element={<ProtectedRoute roles={["admin"]}><AdminSettings /></ProtectedRoute>} />
      <Route path="/admin/transport" element={<ProtectedRoute roles={["admin"]}><AdminTransport /></ProtectedRoute>} />
      <Route path="/faculty/mid-results" element={<ProtectedRoute roles={["faculty"]}><MidResultsManager /></ProtectedRoute>} />
      <Route path="/hod/mid-results" element={<ProtectedRoute roles={["hod"]}><MidResultsManager /></ProtectedRoute>} />
      <Route path="/admin/mid-results" element={<ProtectedRoute roles={["admin"]}><MidResultsManager /></ProtectedRoute>} />
      <Route path="/parent" element={<ProtectedRoute roles={["parent"]}><ParentPortal /></ProtectedRoute>} />
      <Route path="/student/hall-ticket" element={<ProtectedRoute roles={["student"]}><StudentAcademicDocs /></ProtectedRoute>} />
      <Route path="/admin/hall-tickets" element={<ProtectedRoute roles={["admin"]}><HallTicketsManager /></ProtectedRoute>} />
      <Route path="/hod/hall-tickets" element={<ProtectedRoute roles={["hod"]}><HallTicketsManager /></ProtectedRoute>} />
      <Route path="/admin/online-payments" element={<ProtectedRoute roles={["admin"]}><AdminOnlinePayments /></ProtectedRoute>} />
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
      <Route path="/student/bus" element={<ProtectedRoute roles={["student"]}><StudentBus /></ProtectedRoute>} />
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
      <Route path="/student/hostel" element={<ProtectedRoute roles={["student"]}><StudentHostel /></ProtectedRoute>} />
      <Route path="/student/library" element={<ProtectedRoute roles={["student"]}><StudentLibrary /></ProtectedRoute>} />
      <Route path="/admin/governance" element={<ProtectedRoute roles={["admin"]}><GovernancePage /></ProtectedRoute>} />
      <Route path="/staff/hiring" element={<ProtectedRoute roles={["admin", "staff", "faculty", "hod", "accountant"]}><Hiring /></ProtectedRoute>} />
      <Route path="/staff/onboarding" element={<ProtectedRoute roles={["staff", "faculty", "hod", "accountant"]}><Hiring personal /></ProtectedRoute>} />
      <Route path="/staff/employment-terms" element={<ProtectedRoute roles={["admin", "staff", "faculty", "hod", "accountant"]}><EmploymentTerms /></ProtectedRoute>} />
      <Route path="/staff/my-employment" element={<ProtectedRoute roles={["staff", "faculty", "hod", "accountant"]}><EmploymentTerms personal /></ProtectedRoute>} />
      <Route path="/staff/exit" element={<ProtectedRoute roles={["staff", "faculty", "hod", "accountant"]}><EmploymentExits personal /></ProtectedRoute>} />
      <Route path="/staff/exit-office" element={<ProtectedRoute roles={["admin", "staff", "faculty", "hod", "accountant"]}><EmploymentExits /></ProtectedRoute>} />
      <Route path="/staff/assignments" element={<ProtectedRoute roles={["staff", "faculty", "hod", "accountant"]}><MyLeadershipRecords /></ProtectedRoute>} />
      <Route path="/admin/custom-roles" element={<ProtectedRoute roles={["admin"]}><CollegeRoles /></ProtectedRoute>} />
      <Route path="/admin/staff-access" element={<ProtectedRoute roles={["admin"]}><ManageStaffAccess /></ProtectedRoute>} />
      <Route path="/staff/advanced/:mode" element={<ProtectedRoute roles={["faculty", "hod", "accountant", "staff", "admin"]}><AdvancedCampus /></ProtectedRoute>} />
      <Route path="/student/exam-services" element={<ProtectedRoute roles={["student"]}><AdvancedCampus section="exam-student" /></ProtectedRoute>} />
      <Route path="/student/placement-training" element={<ProtectedRoute roles={["student"]}><AdvancedCampus section="placement-student" /></ProtectedRoute>} />
      <Route path="/staff/attendance" element={<ProtectedRoute roles={["staff"]}><MyStaffAttendance /></ProtectedRoute>} />
      <Route path="/staff/payslips" element={<ProtectedRoute roles={["staff"]}><FacultyPayroll /></ProtectedRoute>} />
      <Route path="/staff/exam-duties" element={<ProtectedRoute roles={["staff", "faculty", "hod"]}><MyExamAssignments /></ProtectedRoute>} />
      <Route path="/student/exam-seats" element={<ProtectedRoute roles={["student"]}><MyExamAssignments /></ProtectedRoute>} />
      <Route path="/staff/notices" element={<ProtectedRoute roles={["staff"]}><StaffNotices /></ProtectedRoute>} />
      <Route path="/staff/requests" element={<ProtectedRoute roles={["faculty", "hod", "accountant", "staff"]}><StaffRequests /></ProtectedRoute>} />
      <Route path="/student/requests" element={<ProtectedRoute roles={["student"]}><StaffRequests /></ProtectedRoute>} />
      <Route path="/student/placements" element={<ProtectedRoute roles={["student"]}><StudentPlacement /></ProtectedRoute>} />
      <Route path="/staff" element={<ProtectedRoute roles={["faculty", "hod", "accountant", "staff"]}><MyWorkspaces /></ProtectedRoute>} />
      {staffWorkspacePaths.map(({ path, workspace }) => (
        <Route key={workspace} path={`/staff/${path}`} element={
          <ProtectedRoute roles={["faculty", "hod", "accountant", "staff"]}><StaffWorkspace workspace={workspace} /></ProtectedRoute>
        } />
      ))}
      <Route path="/staff/payroll-filings" element={<ProtectedRoute roles={["admin", "staff", "faculty", "hod", "accountant"]}><PayrollFilings /></ProtectedRoute>} />
      <Route path="/admin/payroll" element={<ProtectedRoute roles={["admin"]}><FacultyPayroll admin /></ProtectedRoute>} />
      <Route path="/faculty/payslips" element={<ProtectedRoute roles={["faculty"]}><FacultyPayroll /></ProtectedRoute>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default App;
