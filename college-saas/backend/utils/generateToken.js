const jwt = require("jsonwebtoken");

// `tid` binds the token to ONE tenant. The tenant middleware trusts this signed claim (never a client-supplied
// header) for every authenticated request. `imp` (support mode) carries the platform admin's email.
const generateToken = (id, role, tenantId, extra = {}) => {
  if (!tenantId) throw new Error("generateToken requires a tenantId");
  const claims = { id, role, tid: String(tenantId) };
  if (extra.imp) claims.imp = String(extra.imp);
  return jwt.sign(claims, process.env.JWT_SECRET, { expiresIn: extra.expiresIn || process.env.JWT_EXPIRES_IN || "7d" });
};

module.exports = generateToken;
