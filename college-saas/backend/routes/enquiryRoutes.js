const express = require("express");
const router = express.Router();
const { createEnquiry, listEnquiries, updateEnquiry, deleteEnquiry, exportEnquiries } = require("../controllers/enquiryController");
const { staffAccess } = require("../middleware/staffAccess");
const manage = staffAccess("admission_officer");
const { createLimiter } = require("../middleware/rateLimit");

// Per college + per IP, so one noisy network can't flood a college's inbox.
const submitLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 1000 : 8,
  keyFn: (req) => `${req.tenant?._id}:${req.ip}`,
  message: "Too many submissions from this network. Please try again later."
});

router.post("/", submitLimiter, createEnquiry); // public

router.use(require("../middleware/postgresAuthMiddleware").protectPostgres, manage);
router.get("/", listEnquiries);
router.get("/export", exportEnquiries);
router.patch("/:id", updateEnquiry);
router.delete("/:id", deleteEnquiry);

module.exports = router;
