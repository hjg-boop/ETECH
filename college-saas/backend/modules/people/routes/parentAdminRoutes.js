const express = require("express");
const router = express.Router();

const c = require("../controllers/parentController");
const { authorize } = require("../../../middleware/authMiddleware");

router.use(require("../../../middleware/postgresAuthMiddleware").protectPostgres, authorize("admin"));
router.get("/", c.listParents);
router.post("/generate", c.generateAccounts);
router.post("/:id/reset-password", c.resetParentPassword);
router.delete("/:id", c.deleteParent);

module.exports = router;
