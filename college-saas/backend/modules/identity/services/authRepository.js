'use strict';
const { normalizePhone } = require('../../../utils/phone');

/**
 * Tenant-scoped PostgreSQL authentication repository.
 */
function createAuthRepository(prisma, options = {}) {
  if (!prisma?.user || !prisma?.student || !prisma?.faculty) {
    throw new TypeError('A Prisma client with user, student and faculty delegates is required');
  }
  const compare = options.comparePassword || ((plain, hash) => require('bcryptjs').compare(plain, hash));

  function requireTenant(tenantId) {
    if (typeof tenantId !== 'string' || !tenantId.trim()) {
      throw new TypeError('tenantId is required for every authentication query');
    }
    return tenantId.trim();
  }

  async function findByEmail(tenantId, email) {
    const tenant = requireTenant(tenantId);
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized) return null;
    return prisma.user.findFirst({ where: { tenantId: tenant, email: normalized } });
  }

  async function findByParentPhone(tenantId, phone) {
    const tenant = requireTenant(tenantId);
    const normalized = String(phone || '').trim();
    if (!normalized) return null;
    return prisma.user.findFirst({
      where: { tenantId: tenant, role: 'parent', phone: normalized },
    });
  }

  async function findStudentLogin(tenantId, rollNumber) {
    const tenant = requireTenant(tenantId);
    const normalized = String(rollNumber || '').trim().toUpperCase();
    if (!normalized) return null;
    const student = await prisma.student.findFirst({
      where: { tenantId: tenant, rollNumber: normalized },
      include: { user: true, branch: true },
    });
    return student?.user ? { ...student.user, studentProfile: { ...student, user: undefined } } : null;
  }

  async function findProfile(user) {
    if (!user?.tenantId || !user?.id) return null;
    if (user.role === 'student') {
      return prisma.student.findFirst({
        where: { tenantId: user.tenantId, userId: user.id },
        include: { branch: true, _count:require("../../people/services/studentEligibility").allocationCount },
      });
    }
    if (user.role === 'faculty') {
      return prisma.faculty.findFirst({
        where: { tenantId: user.tenantId, userId: user.id },
        include: { department: true },
      });
    }
    return null;
  }

  async function authenticate(tenantId, identifier, password) {
    const tenant = requireTenant(tenantId);
    const raw = String(identifier || '').trim();
    if (!raw || typeof password !== 'string' || !password) return null;

    let user;
    if (raw.includes('@')) user = await findByEmail(tenant, raw);
    else if (/^[+\d\s-]+$/.test(raw) && normalizePhone(raw)) user = await findByParentPhone(tenant, normalizePhone(raw));
    else user = await findStudentLogin(tenant, raw);

    const placeholder = '$2b$10$H4kfqTazQXg2Ip2JZ1vkUe/BWNiPxSJ9/4chGqnk8WxkhDx3uHTBa';
    const valid = await compare(password, user?.password || placeholder);
    if (!user || user.status !== 'active') return null;
    if (!valid) return null;

    const updated = await prisma.user.update({
      where: { tenantId_id: { tenantId: tenant, id: user.id } },
      data: { lastLoginAt: new Date() },
    });
    const profile = await findProfile(updated);
    const { password: _password, resetTokenHash: _resetHash, resetTokenExpires: _resetExpires,
      verifyTokenHash: _verifyHash, verifyTokenExpires: _verifyExpires, ...safeUser } = updated;
    return { user: safeUser, profile };
  }

  return { findByEmail, findByParentPhone, findStudentLogin, findProfile, authenticate };
}

module.exports = { createAuthRepository };
