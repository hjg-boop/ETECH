export const SIDEBAR_LINKS = {
  staff: [
    { to: "/staff", label: "Dashboard", end: true },
    { to: "/staff/profile", label: "My Profile" },
    { to: "/staff/requests", label: "My Requests" },
    { to: "/approvals", label: "Approval Center" },
    { to: "/staff/advanced/shift-staff", label: "My Shifts" },
  ],
  admin: [
    { to: "/admin", label: "Dashboard", end: true },
    { to: "/admin/onboarding", label: "College Setup Wizard", group: "College settings" },
    { to: "/admin/erp-import", label: "ERP Data Migration", group: "College settings" },
    { to: "/admin/students", label: "Students", group: "Students & studies" },
    { to: "/admin/student-promotion", label: "Promote Students", group: "Students & studies" },
    { to: "/admin/departments", label: "Departments & Branches", group: "Students & studies" },
    { to: "/admin/years-semesters", label: "Years & Semesters", group: "Students & studies" },
    { to: "/admin/sections", label: "Sections", group: "Students & studies" },
    { to: "/admin/subjects", label: "Subjects", group: "Students & studies" },
    { to: "/admin/attendance-import", label: "Import past attendance", group: "Students & studies" },
    { to: "/admin/teaching-records", label: "Teaching Records", group: "Students & studies" },
    { to: "/admin/academic-duties", label: "Mentors and Lab Duties", group: "Students & studies" },
    { to: "/admin/academic-management", label: "Academic Management", group: "Students & studies" },
    { to: "/admin/timetable", label: "Timetable", group: "Students & studies" },
    { to: "/admin/exams", label: "Exams", group: "Students & studies" },
    { to: "/admin/results", label: "Results", group: "Students & studies" },
    { to: "/admin/mid-results", label: "Mid Results", group: "Students & studies" },
    { to: "/admin/hall-tickets", label: "Hall Tickets", group: "Students & studies" },
    { to: "/admin/certificates", label: "Certificates", group: "Students & studies" },
    { to: "/admin/parents", label: "Parent Accounts", group: "Students & studies" },
    { to: "/admin/hostel", label: "Hostel", group: "Campus services" },
    { to: "/admin/library", label: "Library", group: "Campus services" },
    { to: "/admin/transport", label: "Transport", group: "Campus services" },
    { to: "/admin/canteen", label: "Canteen", group: "Campus services" },
    { to: "/admin/campus-tools", label: "Budget, Canteen & Devices", group: "Campus services" },
    { to: "/admin/campus-operations-plus", label: "Inventory, Cashbook & Events", group: "Campus services" },
    { to: "/admin/notices", label: "Notices", group: "Campus services" },
    { to: "/admin/enquiries", label: "Admission Enquiries", group: "Campus services" },
    { to: "/admin/messaging", label: "Alerts & Messaging", group: "Campus services" },
    { to: "/admin/faculty", label: "Faculty", group: "People & staff" },
    { to: "/admin/hod-management", label: "HOD Management", group: "People & staff" },
    { to: "/admin/staff-access", label: "Staff Access", group: "People & staff" },
    { to: "/admin/custom-roles", label: "Custom Roles", group: "People & staff" },
    { to: "/staff/hiring", label: "Recruitment", group: "People & staff" },
    { to: "/staff/employment-terms", label: "Probation and Contracts", group: "People & staff" },
    { to: "/admin/staff-profiles", label: "Staff Profile Approvals", group: "People & staff" },
    { to: "/admin/payroll", label: "Employee Payroll", group: "People & staff" },
    { to: "/admin/fees", label: "Fee Records", group: "Fees & reports" },
    { to: "/admin/fee-concessions", label: "Fee Concession Approvals", group: "Fees & reports" },
    { to: "/admin/student-leaves", label: "Student Leave Review", group: "Students & studies" },
    { to: "/admin/collect-fees", label: "Collect Fees", group: "Fees & reports" },
    { to: "/admin/online-payments", label: "Online Payments", group: "Fees & reports" },
    { to: "/admin/reports", label: "Reports", group: "Fees & reports" },
    { to: "/admin/insights", label: "Insights", group: "Fees & reports" },
    { to: "/admin/student-success", label: "Student Success Radar", group: "Fees & reports" },
    { to: "/admin/data-health", label: "Data Health Center", group: "Fees & reports" },
    { to: "/admin/billing", label: "Billing & Plan", group: "Fees & reports" },
    { to: "/admin/platform-support", label: "Campus Cloud Support", group: "College settings" },
    { to: "/admin/website", label: "Website & Branding", group: "College settings" },
    { to: "/admin/governance", label: "College Governance", group: "College settings" },
    { to: "/admin/approval-workflows", label: "Approval Workflows", group: "College settings" },
    { to: "/approvals", label: "Approval Center", group: "College settings" },
    { to: "/admin/settings", label: "Settings", group: "College settings" },
  ],
  hod: [
    { to: "/staff/canteen-purchases", label: "Canteen purchases" },
    { to: "/hod", label: "Dashboard", end: true },
    { to: "/staff/profile", label: "My Profile" },
    { to: "/staff", label: "My Workspaces", end: true },
    { to: "/approvals", label: "Approval Center" },
    { to: "/hod/leave-review", label: "Leave Review" },
    { to: "/hod/student-leaves", label: "Student Leave Review" },
    { to: "/hod/students", label: "Students" },
    { to: "/hod/faculty", label: "Faculty" },
    { to: "/hod/subjects", label: "Subjects" },
    { to: "/hod/sections", label: "Sections" },
    { to: "/hod/attendance", label: "Attendance" },
    { to: "/hod/timetable", label: "Timetable" },
    { to: "/hod/exams", label: "Exams" },
    { to: "/hod/results", label: "Results" },
    { to: "/hod/mid-results", label: "Mid Results" },
    { to: "/hod/hall-tickets", label: "Hall Tickets" },
    { to: "/hod/reports", label: "Reports" },
    { to: "/hod/student-success", label: "Student Success Radar" },
    { to: "/hod/teaching-records", label: "Teaching Records" },
    { to: "/hod/academic-duties", label: "Mentors and Lab Duties" },
  ],
  faculty: [
    { to: "/staff/canteen-purchases", label: "Canteen purchases" },
    { to: "/faculty", label: "Dashboard", end: true },
    { to: "/staff/profile", label: "My Profile" },
    { to: "/staff", label: "My Workspaces", end: true },
    { to: "/approvals", label: "Approval Center" },
    { to: "/faculty/classes", label: "My Classes" },
    { to: "/faculty/teaching-records", label: "Teaching Records" },
    { to: "/faculty/academic-duties", label: "Mentors and Lab Duties" },
    { to: "/faculty/student-leaves", label: "Student Leave Review" },
    { to: "/faculty/subjects", label: "My Subjects" },
    { to: "/faculty/timetable", label: "Timetable" },
    { to: "/faculty/attendance", label: "Attendance" },
    { to: "/faculty/materials", label: "Materials" },
    { to: "/faculty/assignments", label: "Assignments" },
    { to: "/faculty/online-exams", label: "Online Exams" },
    { to: "/faculty/marks", label: "Marks" },
    { to: "/faculty/mid-results", label: "Mid Results" },
    { to: "/faculty/notices", label: "Notices" },
    { to: "/faculty/students", label: "Students" },
  ],
  accountant: [
    { to: "/accountant", label: "Dashboard", end: true },
    { to: "/staff/profile", label: "My Profile" },
    { to: "/staff", label: "My Workspaces", end: true },
    { to: "/approvals", label: "Approval Center" },
    { to: "/accountant/students", label: "Student Fee Records" },
    { to: "/accountant/fee-structure", label: "Fee Structure" },
    { to: "/accountant/collect-fees", label: "Collect Fees" },
    { to: "/accountant/payment-history", label: "Payment History" },
    { to: "/accountant/canteen", label: "Canteen reports" },
    { to: "/staff/canteen-purchases", label: "Canteen purchases" },
    { to: "/accountant/receipts", label: "Receipts" },
  ],
  parent: [
    { to: "/parent", label: "My Children", end: true },
    { to: "/parent/canteen", label: "Canteen" },
  ],
  student: [
    { to: "/student", label: "Dashboard", end: true },
    { to: "/student/canteen", label: "Canteen wallet" },
    { to: "/student/campus", label: "Canteen, Events & Feedback" },
    { to: "/student/exam-services", label: "Exam Services" },
    { to: "/student/exam-seats", label: "My Exam Seats" },
    { to: "/student/placements", label: "Placements and Internships" },
    { to: "/student/requests", label: "My Requests" },
    { to: "/approvals", label: "My Requests" },
    { to: "/student/hostel", label: "Hostel" },
    { to: "/student/library", label: "Library" },
    { to: "/student/profile", label: "Profile" },
    { to: "/student/mentor", label: "My Mentor" },
    { to: "/student/promotion-history", label: "Promotion History" },
    { to: "/student/notices", label: "Notices" },
    { to: "/student/subjects", label: "Subjects" },
    { to: "/student/timetable", label: "Timetable" },
    { to: "/student/attendance", label: "Attendance" },
    { to: "/student/materials", label: "Materials" },
    { to: "/student/assignments", label: "Assignments" },
    { to: "/student/exams", label: "Exams" },
    { to: "/student/results", label: "Results" },
    { to: "/student/fees", label: "Fees" },
    { to: "/student/life", label: "Leave & Out-pass" },
    { to: "/student/receipts", label: "Receipts" },
    { to: "/student/id-card", label: "ID Card" },
    { to: "/student/mid-results", label: "Mid Results" },
    { to: "/student/hall-ticket", label: "Hall Ticket & Report" },
    { to: "/student/bus", label: "My Bus" },
    { to: "/student/certificates", label: "Certificates" },
  ],
};

