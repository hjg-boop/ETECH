const express = require("express");
const asyncHandler = require("express-async-handler");
const { protect } = require("../../../middleware/authMiddleware");
const { leadershipAccess } = require("../services/leadershipAccess");
const reports = require("../services/leadershipReports");
const { tenantOf, reply } = require("../../operations/services/operations");

const router = express.Router();
router.use(protect, (req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  next();
});

router.get("/:workspace", asyncHandler(async (req, res) => {
  const permissions = await leadershipAccess(req);
  const tenantId = tenantOf(req);
  const sections = await Promise.all(Object.entries(reports)
    .filter(([section]) => permissions.includes(section))
    .map(async ([section, load]) => [section, await load(tenantId)]));
  reply(res, "Leadership overview", { permissions, ...Object.fromEntries(sections) });
}));

module.exports = router;
