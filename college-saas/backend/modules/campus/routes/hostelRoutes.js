const express = require("express");
const router = express.Router();

const {
  serviceChecks, getHostels, createHostel, addRoom, allocateRoom, getMyHostel,
  getComplaints, getMyComplaints, createComplaint, updateComplaintStatus
} = require("../controllers/hostelController");
const { staffAccess } = require("../../../middleware/staffAccess");
const { authorize } = require("../../../middleware/authMiddleware");
const manage = staffAccess("hostel_warden");
const { requireFeature } = require("../../../middleware/tenantMiddleware");

router.use(require("../../../middleware/postgresAuthMiddleware").protectPostgres);
router.use(requireFeature("hostel"));
router.get("/service-checks", manage, serviceChecks);
router.get("/students", manage, require("../../people/controllers/studentLookup"));
router.get("/mine", authorize("student"), getMyHostel);
router.get("/complaints/mine", authorize("student"), getMyComplaints);
router.post("/complaints", authorize("student"), createComplaint);

router.get("/", manage, getHostels);
router.post("/", manage, createHostel);
router.post("/:id/rooms", manage, addRoom);
router.post("/:id/rooms/:roomId/allocate", manage, allocateRoom);
router.get("/complaints", manage, getComplaints);
router.put("/complaints/:id", manage, updateComplaintStatus);

module.exports = router;
