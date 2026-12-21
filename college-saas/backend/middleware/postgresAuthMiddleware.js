'use strict';
const jwt = require('jsonwebtoken');
const asyncHandler = require('express-async-handler');
const prisma = require('../services/db/prisma');
const { impersonationBlocked } = require('../utils/impersonation');

// Operational staff accounts start with self-service and explicitly scoped routers.
const staffRoutes = new Set([
  '/api/auth', '/api/campus-growth', '/api/staff-profile', '/api/marks', '/api/approval-workflows', '/api/canteen', '/api/staff-access', '/api/campus-operations', '/api/extended-operations', '/api/advanced-campus', '/api/college-governance', '/api/employment-exits', '/api/employment-terms', '/api/hiring', '/api/leadership', '/api/result-reviews',
  '/api/notices', '/api/notifications', '/api/exam-cell-exams', '/api/exam-cell-results', '/api/payroll', '/api/payroll-filings',
  '/api/hostel', '/api/library', '/api/transport', '/api/enquiries', '/api/settings',
]);

// PostgreSQL counterpart to authMiddleware.protect. Tenant is still resolved by
// tenantContext; this middleware verifies the signed tenant claim and then
// loads the principal from PostgreSQL, never from a client-supplied tenant id.
const protectPostgres = asyncHandler(async (req, res, next) => {
  const token = require('./browserSession').token(req);
  if (!token) return res.status(401).json({ success: false, message: 'Unauthorized' });
  let decoded;
  try { decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ["HS256"] }); }
  catch { return res.status(401).json({ success: false, message: 'Session expired. Please log in again.' }); }
  const tenantId = String(req.tenant?._id || '');
  if (!tenantId || !decoded.tid || String(decoded.tid) !== tenantId) {
    return res.status(401).json({ success: false, message: 'Session expired. Please log in again.' });
  }
  const user = await prisma.user.findFirst({
    where: { id: String(decoded.id), tenantId },
    select: { id: true, tenantId: true, name: true, role: true, email: true, phone: true, photo: true,
      emailVerified: true, departmentId: true, status: true, tokenVersion: true, mustChangePassword: true, mfaEnabled: true },
  });
  if (!user || decoded.scope !== 'college' || user.tokenVersion !== decoded.ver) return res.status(401).json({ success: false, message: 'Unauthorized' });
  if(user.role === 'admin' && require("../services/loginDefense").enforceMfa(req.tenant) && !user.mfaEnabled)
    return res.status(403).json({success:false,code:"MFA_REQUIRED",message:"Sign in again to configure your authenticator."});
  if (user.status !== 'active') return res.status(403).json({ success: false, message: 'This account has been deactivated. Contact the administrator.' });
  if (user.role === 'staff' && !staffRoutes.has(req.baseUrl)) {
    return res.status(403).json({ success: false, message: 'This area is unavailable for staff accounts' });
  }
  if (user.mustChangePassword && !["/api/auth/change-password", "/api/auth/me"].includes((req.originalUrl || "").split("?")[0])) return res.status(403).json({success:false,code:"PASSWORD_CHANGE_REQUIRED",message:"Change your password first."});
  req.sessionClaims = decoded;
  req.user = { ...user, _id: user.id, department: user.departmentId || null };
  req.impersonatedBy = decoded.imp || null;
  if (req.impersonatedBy && impersonationBlocked(req.method, (req.originalUrl || '').split('?')[0])) {
    return res.status(403).json({ success: false, message: 'This action is not available in support mode.' });
  }
  next();
});
module.exports = { protectPostgres };
