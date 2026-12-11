/**
 * File storage abstraction.
 *
 * The database stores only metadata (url, publicId, name, size, type).
 *
 *   FILE_STORAGE_PROVIDER=local        -> backend/uploads (development / fallback)
 *   FILE_STORAGE_PROVIDER=cloudinary   -> Cloudinary (signed REST upload, no SDK needed)
 *   FILE_STORAGE_PROVIDER=r2           -> Cloudflare R2 (private S3-compatible objects)
 *
 * Old documents uploaded in "local" mode keep working after you switch to Cloudinary:
 * deleteStoredFile() recognises legacy /uploads/ URLs and removes them from disk.
 */
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { requireTenantId } = require("../utils/tenantContext");

const UPLOAD_DIR = process.env.COLLEGE_UPLOAD_DIR
  ? path.resolve(process.env.COLLEGE_UPLOAD_DIR)
  : path.join(__dirname, "..", "uploads");
if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const provider = () => (process.env.FILE_STORAGE_PROVIDER || "local").toLowerCase();
const cloudRoot = () => process.env.CLOUDINARY_FOLDER || "college";

// ---- Cloudflare R2 (S3-compatible) helpers ---------------------------------
const r2Cfg = () => {
  const { CLOUDFLARE_ACCOUNT_ID: account, R2_ACCESS_KEY_ID: accessKey, R2_SECRET_ACCESS_KEY: secretKey, R2_BUCKET: bucket } = process.env;
  if (!account || !/^[a-f0-9]{32}$/i.test(account) || !accessKey || !secretKey || !bucket || !/^[a-z0-9][a-z0-9._-]{1,62}$/i.test(bucket)) {
    throw new Error("Cloudflare R2 is not configured (CLOUDFLARE_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY and R2_BUCKET are required).");
  }
  return { account, accessKey, secretKey, bucket, endpoint: `https://${account}.r2.cloudflarestorage.com` };
};

