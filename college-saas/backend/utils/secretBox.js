const crypto = require("crypto");

/**
 * Encrypts small secrets (a college's payment-gateway key) before they are stored. AES-256-GCM, so a changed or
 * truncated value fails to decrypt instead of returning garbage.
 * ENCRYPTION_KEY: 32 bytes as 64 hex characters (or base64). REQUIRED in production. In development a key is
 * derived from JWT_SECRET so the app still runs.
 */
const getKey = () => {
  const raw = process.env.ENCRYPTION_KEY;
  if (raw) {
    const buf = /^[a-f0-9]{64}$/i.test(raw) ? Buffer.from(raw, "hex") : Buffer.from(raw, "base64");
    if (buf.length !== 32) throw new Error("ENCRYPTION_KEY must be 32 bytes (64 hex characters)");
    return buf;
  }
  if (process.env.NODE_ENV === "production") throw new Error("ENCRYPTION_KEY is required in production");
  return crypto.createHash("sha256").update(`dev-only:${process.env.JWT_SECRET}`).digest();
};

const encrypt = (plain) => {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getKey(), iv);
  const ct = Buffer.concat([cipher.update(String(plain), "utf8"), cipher.final()]);
  return ["v1", iv.toString("base64url"), cipher.getAuthTag().toString("base64url"), ct.toString("base64url")].join(".");
};

const decrypt = (payload) => {
  const [v, iv, tag, ct] = String(payload || "").split(".");
  if (v !== "v1" || !iv || !tag || !ct) throw new Error("Unreadable secret");
  const d = crypto.createDecipheriv("aes-256-gcm", getKey(), Buffer.from(iv, "base64url"));
  d.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([d.update(Buffer.from(ct, "base64url")), d.final()]).toString("utf8");
};

module.exports = { encrypt, decrypt, validateEncryptionKey: () => { getKey(); } };
