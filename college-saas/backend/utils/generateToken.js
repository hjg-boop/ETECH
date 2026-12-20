const jwt = require('jsonwebtoken');
module.exports = function generateToken(id, role, tenantId, extra = {}) {
  if (!tenantId) throw new Error('tenantId required');
  if (!Number.isInteger(extra.version)) throw new Error('Session version required');
  const claims = { id, role, tid: String(tenantId), scope: 'college', ver: extra.version,
    started: extra.started || Math.floor(Date.now() / 1000) };
  if (extra.imp) claims.imp = String(extra.imp);
  return jwt.sign(claims, process.env.JWT_SECRET, { algorithm: 'HS256', expiresIn: extra.expiresIn || Math.max(1, Math.min(43200, claims.started + 86400 - Math.floor(Date.now()/1000))) });
};
