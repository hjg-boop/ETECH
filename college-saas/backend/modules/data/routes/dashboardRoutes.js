const express = require("express");
const router = express.Router();

const { getAdminStats, getHodStats, getAccountantStats } = require("../controllers/dashboardController");
const { authorize } = require("../../../middleware/authMiddleware");
const protect = require("../../../middleware/postgresAuthMiddleware").protectPostgres;

router.get("/admin-stats", protect, authorize("admin"), getAdminStats);
router.get("/hod-stats", protect, authorize("hod"), getHodStats);
router.get("/accountant-stats", protect, authorize("accountant"), getAccountantStats);

module.exports = router;
