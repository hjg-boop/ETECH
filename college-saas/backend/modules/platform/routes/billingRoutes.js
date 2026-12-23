const express = require("express");
const router = express.Router();
const { checkout, cancel, sync, webhook } = require("../controllers/billingController");
const { authorize } = require("../../../middleware/authMiddleware");

const protect = require("../../../middleware/postgresAuthMiddleware").protectPostgres;
const { requireVerifiedEmail } = require("../../../utils/emailVerification");

router.post("/webhook", webhook); // no tenant context, signature-verified (see EXEMPT)
router.post("/checkout", protect, authorize("admin"), requireVerifiedEmail, checkout);
router.post("/sync", protect, authorize("admin"), sync);
router.post("/cancel", protect, authorize("admin"), cancel);

module.exports = router;
