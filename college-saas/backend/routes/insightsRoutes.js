const express = require("express");
const router = express.Router();

const { getInsights } = require("../controllers/postgres/dashboardController");
const { authorize } = require("../middleware/authMiddleware");
const protect = require("../middleware/postgresAuthMiddleware").protectPostgres;

router.get("/", protect, authorize("admin"), getInsights);

module.exports = router;
