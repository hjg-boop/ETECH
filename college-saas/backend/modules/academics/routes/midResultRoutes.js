const express = require("express");
const router = express.Router();

const c = require("../controllers/midResultController");
const { authorize } = require("../../../middleware/authMiddleware");
const { staffAccess } = require("../../../middleware/staffAccess");
const manage = staffAccess("examination_cell");
const access = (...roles) => (req, res, next) => req.examinationCell
  ? next() : authorize(...roles)(req, res, next);
const { singleSpreadsheetUpload } = require("../../../middleware/uploadMiddleware");

router.use(require("../../../middleware/postgresAuthMiddleware").protectPostgres);
router.use((req, res, next) => {
  if (req.baseUrl !== "/api/exam-cell-results") return next();
  if (req.impersonatedBy) return res.status(403).json({ success: false, message: "Examination Cell is unavailable in support mode" });
  req.examinationCell = true;
  return manage(req, res, next);
});

router.get("/mine/available", authorize("student"), c.myAvailable);
router.get("/memo/mine", authorize("student"), c.myMemo);
router.get("/memo/:studentId", access("admin", "hod", "faculty"), c.studentMemo);

router.get("/classes", access("admin", "hod", "faculty"), c.listClasses);
router.get("/sheet", access("admin", "hod", "faculty"), c.getSheet);
router.get("/template", access("admin", "hod", "faculty"), c.getTemplate);
router.post("/upload", access("admin", "hod", "faculty"), singleSpreadsheetUpload("file"), c.uploadResults);
router.put("/", access("admin", "hod", "faculty"), c.saveEntries);
router.post("/publish", access("admin", "hod"), c.publishResults);

module.exports = router;
