const express = require("express");
const router = express.Router();

const { authorize } = require("../../../middleware/authMiddleware");
const { protectPostgres } = require("../../../middleware/postgresAuthMiddleware");
const pg = require("../controllers/studentFacultyController");
const { enforcePostgresLimit } = require("../../../middleware/postgresPlanLimit");
const handlers = pg;
const guard = protectPostgres;

router.use(guard);

router.get("/me", authorize("faculty"), handlers.getMyFacultyProfile);
router.get("/", authorize("admin", "hod", "student", "faculty"), handlers.getFaculty);
router.post("/", authorize("admin"), enforcePostgresLimit("faculty"), handlers.createFaculty);
router.get("/:id", authorize("admin", "hod", "faculty", "student"), handlers.getFacultyById);
router.put("/:id", authorize("admin", "faculty"), handlers.updateFaculty);
router.delete("/:id", authorize("admin"), handlers.deleteFaculty);
router.put("/:id/assign-subject", authorize("admin"), handlers.assignSubject);

module.exports = router;
