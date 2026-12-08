const express = require("express");
const router = express.Router();

const teaching = require('../controllers/postgres/teachingController');
const { getMarksSheet, upsertMarks, getStudentResult, getDepartmentResults } = teaching;
const { authorize } = require("../middleware/authMiddleware");
const { protectPostgres } = require("../middleware/postgresAuthMiddleware");
const guard = protectPostgres;

router.use(guard);
router.get("/sheet", authorize("faculty"), getMarksSheet);
router.post("/", authorize("faculty"), upsertMarks);
router.get("/result/mine", authorize("student"), getStudentResult);
router.get("/result/:studentId", authorize("admin", "hod", "faculty"), getStudentResult);
router.get("/department-summary", authorize("admin", "hod"), getDepartmentResults);

module.exports = router;
