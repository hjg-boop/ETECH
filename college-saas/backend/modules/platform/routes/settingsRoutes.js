const express = require("express");
const router = express.Router();
const { getSettings, updateSettings, uploadLogo, getSite, updateSite, uploadSiteImage, getSiteSample } = require("../controllers/collegeSettingsController");
const { authorize } = require("../../../middleware/authMiddleware");

const { staffAccess } = require("../../../middleware/staffAccess");
const manageSite = staffAccess("website_manager");

const protect = require("../../../middleware/postgresAuthMiddleware").protectPostgres;
const { singleImageUpload } = require("../../../middleware/uploadMiddleware");

router.get("/", protect, getSettings); // read is harmless for any authenticated role (college name/logo)
router.put("/", protect, authorize("admin"), updateSettings);
router.get("/site", protect, manageSite, getSite);
router.get("/site-sample", protect, manageSite, getSiteSample);
router.put("/site", protect, manageSite, updateSite);
router.post("/site-image", protect, manageSite, singleImageUpload("image"), uploadSiteImage);
router.post("/logo", protect, manageSite, singleImageUpload("logo"), uploadLogo);

module.exports = router;
