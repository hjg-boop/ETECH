const crypto = require("crypto");

/**
 * Private uploads. Files under /uploads/<tenantId>/... are served only with a valid short-lived signature,
 * except <tenantId>/public/... (college logo, website images), which are meant for everyone.
 * The signature is an HMAC over the file's path and expiry, so it cannot be forged, reused for another file,
 * or extended. Every JSON response is signed on the way out (see middleware/uploadAccess.js), so no controller
 * needs to know about any of this.
 */
const TTL_SECONDS = 15 * 60;
const key = () => crypto.createHash("sha256").update(process.env.UPLOAD_SIGNING_KEY || (process.env.NODE_ENV !== "production" ? `${process.env.JWT_SECRET}:uploads` : (()=>{throw new Error("Upload key required")})())).digest();

const sign = (relPath, exp) => crypto.createHmac("sha256", key()).update(`${relPath}|${exp}`).digest("hex");

const verify = (relPath, exp, sig, now = Date.now()) => {
  const e = Number(exp);
  if (!Number.isFinite(e) || e * 1000 < now || typeof sig !== "string" || !/^[a-f0-9]{64}$/.test(sig)) return false;
  const expected = Buffer.from(sign(relPath, e));
  const given = Buffer.from(sig);
  return expected.length === given.length && crypto.timingSafeEqual(expected, given);
};

const OBJECT_ID = /^[a-f0-9]{24}$/;
const isPublicPath = (rel) => rel.split("/")[1] === "public";

// A tenant may only get signatures for ITS OWN folder (or old pre-multi-tenant flat files, which have no folder).
const canSign = (rel, tenantId) => {
  const first = rel.split("/")[0];
  return OBJECT_ID.test(first) && first === String(tenantId);
};

// Matches our upload URLs inside JSON text, absolute or relative, not already signed.
// The lookahead makes the match maximal (no backtracking to a shorter path) and skips URLs that are already signed.
const URL_RX = /((?:https?:\/\/[^"\\\s]+)?\/uploads\/)([A-Za-z0-9._\-%/]+)(?![A-Za-z0-9._\-%/]|\?exp=)/g;

const CLOUD_RX = /((?:https?:\/\/[^"\\\s]+)?\/cloud-files\/)([A-Za-z0-9_/-]+)(?![A-Za-z0-9_/-]|\?exp=)/g;

const signUploadsInText = (text, tenantId, now = Date.now()) => {
  const exp = Math.floor(now / 1000) + TTL_SECONDS;
  const signed = text.replace(URL_RX, (match, prefix, rawRel) => {
    let rel;
    try { rel = decodeURIComponent(rawRel); } catch { return match; }
    if (rel.includes("..") || isPublicPath(rel) || !canSign(rel, tenantId)) return match;
    return `${prefix}${rawRel}?exp=${exp}&sig=${sign(rel, exp)}`;
  });
  return signed.replace(CLOUD_RX, (match, prefix, rel) => {
    const first = rel.split("/")[0];
    if (!OBJECT_ID.test(first) || first !== String(tenantId)) return match;
    return `${prefix}${rel}?exp=${exp}&sig=${sign("cloud/" + rel, exp)}`;
  });
};

module.exports = { sign, verify, isPublicPath, canSign, signUploadsInText, TTL_SECONDS };
