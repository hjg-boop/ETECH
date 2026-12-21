const express = require("express");
const router = express.Router();

const teaching = require('../controllers/postgres/teachingController');
const { getTimetable, getMyTimetable, upsertSlot, deleteSlot } = teaching;
const { authorize } = require("../middleware/authMiddleware");
const { protectPostgres } = require("../middleware/postgresAuthMiddleware");
const guard = protectPostgres;

const drafts = require("../services/postgres/timetableDrafts");

router.use(guard);
router.route("/draft").all(authorize("admin", "hod")).get(drafts.get).put(drafts.save).delete(drafts.discard);
router.route("/draft/schedule").all(authorize("admin", "hod")).put(drafts.schedule).delete(drafts.unschedule);
router.post("/draft/propose", authorize("admin", "hod"), drafts.propose);
router.post("/draft/publish", authorize("admin", "hod"), drafts.publish);
router.get("/publications", authorize("admin", "hod"), drafts.history);
router.get("/mine", getMyTimetable);
router.get("/", authorize("admin", "hod"), getTimetable);
router.post("/", authorize("admin", "hod"), upsertSlot);
router.delete("/:id", authorize("admin", "hod"), deleteSlot);

module.exports = router;
