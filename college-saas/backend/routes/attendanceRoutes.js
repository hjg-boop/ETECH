const express = require("express");
const router = express.Router();

const teaching = require('../controllers/postgres/teachingController');
const { getCurrentClass, getRoster, getAttendanceSession, markAttendance, getStudentAttendance, getDepartmentOverview } = teaching;
const { authorize } = require("../middleware/authMiddleware");
const { protectPostgres } = require("../middleware/postgresAuthMiddleware");
const guard = protectPostgres;

router.use(guard);
router.get("/current-class", authorize("faculty"), getCurrentClass);
router.get("/roster", authorize("faculty"), getRoster);
router.get("/session", authorize("faculty"), getAttendanceSession);
router.put("/update", authorize("faculty"), markAttendance);
router.post("/mark", authorize("faculty"), markAttendance);
router.get("/department-overview", authorize("admin", "hod"), getDepartmentOverview);
router.get("/reports/shortage.csv", authorize("admin", "hod"), teaching.exportAttendanceShortage);
router.get("/student/:studentId", authorize("admin", "hod", "faculty"), getStudentAttendance);
router.get("/mine", authorize("student"), getStudentAttendance);

module.exports = router;
