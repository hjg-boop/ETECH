const express = require("express");
const router = express.Router();
const { authorize } = require("../middleware/authMiddleware");
const { protectPostgres } = require("../middleware/postgresAuthMiddleware");
const { readiness } = require("../controllers/postgres/setupReadinessController");
router.use(protectPostgres, authorize("admin"));
router.get("/readiness", readiness);
module.exports = router;