const awsEncode = (value) => encodeURIComponent(value).replace(/[!'()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
const r2Path = (bucket, key) => `/${awsEncode(bucket)}/${key.split("/").map(awsEncode).join("/")}`;
const hmac = (key, value, encoding) => crypto.createHmac("sha256", key).update(value).digest(encoding);
const r2SigningKey = (secret, date) => hmac(hmac(hmac(hmac(`AWS4${secret}`, date), "auto"), "s3"), "aws4_request");
const amzTime = (date = new Date()) => date.toISOString().replace(/[:-]|\.\d{3}/g, "");
const r2ObjectKey = (folder, originalName) => {
  const tenantId = requireTenantId();
  const safeFolder = String(folder || "misc").replace(/[^a-z0-9_-]/gi, "-").slice(0, 60) || "misc";
  const ext = path.extname(originalName).toLowerCase().replace(/[^.a-z0-9]/g, "").slice(0, 16);
  return `${tenantId}/${safeFolder}/${crypto.randomBytes(16).toString("hex")}${ext}`;
};

async function r2Request(method, key, buffer, contentType) {
  const cfg = r2Cfg();
  const now = new Date();
  const amzDate = amzTime(now);
  const date = amzDate.slice(0, 8);
  const uri = r2Path(cfg.bucket, key);
  const body = buffer || Buffer.alloc(0);
  const payloadHash = crypto.createHash("sha256").update(body).digest("hex");
  const headers = { host: `${cfg.account}.r2.cloudflarestorage.com`, "x-amz-content-sha256": payloadHash, "x-amz-date": amzDate };
  if (contentType) headers["content-type"] = contentType;
  const signedHeaders = Object.keys(headers).sort().join(";");
  const canonicalHeaders = Object.keys(headers).sort().map((name) => `${name}:${String(headers[name]).trim()}`).join("\n");
  const canonical = [method, uri, "", canonicalHeaders, signedHeaders, payloadHash].join("\n");
  const scope = `${date}/auto/s3/aws4_request`;
  const toSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${crypto.createHash("sha256").update(canonical).digest("hex")}`;
  const signature = hmac(r2SigningKey(cfg.secretKey, date), toSign, "hex");
  const authorization = `AWS4-HMAC-SHA256 Credential=${cfg.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;
  const response = await fetch(`${cfg.endpoint}${uri}`, {
    method, headers: { ...headers, authorization },
    ...(method === "PUT" ? { body, signal: AbortSignal.timeout(30000) } : { signal: AbortSignal.timeout(20000) }),
  });
  if (!response.ok) throw new Error(`Cloudflare R2 ${method.toLowerCase()} failed (${response.status})`);
  return response;
}

function r2DownloadUrl(key, expiry) {
  const cfg = r2Cfg();
  const now = new Date();
  const amzDate = amzTime(now);
  const date = amzDate.slice(0, 8);
  const scope = `${date}/auto/s3/aws4_request`;
  const uri = r2Path(cfg.bucket, key);
  const params = new URLSearchParams({
    "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
    "X-Amz-Credential": `${cfg.accessKey}/${scope}`,
    "X-Amz-Date": amzDate,
    "X-Amz-Expires": String(Math.max(1, Math.min(Number(expiry) - Math.floor(now.getTime() / 1000), 300))),
    "X-Amz-SignedHeaders": "host",
  });
  const canonicalQuery = [...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${awsEncode(k)}=${awsEncode(v)}`).join("&");
  const canonical = ["GET", uri, canonicalQuery, `host:${cfg.account}.r2.cloudflarestorage.com`, "host", "UNSIGNED-PAYLOAD"].join("\n");
  const toSign = `AWS4-HMAC-SHA256\n${amzDate}\n${scope}\n${crypto.createHash("sha256").update(canonical).digest("hex")}`;
  params.set("X-Amz-Signature", hmac(r2SigningKey(cfg.secretKey, date), toSign, "hex"));
  return `${cfg.endpoint}${uri}?${[...params.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${awsEncode(k)}=${awsEncode(v)}`).join("&")}`;
}

const r2Upload = async (req, { buffer, originalName, mimeType, folder }) => {
  const tenantId = requireTenantId();
  const key = r2ObjectKey(folder, originalName);
  await r2Request("PUT", key, buffer, mimeType);
  const encoded = Buffer.from(key).toString("base64url");
  return { url: `${publicBase(req)}/cloud-files/${tenantId}/r2/${encoded}`, publicId: key, resourceType: "r2", provider: "r2" };
};

// ---- Cloudinary helpers -----------------------------------------------------
const cloudCfg = () => {
  const { CLOUDINARY_CLOUD_NAME: cloud, CLOUDINARY_API_KEY: key, CLOUDINARY_API_SECRET: secret } = process.env;
  if (!cloud || !/^[a-zA-Z0-9_-]+$/.test(cloud) || !key || !secret) {
    throw new Error("Cloudinary is not configured (CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET).");
  }
  return { cloud, key, secret };
};

// Cloudinary signature: sha1 of "k1=v1&k2=v2" (sorted, excluding file/api_key/resource_type) + api_secret
const signParams = (params, secret) => {
  const toSign = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== "")
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  return crypto.createHash("sha1").update(toSign + secret).digest("hex");
};

const cloudinaryUpload = async (req, { buffer, originalName, mimeType, folder }) => {
  const { cloud, key, secret } = cloudCfg();
  const tenantId = requireTenantId();
  const timestamp = Math.floor(Date.now() / 1000);
  const shared = PUBLIC_FOLDERS.has(folder);
  const ext = path.extname(originalName).slice(1).toLowerCase();
  const image = /^image\/(jpeg|png|gif|webp)$/.test(mimeType);
  const resourceType = shared ? "image" : image ? "image" : "raw";
  const publicId = `${cloudRoot()}/${tenantId}/${folder}/${crypto.randomBytes(16).toString("hex")}${resourceType === "raw" ? "." + ext : ""}`;
  const type = shared ? "upload" : "authenticated";
  const params = { public_id: publicId, timestamp, type };
  const form = new FormData();
  form.append("file", new Blob([buffer], { type: mimeType }), originalName);
  for (const [name, value] of Object.entries(params)) form.append(name, String(value));
  form.append("api_key", key);
  form.append("signature", signParams(params, secret));
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${resourceType}/upload`, {
    method: "POST", body: form, signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.type !== type || data.public_id !== publicId || data.resource_type !== resourceType || !data.secure_url) {
    throw new Error("Cloudinary did not confirm the requested upload");
  }
  const format = resourceType === "raw" ? "-" : data.format;
  if (!format || !/^[a-z0-9-]+$/.test(format)) throw new Error("Cloudinary returned an unsupported file format");
  const url = shared ? data.secure_url : `${publicBase(req)}/cloud-files/${tenantId}/${resourceType}/${format}/${Buffer.from(publicId).toString("base64url")}`;
  return { url, publicId, resourceType, provider: "cloudinary" };
};

function cloudFile(rel) {
  const r2Parts = rel.split("/");
  if (r2Parts[1] === "r2") {
    const [tenant, , encoded, extra] = r2Parts;
    if (extra !== undefined || !/^[a-f0-9]{24}$/.test(tenant) || !encoded || !/^[a-zA-Z0-9_-]{1,500}$/.test(encoded)) return null;
    let key;
    try { key = Buffer.from(encoded, "base64url").toString("utf8"); } catch { return null; }
    if (Buffer.from(key).toString("base64url") !== encoded) return null;
    const segments = key.split("/");
    if (segments[0] !== tenant || segments.length !== 3 || !/^[a-z0-9_-]{1,60}$/i.test(segments[1]) || !/^[a-f0-9]{32}(?:\.[a-z0-9]{1,16})?$/.test(segments[2])) return null;
    return { tenant, provider: "r2", key };
  }
  const [tenant, resourceType, format, encoded, extra] = rel.split("/");
  if (extra !== undefined || !/^[a-f0-9]{24}$/.test(tenant) ||
    !["image", "raw"].includes(resourceType) || !format || !/^[a-z0-9-]{1,16}$/.test(format) ||
    !encoded || !/^[a-zA-Z0-9_-]{1,340}$/.test(encoded)) return null;
  const publicId = Buffer.from(encoded, "base64url").toString();
  const parts = publicId.split("/");
  const filename = parts.pop();
  const folder = parts.pop();
  const owner = parts.pop();
  if (owner !== tenant || !folder || !/^[a-z0-9_-]+$/i.test(folder) ||
    !/^[a-f0-9]{32}(?:\.[a-z0-9]{1,16})?$/.test(filename) ||
    parts.join("/") !== cloudRoot() || ((format === "-") !== (resourceType === "raw"))) return null;
  return { tenant, provider: "cloudinary", resourceType, publicId, format };
}

function cloudDownloadUrl(file, expiry) {
  if (file.provider === "r2") return r2DownloadUrl(file.key, expiry);
  const { cloud, key, secret } = cloudCfg();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: file.publicId, type: "authenticated", timestamp,
    expires_at: Math.min(Number(expiry), timestamp + 300),
    ...(file.resourceType === "image" && { format: file.format }) };
  const query = new URLSearchParams({ ...params, api_key: key, signature: signParams(params, secret) });
  return `https://api.cloudinary.com/v1_1/${cloud}/${file.resourceType}/download?${query}`;
}

const cloudinaryDestroy = async ({ publicId, resourceType, type }) => {
  const { cloud, key, secret } = cloudCfg();
  const timestamp = Math.floor(Date.now() / 1000);
  const params = { public_id: publicId, timestamp, type, invalidate: true };
  const body = new URLSearchParams({ ...params, api_key: key, signature: signParams(params, secret) });
  const res = await fetch(`https://api.cloudinary.com/v1_1/${cloud}/${resourceType || "image"}/destroy`, {
    method: "POST", body, signal: AbortSignal.timeout(20000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !["ok", "not found"].includes(data.result)) throw new Error("Cloudinary did not confirm file deletion");
  return true;
};

const r2Destroy = async (key) => {
  await r2Request("DELETE", key);
  return true;
};

// ---- Local helpers ----------------------------------------------------------
const publicBase = (req) => process.env.PUBLIC_API_URL || `${req.protocol}://${req.get("host")}`;

// Folders whose files are meant for the whole world (the college logo and website images).
const PUBLIC_FOLDERS = new Set(["site", "college-logo"]);

// Absolute path of a locally stored file from its URL (signature query ignored); null if it is not ours / not safe.
const resolveLocalUpload = (url) => {
  if (!url || !url.includes("/uploads/")) return null;
  try {
    const rel = path.normalize(decodeURIComponent(url.split("/uploads/")[1].split("?")[0]));
    const full = path.join(UPLOAD_DIR, rel);
    return full.startsWith(UPLOAD_DIR + path.sep) ? full : null; // path-traversal guard
  } catch { return null; }
};

const localStore = async (req, { buffer, originalName, folder }) => {
  const ext = path.extname(originalName).toLowerCase();
  const safeBase = path.basename(originalName, ext).replace(/[^a-zA-Z0-9-_]/g, "_").slice(0, 60);
  const tenantDir = String(requireTenantId());
  const fileName = `${Date.now()}-${crypto.randomBytes(8).toString("hex")}-${safeBase}${ext}`;
  const subDir = PUBLIC_FOLDERS.has(folder) ? `${tenantDir}/public` : tenantDir;
  await fs.promises.mkdir(path.join(UPLOAD_DIR, subDir), { recursive: true });
  await fs.promises.writeFile(path.join(UPLOAD_DIR, subDir, fileName), buffer);
  const rel = `${subDir}/${fileName}`;
  return { url: `${publicBase(req)}/uploads/${rel}`, publicId: rel, resourceType: "local", provider: "local" };
};

// ---- Public API -------------------------------------------------------------
/** Store a validated in-memory file. Returns { url, publicId, resourceType, provider }. */
const storeFile = async (req, { buffer, originalName, mimeType, folder = "misc" }) => {
  if (provider() === "cloudinary") return cloudinaryUpload(req, { buffer, originalName, mimeType, folder });
  if (provider() === "r2") return r2Upload(req, { buffer, originalName, mimeType, folder });
  return localStore(req, { buffer, originalName, folder });
};

/**
 * Delete a stored file. Accepts either a stored record ({ fileUrl|url, publicId, resourceType })
 * or a legacy URL string. Resolves true when the file is gone; THROWS if the storage provider
 * fails, so callers can keep the DB record instead of leaving an orphaned file.
 */
const deleteStoredFile = async (ref) => {
  if (!ref) return true;
  const url = typeof ref === "string" ? ref : ref.fileUrl || ref.url;
  const publicId = typeof ref === "string" ? undefined : ref.publicId;
  const resourceType = typeof ref === "string" ? undefined : ref.resourceType;

  if (url && url.includes("/uploads/")) {
    const full = resolveLocalUpload(url);
    if (full && fs.existsSync(full)) await fs.promises.unlink(full);
    return true;
  }
  if (url?.includes("/cloud-files/")) {
    const file = cloudFile(url.split("/cloud-files/")[1].split("?")[0]);
    if (!file) throw new Error("Stored cloud file reference is invalid");
    if (file.provider === "r2") return r2Destroy(file.key);
    return cloudinaryDestroy({ ...file, type: "authenticated" });
  }
  if (resourceType === "r2" && publicId) return r2Destroy(publicId);
  if (publicId && url && url.includes("res.cloudinary.com")) {
    return cloudinaryDestroy({ publicId, resourceType, type: "upload" });
  }
  return true; // external / unknown URL: nothing we manage
};

function validateStorageConfig() {
  if (!["cloudinary", "r2", "local"].includes(provider())) throw new Error("Unsupported file storage provider");
  if (provider() === "cloudinary") {
    cloudCfg();
    if (!/^[a-z0-9_-]{1,60}$/i.test(cloudRoot())) throw new Error("Invalid CLOUDINARY_FOLDER");
  }
  if (provider() === "r2") r2Cfg();
}

module.exports = { cloudFile, cloudDownloadUrl, validateStorageConfig, storeFile, deleteStoredFile, signParams, resolveLocalUpload, UPLOAD_DIR };
