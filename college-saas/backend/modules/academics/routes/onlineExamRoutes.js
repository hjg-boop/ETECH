const express = require("express");
const router = express.Router();

const { getExams, getAvailableExams, createExam, deleteExam, submitExam, recordIntegrityEvent, getExamAnalytics } = require("../controllers/onlineExamController");
const { authorize } = require("../../../middleware/authMiddleware");
const { requireFeature } = require("../../../middleware/tenantMiddleware");

router.use(require("../../../middleware/postgresAuthMiddleware").protectPostgres);
router.use(requireFeature("onlineExams"));
router.get("/available", authorize("student"), getAvailableExams);
router.post("/:id/session-event", authorize("student"), recordIntegrityEvent);
router.post("/:id/submit", authorize("student"), submitExam);
router.get("/:id/analytics", authorize("faculty"), getExamAnalytics);
router.get("/", authorize("faculty"), getExams);
router.post("/", authorize("faculty"), createExam);
router.delete("/:id", authorize("faculty"), deleteExam);

module.exports = router;
