const express = require("express");
const router = express.Router();

const { getInsights, getStudentSuccessRadar, getDataHealth } = require("../controllers/dashboardController");
const { authorize } = require("../../../middleware/authMiddleware");
const protect = require("../../../middleware/postgresAuthMiddleware").protectPostgres;

router.get("/", protect, authorize("admin"), getInsights);
router.get("/student-success", protect, authorize("admin", "hod"), getStudentSuccessRadar);
router.get("/data-health", protect, authorize("admin"), getDataHealth);

module.exports = router;
