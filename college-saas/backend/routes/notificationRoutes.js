const express = require("express");
const router = express.Router();

const { getMyNotifications, markAsRead, markAllAsRead } = require("../controllers/postgres/notificationController");

router.use(require("../middleware/postgresAuthMiddleware").protectPostgres);
router.get("/", getMyNotifications);
router.put("/:id/read", markAsRead);
router.put("/read-all", markAllAsRead);

module.exports = router;
