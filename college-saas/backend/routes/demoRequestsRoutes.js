const express = require("express");
const { createLimiter } = require("../middleware/rateLimit");
const { createDemoRequest } = require("../controllers/postgres/platformLeadsController");

const router = express.Router();
router.post("/", createLimiter({ windowMs: 60 * 60 * 1000, max: 6, message: "Too many requests. Please try again later." }), createDemoRequest);
module.exports = router;
