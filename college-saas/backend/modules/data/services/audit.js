'use strict';
const prisma = require('../../../services/db/prisma');
const { newId } = require('../../../services/db/id');

// Never throws: an audit failure must not undo a payment that already committed.
async function audit(req, tenantId, entry, client = prisma) {
  try {
    const u = req && req.user;
    await client.auditLog.create({ data: {
      id: newId(), tenantId, userId: u ? String(u.id || u._id) : null, userName: u ? u.name : null, role: u ? u.role : null,
      action: String(entry.action).slice(0, 200), module: entry.module || 'fees',
      entityType: entry.entityType || null, entityId: entry.entityId || null, meta: entry.meta || undefined,
      ip: req && req.ip ? String(req.ip) : null,
    } });
  } catch (err) { console.error(JSON.stringify({event:'audit_write_failed'})); }
}
module.exports = { audit };
