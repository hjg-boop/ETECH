const express = require("express");
const router = express.Router();
const c = require("../controllers/academicDocController");
const { authorize } = require("../../../middleware/authMiddleware");
const protect = require("../../../middleware/postgresAuthMiddleware").protectPostgres;

router.use(protect);
router.get("/options", authorize("student", "parent", "admin", "hod"), c.options);
router.get("/hall-ticket", authorize("student", "parent", "admin", "hod"), c.hallTicket);
router.get("/report-card", authorize("student", "parent", "admin", "hod"), c.reportCard);
router.get("/hall-tickets", authorize("admin", "hod"), c.classHallTickets);
router.get("/exam-names", authorize("admin", "hod"), c.examNames);

module.exports = router;
