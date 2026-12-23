const express = require("express");
const router = express.Router();

const c = require("../controllers/onlineFeeController");
const { authorize } = require("../../../middleware/authMiddleware");
const { protectPostgres } = require("../../../middleware/postgresAuthMiddleware");
const { createLimiter } = require("../../../middleware/rateLimit");

router.post("/webhook/:tenantId", c.webhook); // public + signature-verified; no tenant header (see EXEMPT)

router.use(protectPostgres);
const payLimiter = createLimiter({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 30, keyFn: (r) => String(r.user?._id || r.user?.id), message: "Too many payment attempts. Please try again later." });
router.get("/options", authorize("student", "parent"), c.getOptions);
router.post("/order", authorize("student", "parent"), payLimiter, c.createOrder);
router.post("/verify", authorize("student", "parent"), payLimiter, c.verifyPayment);

router.get("/reconciliation", authorize("admin","accountant"), c.reconciliation);
router.get("/orders", authorize("admin", "accountant"), c.listOrders);
router.get("/config", authorize("admin"), c.getConfig);
router.put("/config", authorize("admin"), c.saveConfig);
router.post("/orders/:id/retry", authorize("admin"), c.retryOrder);

module.exports = router;
