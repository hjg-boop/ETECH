const express = require("express");
const router = express.Router();

const teaching = require('../controllers/postgres/teachingController');
const { getExams, getMyExams, createExam, updateExam, deleteExam } = teaching;
const { authorize } = require("../middleware/authMiddleware");
const { protectPostgres } = require("../middleware/postgresAuthMiddleware");
const { staffAccess } = require("../middleware/staffAccess");
const manage = staffAccess("examination_cell");
const { getBranches, getSubjects } = require("../controllers/postgres/academicController");
const examAccess = (...roles) => (req, res, next) => req.examinationCell
  ? next() : authorize(...roles)(req, res, next);

router.use(protectPostgres);
router.use((req, res, next) => {
  if (req.baseUrl !== "/api/exam-cell-exams") return next();
  if (req.impersonatedBy) return res.status(403).json({ success: false, message: "Examination Cell is unavailable in support mode" });
  req.examinationCell = true;
  return manage(req, res, next);
});
const delegatedOptions = (req, res, next) => req.examinationCell
  ? next() : res.status(404).json({ success: false, message: "Route not found" });
router.get("/branches", delegatedOptions, getBranches);
router.get("/subjects", delegatedOptions, getSubjects);
router.get("/mine", authorize("student"), getMyExams);
router.get("/", examAccess("admin", "hod", "faculty"), getExams);
router.post("/", examAccess("admin", "hod"), createExam);
router.put("/:id", examAccess("admin", "hod"), updateExam);
router.delete("/:id", examAccess("admin", "hod"), deleteExam);

module.exports = router;
