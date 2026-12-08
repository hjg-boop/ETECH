'use strict';
const asyncHandler = require('express-async-handler');
const prisma = require('../services/db/prisma');
const { limitsFor, getPlan } = require('../config/plans');
const enforcePostgresLimit = (resource) => asyncHandler(async (req, res, next) => {
  const tenantId = String(req.tenant?._id || '');
  if (!tenantId) return res.status(404).json({ success: false, message: 'College context is missing' });
  const limit = limitsFor(req.tenant)[resource];
  if (limit == null) return next();
  const used = resource === 'students'
    ? await prisma.student.count({ where: { tenantId, studentStatus: 'active' } })
    : await prisma.faculty.count({ where: { tenantId } });
  if (used + 1 > limit) return res.status(402).json({ success: false, code: 'PLAN_LIMIT_REACHED', message: `Your ${getPlan(req.tenant.plan).name} plan allows ${limit} ${resource} (you have ${used}). Upgrade your plan to add more.` });
  next();
});
module.exports = { enforcePostgresLimit };
