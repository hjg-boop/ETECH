const express = require("express");
const router = express.Router();

const controller = require("../controllers/feeController");
const { authorize } = require("../../../middleware/authMiddleware");
const { protectPostgres } = require("../../../middleware/postgresAuthMiddleware");
router.get("/public", controller.getPublicFeeStructure);
router.use(protectPostgres);
router.get("/", authorize("admin", "accountant"), controller.getFeeHeads);
router.post("/impact-preview", authorize("admin"), controller.feeHeadImpact);
router.post("/", authorize("admin"), controller.createFeeHead);
router.put("/:id", authorize("admin"), controller.updateFeeHead);
router.delete("/:id", authorize("admin"), controller.deleteFeeHead);
module.exports = router;
