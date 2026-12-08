const express = require("express");
const router = express.Router();

const auth = require("../controllers/postgresAuthController");
const { verifyEmail, resendVerification, googleLogin, getMe, changePassword, forgotPassword, resetPassword, uploadMyPhoto } = auth;
const login = auth.login;
const protect = require("../middleware/postgresAuthMiddleware").protectPostgres;
const { createLimiter } = require("../middleware/rateLimit");
const { singleImageUpload } = require("../middleware/uploadMiddleware");

// Counts only FAILED attempts, so a legitimate user retyping a password
// doesn't get locked out by their own successful login.
const loginLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 10,
  keyFn: (req) => `${req.ip}:${String(req.body?.identifier || "").toLowerCase()}`,
  countFailuresOnly: true,
  message: "Too many failed login attempts. Please try again in 15 minutes."
});
const forgotLimiter = createLimiter({ windowMs: 15 * 60 * 1000, max: 5 });
const googleLoginLimiter = createLimiter({ windowMs: 15 * 60 * 1000, max: 20 });

router.post("/login", loginLimiter, login);
router.post("/google", googleLoginLimiter, googleLogin);
router.post("/forgot-password", forgotLimiter, forgotPassword);
router.post("/verify-email", createLimiter({ windowMs: 15 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 30 }), verifyEmail);
router.post("/resend-verification", protect, createLimiter({ windowMs: 60 * 60 * 1000, max: process.env.NODE_ENV === "test" ? 1000 : 5, keyFn: (req) => String(req.user?._id) }), resendVerification);
router.post("/reset-password/:token", resetPassword);
router.get("/me", protect, getMe);
router.put("/change-password", protect, changePassword);
router.post("/photo", protect, singleImageUpload("photo"), uploadMyPhoto);

module.exports = router;
