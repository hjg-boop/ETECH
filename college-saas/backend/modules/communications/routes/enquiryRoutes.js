const express = require("express");
const router = express.Router();
const { createEnquiry, createApplication, applicationPaymentStatus, createApplicationPaymentOrder, verifyApplicationPayment, listEnquiries, listMerit, updateEnquiry, deleteEnquiry, exportEnquiries } = require("../controllers/enquiryController");
const { staffAccess } = require("../../../middleware/staffAccess");
const manage = staffAccess("admission_officer");
const { createLimiter } = require("../../../middleware/rateLimit");

// Per college + per IP, so one noisy network can't flood a college's inbox.
const submitLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 1000 : 8,
  keyFn: (req) => `${req.tenant?._id}:${req.ip}`,
  message: "Too many submissions from this network. Please try again later."
});

router.post("/", submitLimiter, createEnquiry); // public
router.post("/apply", submitLimiter, require("../../../middleware/uploadMiddleware").singleFileUpload("document"), createApplication);
const applicationPaymentLimiter = createLimiter({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 10, keyFn: (req) => `${req.tenant?._id}:${req.ip}`, message: "Too many application payment attempts. Try again later." });
router.post("/application/status", applicationPaymentLimiter, applicationPaymentStatus);
router.post("/application/payment/order", applicationPaymentLimiter, createApplicationPaymentOrder);
router.post("/application/payment/verify", applicationPaymentLimiter, verifyApplicationPayment);

router.use(require("../../../middleware/postgresAuthMiddleware").protectPostgres, manage);
router.get("/", listEnquiries);
router.get("/export", exportEnquiries);
router.get("/merit-list", listMerit);
router.post("/:id/enroll", require("../../../middleware/authMiddleware").authorize("admin"), require("../controllers/enquiryController").enrollApplication);
router.patch("/:id", updateEnquiry);
router.delete("/:id", deleteEnquiry);

module.exports = router;
