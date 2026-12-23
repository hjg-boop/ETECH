const express = require("express");
const router = express.Router();

const {
  getStaff, createStaff, updateStaff, setStaffStatus,
  getHods, createHod, updateHod, setHodStatus, deleteHod,
  getAccountants, createAccountant, updateAccountant, setAccountantStatus, deleteAccountant
} = require("../../workforce/controllers/staffAccountController");
const { authorize } = require("../../../middleware/authMiddleware");
const protect = require("../../../middleware/postgresAuthMiddleware").protectPostgres;

router.use(protect, authorize("admin"));

router.get("/staff", getStaff);
router.post("/staff", createStaff);
router.put("/staff/:id", updateStaff);
router.put("/staff/:id/status", setStaffStatus);

router.get("/hods", getHods);
router.post("/hods", createHod);
router.put("/hods/:id", updateHod);
router.put("/hods/:id/status", setHodStatus);
router.delete("/hods/:id", deleteHod);

router.get("/accountants", getAccountants);
router.post("/accountants", createAccountant);
router.put("/accountants/:id", updateAccountant);
router.put("/accountants/:id/status", setAccountantStatus);
router.delete("/accountants/:id", deleteAccountant);

module.exports = router;
