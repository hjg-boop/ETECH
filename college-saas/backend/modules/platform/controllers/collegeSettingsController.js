const asyncHandler = require("express-async-handler");
const { storeFile } = require("../../../services/fileStorage");

const { sanitizeSite } = require("../../../utils/siteContent");
const { buildSampleSite } = require("../../../utils/sampleSite");

const { readCollegeSettings, writePostgresSettings } = require("../../../services/db/collegeSettings");
const { audit } = require("../../data/services/audit");
const record = (req, action) =>
audit(req, String(req.tenant._id), { action, module: "settings" });

const getOrCreate = async (req) => {
  const settings = await readCollegeSettings();
  if (settings) return settings;
  // Concurrent initial page requests must not race to create a settings row.
  const prisma = require("../../../services/db/prisma");
  const tenantId = String(req.tenant._id);
  await prisma.collegeSettings.createMany({data:[{tenantId}],skipDuplicates:true});
  return prisma.collegeSettings.findUniqueOrThrow({where:{tenantId}});
};

const getSettings = asyncHandler(async (req, res) => {
  const settings = await getOrCreate(req);
  res.json({ success: true, message: "Settings fetched", data: settings });
});

const updateSettings = asyncHandler(async (req, res) => {
  const fields = ["collegeName", "address", "email", "phone", "currentAcademicYear"];
  const data = {};
  for (const field of fields) {
    if (req.body[field] === undefined) continue;
    if (req.body[field] != null && typeof req.body[field] !== "string") {
      throw Object.assign(new Error(`Invalid ${field}`), { statusCode: 400 });
    }
    data[field] = req.body[field]?.trim() ?? null;
  }
  if (req.body.lowAttendanceThreshold !== undefined) {
    const threshold = Number(req.body.lowAttendanceThreshold);
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 100) {
      throw Object.assign(new Error("Attendance threshold must be between 0 and 100"), { statusCode: 400 });
    }
    data.lowAttendanceThreshold = threshold;
  }
  let settings;

  settings = await writePostgresSettings(String(req.tenant._id), data);

  await record(req, "Updated college settings");
  res.json({ success: true, message: "Settings updated", data: settings });
});

const uploadLogo = asyncHandler(async (req, res) => {
  if (!req.file) {res.status(400);throw new Error("A logo image is required");}
  const stored = await storeFile(req, { buffer: req.file.buffer, originalName: req.file.originalname, mimeType: req.file.mimetype, folder: "college-logo" });
  const logo = { url: stored.url, publicId: stored.publicId };

  await writePostgresSettings(String(req.tenant._id), { logo });

  res.json({ success: true, message: "Logo updated", data: logo });
});

// @route GET /api/settings/site   (admin) - the editable website content
const getSite = asyncHandler(async (req, res) => {
  const settings = await getOrCreate(req);
  res.json({ success: true, message: "Website content", data: settings.site || {} });
});

// @route GET /api/settings/site-sample (admin) - example content built from the college name; NOT saved
const getSiteSample = asyncHandler(async (req, res) => {
  const settings = await getOrCreate(req);
  res.json({ success: true, message: "Example content", data: buildSampleSite(settings.collegeName || req.tenant.name) });
});

// @route PUT /api/settings/site    (admin) - replaces the website content (validated + sanitised)
const updateSite = asyncHandler(async (req, res) => {
  const { site, errors } = sanitizeSite(req.body || {});
  if (errors.length) {res.status(400);throw new Error(errors[0]);}

  await writePostgresSettings(String(req.tenant._id), { site });

  await record(req, "Updated website content");
  res.json({ success: true, message: "Website updated", data: site });
});

// @route POST /api/settings/site-image   (admin) - upload one image for the website, returns its URL
const uploadSiteImage = asyncHandler(async (req, res) => {
  if (!req.file) {res.status(400);throw new Error("An image is required");}
  const stored = await storeFile(req, { buffer: req.file.buffer, originalName: req.file.originalname, mimeType: req.file.mimetype, folder: "site" });
  res.json({ success: true, message: "Image uploaded", data: { url: stored.url } });
});

module.exports = { getSettings, updateSettings, uploadLogo, getSite, updateSite, uploadSiteImage, getSiteSample };
