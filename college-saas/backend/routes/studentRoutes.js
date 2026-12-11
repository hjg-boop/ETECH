const express = require("express");
const router = express.Router();

const { authorize } = require("../middleware/authMiddleware");
const { protectPostgres } = require("../middleware/postgresAuthMiddleware");
const pg = require("../controllers/postgres/studentFacultyController");
const { enforcePostgresLimit } = require("../middleware/postgresPlanLimit");
const lifecycle = require("../services/postgres/studentLifecycle");
const promotions = require("../services/postgres/studentPromotion");
const handlers = pg;
const guard = protectPostgres;

const { singleSpreadsheetUpload } = require("../middleware/uploadMiddleware");

router.use(guard);

router.get("/me/promotions", authorize("student"), promotions.myHistory);
router.get("/promotions/preview", authorize("admin"), promotions.preview);
router.post("/promotions", authorize("admin"), promotions.promote);
router.get("/me", authorize("student"), handlers.getMyStudentProfile);
router.get("/next-roll-number", authorize("admin"), handlers.getNextRollNumber);
router.get("/", authorize("admin", "hod", "faculty", "accountant"), handlers.getStudents);
router.post("/", authorize("admin"), enforcePostgresLimit("students"), handlers.createStudent);
router.post("/bulk-import", authorize("admin"), singleSpreadsheetUpload("file"), handlers.bulkImportStudents);
router.get("/:id/lifecycle", authorize("admin"), lifecycle.history);
router.post("/:id/lifecycle", authorize("admin"), lifecycle.change);
router.get("/:id", authorize("admin", "hod", "faculty", "accountant", "student"), handlers.getStudentById);
router.put("/:id", authorize("admin", "student"), handlers.updateStudent);
router.put("/:id/reset-password", authorize("admin"), handlers.resetStudentPassword);
router.delete("/:id", authorize("admin"), handlers.deleteStudent);

module.exports = router;
