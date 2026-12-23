const express = require("express");
const router = express.Router();

const c = require("../controllers/parentController");
const { authorize } = require("../../../middleware/authMiddleware");

router.use(require("../../../middleware/postgresAuthMiddleware").protectPostgres, authorize("parent"));
router.get("/children", c.myChildren);
router.get("/children/:id/overview", c.overview);
router.get("/children/:id/attendance", c.childAttendance);
router.get("/children/:id/mid-results", c.childMemo);
router.get("/children/:id/fees", c.childFees);
router.get("/children/:id/bus", c.childBus);
router.get("/children/:id/hostel", c.childHostel);

module.exports = router;