// Usage priorities are based on the daily workflow of each role, not tracking user activity.
for (const role of ["admin","hod","faculty","student","parent"]) SIDEBAR_LINKS[role].push({to:"/academic-progress",label:"Academic progress"});
SIDEBAR_LINKS.admin.push({to:"/account/profile",label:"My Profile"});
SIDEBAR_LINKS.parent.push({to:"/account/profile",label:"My Profile"});

SIDEBAR_LINKS.admin.push({to:"/admin/growth",label:"College Command Centre",group:"Fees & reports"});
SIDEBAR_LINKS.student.push({to:"/student/development",label:"My portfolio & requests"});
SIDEBAR_LINKS.faculty.push({to:"/faculty/substitutions",label:"Substitute timetable"});
SIDEBAR_LINKS.hod.push({to:"/faculty/substitutions",label:"Substitute timetable"});
SIDEBAR_LINKS.accountant.push({to:"/accountant/campus-charges",label:"Campus charges"});
const priority = {
  admin: ["/admin","/admin/students","/admin/faculty","/admin/collect-fees","/admin/fees","/admin/timetable","/approvals","/admin/student-leaves","/admin/notices","/admin/reports","/admin/academic-management","/academic-progress","/admin/teaching-records","/admin/exams","/admin/mid-results","/admin/results","/admin/hall-tickets","/admin/certificates","/admin/academic-duties","/admin/parents","/admin/departments","/admin/years-semesters","/admin/sections","/admin/subjects","/admin/student-promotion","/admin/attendance-import"],
  faculty: ["/faculty","/faculty/timetable","/faculty/attendance","/faculty/classes","/faculty/students","/faculty/subjects","/faculty/teaching-records","/faculty/materials","/faculty/assignments","/faculty/marks","/faculty/mid-results","/faculty/online-exams","/faculty/notices","/faculty/student-leaves","/faculty/academic-duties","/academic-progress","/approvals","/staff","/staff/canteen-purchases"],
  hod: ["/hod","/hod/attendance","/hod/timetable","/hod/students","/hod/faculty","/hod/leave-review","/hod/student-leaves","/approvals","/hod/teaching-records","/hod/mid-results","/hod/results","/hod/exams","/hod/subjects","/hod/sections","/hod/reports","/hod/academic-duties","/academic-progress","/hod/student-success","/hod/hall-tickets","/staff","/staff/canteen-purchases"],
  student: ["/student","/student/timetable","/student/attendance","/student/subjects","/student/materials","/student/assignments","/student/notices","/student/exams","/student/mid-results","/student/results","/academic-progress","/student/fees","/student/receipts","/student/life","/student/requests","/approvals","/student/canteen","/student/id-card","/student/library","/student/hostel","/student/bus","/student/exam-services","/student/exam-seats","/student/hall-ticket","/student/mentor","/student/certificates","/student/placements","/student/campus","/student/promotion-history"],
  accountant: ["/accountant","/accountant/collect-fees","/accountant/students","/accountant/payment-history","/accountant/receipts","/accountant/fee-structure","/accountant/canteen","/approvals","/staff","/staff/canteen-purchases"],
  parent: ["/parent","/academic-progress","/parent/canteen"],
  staff: ["/staff","/staff/requests","/staff/advanced/shift-staff","/approvals"],
};
const adminDaily = new Set(priority.admin.slice(0,10));
const adminGroups = ["","Students & studies","Fees & reports","People & staff","Campus services","College settings"];
export const isProfileLink = ({to}) => ["/staff/profile","/student/profile","/account/profile"].includes(to);
for (const [role, links] of Object.entries(SIDEBAR_LINKS)) {
  const profile = links.find(isProfileLink);
  const rank = to => { const i = priority[role].indexOf(to); return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
  const ordered = links.filter(link => !isProfileLink(link)).map(link =>
    role === "admin" && adminDaily.has(link.to) ? {...link,group:undefined} :
    role === "admin" && link.to === "/academic-progress" ? {...link,group:"Students & studies"} : link
  );
  ordered.sort((a,b) => (role === "admin" ? adminGroups.indexOf(a.group || "") - adminGroups.indexOf(b.group || "") : 0) || rank(a.to)-rank(b.to));
  SIDEBAR_LINKS[role] = [...ordered,profile];
}

// Workspace grants are provided by the authenticated, tenant-scoped staff-access API.
// Do not infer permission from the current URL or the user's job title.
export const STAFF_WORKSPACE_LINKS = [
  ["principal","principal","Principal"],["vice_principal","vice-principal","Vice Principal"],
  ["examination_cell","examination","Examination Cell"],["admission_officer","admissions","Admission Officer"],
  ["placement_officer","placement","Placement Officer"],["hr_manager","hr","HR Manager"],
  ["librarian","library","Librarian","library"],["hostel_warden","hostel","Hostel Warden","hostel"],
  ["transport_manager","transport","Transport Manager","transport"],["canteen_staff","canteen","Canteen Staff","campusTools"],
  ["receptionist","reception","Receptionist"],["maintenance_support","maintenance","IT and Maintenance Support"],
  ["website_manager","website","College Website Manager"],
].map(([grant,path,label,feature])=>({grant,to:"/staff/"+path,label,feature,end:true}));

export function workspaceLinks(grants, hasFeature) {
  return STAFF_WORKSPACE_LINKS.filter(link=>grants.includes(link.grant)&&(!link.feature||hasFeature(link.feature)));
}

export const CANTEEN_LINKS = [
  ["Staff board","board"],["Counter sale","counter"],["Menu","menu"],["Reports","reports"],["Settlement","settlement"],
].map(([label,tab])=>({label,to:"/staff/canteen?tab="+tab}));
