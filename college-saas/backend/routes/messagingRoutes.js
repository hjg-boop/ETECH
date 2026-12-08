const express = require("express");
const router = express.Router();
const c = require("../controllers/messagingController");
const { protect, authorize } = require("../middleware/authMiddleware");
const { requireVerifiedEmail } = require("../utils/emailVerification");
const { createLimiter } = require("../middleware/rateLimit");

router.use(protect);
router.use((req, res, next) => req.method === "GET" ? next() : requireVerifiedEmail(req, res, next));
router.post("/fee-reminders", authorize("admin", "accountant"), createLimiter({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 6, keyFn: (r) => String(r.tenant?._id), message: "Too many reminder runs. Try again later." }), c.feeReminders);
router.use(authorize("admin"));
router.get("/", c.getMessaging);
router.put("/alerts", c.updateAlerts);
router.post("/test", createLimiter({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 10, keyFn: (r) => String(r.tenant?._id) }), c.sendTest);

module.exports = router;
