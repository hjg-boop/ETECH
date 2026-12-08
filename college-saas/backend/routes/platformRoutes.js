const express = require("express");
const router = express.Router();

const { login, stats, listTenants, updateTenant, deleteTenant, recordPayment, impersonate, listAudit } = require("../controllers/postgres/platformController");
const { protectPlatform } = require("../middleware/platformAuth");
const { createLimiter } = require("../middleware/rateLimit");

router.post("/login", createLimiter({ windowMs: 15 * 60 * 1000, max: 10, countFailuresOnly: true, message: "Too many failed attempts." }), login);
router.use(protectPlatform);
router.get("/stats", stats);
router.get("/tenants", listTenants);
router.patch("/tenants/:id", updateTenant);
router.post("/tenants/:id/payments", recordPayment);
router.post("/tenants/:id/impersonate", impersonate);
router.delete("/tenants/:id", deleteTenant);
router.get("/audit", listAudit);

module.exports = router;
