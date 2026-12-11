const express = require("express");
const router = express.Router();

const { login, stats, listTenants, updateTenant, deleteTenant, recordPayment, impersonate, listAudit } = require("../controllers/postgres/platformController");
const { protectPlatform } = require("../middleware/platformAuth");
const { createLimiter } = require("../middleware/rateLimit");
const support = require("../controllers/postgres/platformSupportController");
const leads = require("../controllers/postgres/platformLeadsController");

router.post("/login", createLimiter({ windowMs: 15 * 60 * 1000, max: 10, countFailuresOnly: true, message: "Too many failed attempts." }), login);
router.use(protectPlatform);
router.get("/stats", stats);
router.get("/tenants", listTenants);
router.patch("/tenants/:id", updateTenant);
router.post("/tenants/:id/payments", recordPayment);
router.post("/tenants/:id/impersonate", impersonate);
router.delete("/tenants/:id", deleteTenant);
router.get("/audit", listAudit);
router.get("/support", support.list);
router.get("/support/:id", support.detail);
router.post("/support/:id/messages", support.message);
router.patch("/support/:id", support.update);
router.get("/leads", leads.listLeads);
router.patch("/leads/:id", leads.updateLead);

module.exports = router;
