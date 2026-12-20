const jwt = require('jsonwebtoken');
const asyncHandler = require('express-async-handler');
const signPlatformToken = (id, version, started = Math.floor(Date.now()/1000)) => {
  if (!Number.isInteger(version)) throw new Error('Session version required');
  return jwt.sign({ pid: String(id), scope: 'platform', ver: version, started },
    process.env.PLATFORM_JWT_SECRET, { algorithm: 'HS256', expiresIn: Math.max(1, Math.min(3600, started + 7200 - Math.floor(Date.now()/1000))) });
};
const protectPlatform = asyncHandler(async (req, res, next) => {
  let decoded;
  try { decoded = jwt.verify(require('./browserSession').token(req,true), process.env.PLATFORM_JWT_SECRET, { algorithms: ['HS256'] }); }
  catch { return res.status(401).json({success:false,message:'Session expired'}); }
  if (decoded.scope !== 'platform' || !decoded.pid) return res.status(403).json({success:false,message:'Platform access only'});
  const admin = await require('../services/db/prisma').platformAdmin.findUnique({
    where: { id: String(decoded.pid) }, select: { id:true,email:true,name:true,tokenVersion:true,mfaEnabled:true,isPartner:true,disabled:true }
  });
  if (!admin || admin.disabled || !admin.mfaEnabled || admin.tokenVersion !== decoded.ver) return res.status(401).json({success:false,message:'Session expired'});
  req.platformAdmin = admin; req.sessionClaims = decoded; next();
});
module.exports = {protectPlatform,signPlatformToken};
