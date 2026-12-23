const express = require("express");
const router = express.Router();
const { getPlans, slugAvailable, signup, getCurrent, getUsage } = require("../controllers/tenantController");
const { exportData } = require("../../data/controllers/exportController");
const { authorize } = require("../../../middleware/authMiddleware");

const protect = require("../../../middleware/postgresAuthMiddleware").protectPostgres;
const { createLimiter } = require("../../../middleware/rateLimit");

const signupLimiter = createLimiter({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 5, message: "Too many sign-ups from this network. Please try again later." });
const slugLimiter = createLimiter({ windowMs: 60 * 1000, max: 60 });

// no tenant context (see EXEMPT in tenantMiddleware)
router.get("/plans", getPlans);
router.get("/slug-available/:slug", slugLimiter, slugAvailable);
router.post("/signup", signupLimiter, signup);

// tenant context
router.get("/current", getCurrent);
router.get("/usage", protect, authorize("admin"), getUsage);
router.get("/export", require("../../../middleware/postgresAuthMiddleware").protectPostgres, authorize("admin"), createLimiter({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 3, keyFn: (r) => String(r.tenant?._id), message: "You can export your data 3 times per hour." }), exportData);

module.exports = router;
