const path = require("path");
const fs = require("fs");
const { UPLOAD_DIR, cloudFile, cloudDownloadUrl } = require("../services/fileStorage");
const { verify, isPublicPath, signUploadsInText } = require("../utils/signedUrls");

// Wraps res.json so every upload URL in an API response carries a fresh signature for this tenant.
const signUploadResponses = (req, res, next) => {
  const original = res.json.bind(res);
  res.json = (body) => {
    if (!req.tenant) return original(body);
    const text = JSON.stringify(body);
    if (text === undefined || (!text.includes("/uploads/") && !text.includes("/cloud-files/"))) return original(body);
    return res.type("application/json").send(signUploadsInText(text, req.tenant._id));
  };
  next();
};

// GET /uploads/<tenantId>/<file>: public files freely, everything else only with a valid signature.
const serveUploads = (req, res) => {
  let rel;
  try { rel = decodeURIComponent(req.params[0] || ""); } catch { return res.status(400).end(); }
  if (!rel || rel.includes("..") || rel.includes("\0")) return res.status(400).end();
  const full = path.join(UPLOAD_DIR, rel);
  if (!full.startsWith(UPLOAD_DIR + path.sep)) return res.status(400).end();

  if (!isPublicPath(rel) && !verify(rel, req.query.exp, req.query.sig)) {
    return res.status(403).json({ success: false, message: "This file link has expired or is not valid. Reload the page to get a fresh link." });
  }
  if (!fs.existsSync(full) || !fs.statSync(full).isFile()) return res.status(404).end();
  res.set({
    "Cache-Control": isPublicPath(rel) ? "public, max-age=86400" : "private, max-age=300",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  });
  if (/\.(html?|svg|js|xml)$/i.test(full)) return res.status(403).end();
  return res.sendFile(full, { dotfiles: "deny" });
};

const serveCloudFile = (req, res) => {
  const rel = req.params[0] || "";
  res.set("Cache-Control", "private, no-store");
  if (!verify("cloud/" + rel, req.query.exp, req.query.sig)) return res.status(403).end();
  const file = cloudFile(rel);
  if (!file) return res.status(404).end();
  return res.redirect(302, cloudDownloadUrl(file, req.query.exp));
};

module.exports = { serveCloudFile, signUploadResponses, serveUploads };
