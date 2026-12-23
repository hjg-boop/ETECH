const express = require("express");
const router = express.Router();

const teaching = require('../../academics/controllers/teachingController');
const { getCurrentClass, getRoster, getAttendanceSession, markAttendance, getStudentAttendance, getDepartmentOverview } = teaching;
const { authorize } = require("../../../middleware/authMiddleware");
const { protectPostgres } = require("../../../middleware/postgresAuthMiddleware");
const guard = protectPostgres;

router.use(guard);
const imports=require('../controllers/attendanceImportController');
const {singleSpreadsheetUpload}=require('../../../middleware/uploadMiddleware');
router.get('/imports/template',authorize('admin'),imports.template);
router.get('/imports',authorize('admin'),imports.list);
router.post('/imports/preview',authorize('admin'),singleSpreadsheetUpload('file'),imports.preview);
router.post('/imports/:id/commit',authorize('admin'),imports.commit);
router.post('/imports/:id/undo',authorize('admin'),imports.undo);
router.get("/current-class", authorize("faculty"), getCurrentClass);
router.get("/roster", authorize("faculty"), getRoster);
router.get("/session", authorize("faculty"), getAttendanceSession);
router.post("/identify-card", authorize("faculty"), teaching.identifyAttendanceCard);
router.post("/late-arrivals/:id/decision", authorize("faculty"), teaching.reviewLateArrival);
router.put("/update", authorize("faculty"), markAttendance);
router.post("/mark", authorize("faculty"), markAttendance);
router.get("/department-overview", authorize("admin", "hod"), getDepartmentOverview);
router.get("/reports/shortage.csv", authorize("admin", "hod"), teaching.exportAttendanceShortage);
router.get("/student/:studentId", authorize("admin", "hod", "faculty"), getStudentAttendance);
router.get("/mine", authorize("student"), getStudentAttendance);

module.exports = router;
