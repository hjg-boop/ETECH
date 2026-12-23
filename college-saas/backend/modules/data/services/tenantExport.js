const prisma = require("../../../services/db/prisma");

const omitUser = { password: true, verifyTokenHash: true, verifyTokenExpires: true, resetTokenHash: true, resetTokenExpires: true };
const tables = [
  ["CampusDevelopment","campusDevelopment"], ["CampusEvidence","campusEvidence"],
  ["CampusClub","campusClub"],["CampusClubMember","campusClubMember"],
  ["CampusVendor","campusVendor"],["CampusSubstitution","campusSubstitution"],
  ["CampusServiceCharge","campusServiceCharge"],["CampusClinicVisit","campusClinicVisit"],
  ["CampusReportSchedule","campusReportSchedule"],["CampusEvent","campusEvent"],
  ["CampusEventRegistration","campusEventRegistration",{checkInHash:true}],

  ["ErpImportBatch","erpImportBatch"], ["AcademicYear", "academicYear"], ["AdmissionEnquiry", "admissionEnquiry"],
  ["Assignment", "assignment"],
  ["AssignmentSubmission", "assignmentSubmission"],
  ["Attendance", "attendanceSession"], ["AttendanceOpeningBalance","attendanceOpeningBalance"], ["AttendanceImportBatch","attendanceImportBatch"], ["AttendanceLateEvent","attendanceLateEvent"], ["AttendanceDayNotice","attendanceDayNotice"], ["Branch", "branch"],
  ["Bus", "bus", { trackKeyHash: true }],
  ["BillingEvent", "billingEvent", null, ["eventId"]],
  ["HiringCandidate", "hiringCandidate"],
  ["EmploymentExit", "employmentExit"],
  ["StaffPersonalProfile","staffPersonalProfile",{bankAccountEnc:true,identityNumberEnc:true},["userId"]], ["StaffProfileChange","staffProfileChange",{requestedEnc:true}],
  ["EmploymentAction", "employmentAction"],
  ["PayrollFiling", "payrollFiling"],
  ["LeavePolicy", "leavePolicy"], ["PayrollOvertime", "payrollOvertime"],
  ["MeetingAttendee", "meetingAttendee", null, ["meetingId", "userId"]],
  ["GovernanceRecord", "governanceRecord"], ["AcademicDuty", "academicDuty"],
  ["CollegeRole", "collegeRole"], ["CollegeRoleMember", "collegeRoleMember", null, ["roleId", "userId"]],
  ["ExamRegistration", "examRegistration"], ["ExamRevaluation", "examRevaluation"],
  ["PlacementTraining", "placementTraining"], ["PlacementTrainingEnrollment", "placementTrainingEnrollment"],
  ["PreventiveMaintenance", "preventiveMaintenance"], ["StaffShift", "staffShift"], ["StaffSalaryStructure", "staffSalaryStructure"],
  ["ExamSeat", "examSeat"], ["ExamInvigilator", "examInvigilator"], ["StaffAttendance", "staffAttendance"],
  ["CampusAsset", "campusAsset"], ["AssetEvent", "assetEvent"],
  ["CampusCase", "campusCase"], ["CampusVisit", "campusVisit"],
  ["PlacementCompany", "placementCompany"], ["PlacementDrive", "placementDrive"], ["PlacementApplication", "placementApplication"],
  ["ResultReview", "resultReview"],
  ["Certificate", "certificate"],
  ["CollegeSettings", "collegeSettings", null, ["tenantId"]],
  ["Department", "department"], ["Document", "document"], ["Exam", "exam"],
  ["Faculty", "faculty"], ["FacultyAssignment", "facultyAssignment"],
  ["FacultyPayslip", "facultyPayslip"],
  ["FeeHead", "feeHead"], ["FeeAccountHead", "feeAccountHead"],
  ["Hostel", "hostel"], ["HostelRoom", "hostelRoom"], ["HostelComplaint", "hostelComplaint"],
  ["HostelOccupancy", "hostelOccupancy", null, ["roomId", "studentId"]],
  ["LibraryBook", "libraryBook"], ["LibraryIssue", "libraryIssue"], ["LibraryCopy", "libraryCopy"], ["LibraryReservation", "libraryReservation"],
  ["Marks", "mark"], ["MessageLog", "messageDelivery"], ["MidResult", "midResult"],
  ["OnlineExam", "onlineExam"],
  ["OnlineExamSubmission", "onlineExamSubmission"],
  ["Notice", "notice"], ["Notification", "notification"], ["OnlineOrder", "onlineOrder", {gatewayFingerprint:true}],
  ["ParentChild", "parentChild", null, ["parentId", "studentId"]],
  ["Payment", "payment"],
  ["PaymentGateway", "paymentGateway", { keySecretEnc: true, webhookSecretEnc: true }],
  ["StaffWorkspaceGrant", "staffWorkspaceGrant", null, ["userId", "workspace"]],
  ["Section", "section"], ["Student", "student"], ["StudentPromotion", "studentPromotion"], ["StudentFeeAccount", "studentFeeAccount"],
  ["Subject", "subject"], ["TimetableSlot", "timetableSlot"], ["TimetableDraft", "timetableDraft"], ["TimetablePublication", "timetablePublication"], ["TransportAllocation", "transportAllocation"],
  ["User", "user", omitUser], ["ActivityLog", "auditLog"],
];

async function* rowsFor(tenantId, delegate, omit, keys) {
  let last;
  while (true) {
    const where = { tenantId };
    if (last) where.OR = keys.map((key, index) => ({
      ...Object.fromEntries(keys.slice(0, index).map((before) => [before, last[before]])), [key]: { gt: last[key] },
    }));
    const rows = await prisma[delegate].findMany({
      where, ...(omit ? { omit } : {}), orderBy: keys.map((key) => ({ [key]: "asc" })), take: 500,
    });
    yield* rows;
    if (rows.length < 500) return;
    last = rows.at(-1);
  }
}

function postgresSources(tenantId) {
  return new Map(tables.map(([name, table, omit, keys = ["id"]]) => [
    name, { rows: () => rowsFor(tenantId, table, omit, keys) },
  ]));
}

module.exports = { postgresSources };
