const express = require("express");
const router = express.Router();

const c = require("../controllers/transportController");
const { staffAccess } = require("../../../middleware/staffAccess");
const { authorize } = require("../../../middleware/authMiddleware");
const manage = staffAccess("transport_manager");
const { requireFeature } = require("../../../middleware/tenantMiddleware");
const { createLimiter } = require("../../../middleware/rateLimit");

// ---- driver (public, secret-key authenticated). Plan gate runs first. ----
const pingLimiter = createLimiter({
  windowMs: 60 * 1000,
  max: process.env.NODE_ENV === "test" ? 1000 : 30, // a phone sends ~1 ping / 10 s
  keyFn: (req) => `${req.tenant?._id}:${req.get("x-driver-key") || req.ip}`
});
router.use("/driver", requireFeature("transport"), pingLimiter);
router.get("/driver/me", c.driverInfo);
router.post("/driver/start", c.driverStart);
router.post("/driver/stop", c.driverStop);
router.post("/driver/ping", c.driverPing);

// ---- logged-in users ----
router.use(require("../../../middleware/postgresAuthMiddleware").protectPostgres);
router.use(requireFeature("transport"));
router.get("/students", manage, require("../../people/controllers/studentLookup"));
router.get("/mine", authorize("student"), c.getMyAllocation);
router.get("/mine/location", authorize("student"), c.getMyBusLocation);
router.get("/buses", manage, async (req, res, next) => {try {await c.expireStaleTrips(req);next();} catch (e) {next(e);}}, c.getBuses);
router.post("/buses", manage, c.createBus);
router.put("/buses/:id", manage, c.updateBus);
router.delete("/buses/:id", manage, c.deleteBus);
router.post("/buses/:id/driver-link", manage, c.createDriverLink);
router.get("/allocations", manage, c.listAllocations);
router.delete("/allocations/:id", manage, c.removeAllocation);
router.post("/allocate", manage, c.allocateStudent);

module.exports = router;
