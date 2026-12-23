const crypto = require('node:crypto');
const wrap = require('express-async-handler');
const prisma = require('./db/prisma');
const { newId } = require('./db/id');
const { audit } = require('../modules/data/services/audit');
const { sendEmail } = require('./messaging');

const day = 86400000;
const hash = value => crypto.createHash('sha256').update(String(value).trim().toLowerCase()).digest('hex');
const bucket = (scope, flow, kind, value) => hash(JSON.stringify([scope, flow, kind, hash(value)]));
const threshold = () => Math.max(1, Math.min(100, Number(process.env.AUTH_FAILURE_LIMIT) || 5));
function advance(previous, now, limit) {
  const current = previous && previous.expiresAt > now ? previous : { attempts: 0, level: 0 };
  if (current.lockedUntil > now) return current;
  const attempts = current.attempts + 1;
  if (attempts < limit) return { attempts, level: current.level, expiresAt: new Date(+now + (current.level ? day : 900000)), lockedUntil: null };
  const level = Math.min(current.level + 1, 8);
  return { attempts: 0, level, expiresAt: new Date(+now + 2 * day), lockedUntil: new Date(+now + Math.min(day, 60000 * 2 ** (level - 1))) };
}
function enforceMfa(tenant, now = Date.now()) {
  return Boolean(tenant.adminMfaRequired && (!tenant.adminMfaEnforceAt || +new Date(tenant.adminMfaEnforceAt) <= now));
}
async function subject(req, flow, platform) {
  if (req.user) return { id: req.user.id, email: req.user.email };
  if (flow === 'totp') {
    try {
      const p = require('./mfa').decode(req.body.challenge, platform);
      if (!platform && p.tid !== req.tenant._id) return {};
      return (platform ? prisma.platformAdmin : prisma.user).findFirst({where:platform ? {id:p.id} : {tenantId:p.tid,id:p.id},select:{id:true,email:true}});
    } catch { return {}; }
  }
  const key = String(req.body?.identifier || req.body?.email || '').trim();
  if (platform) return prisma.platformAdmin.findUnique({where:{email:key.toLowerCase()},select:{id:true,email:true}});
  const tenantId = req.tenant._id;
  if (flow === 'reset-link') return prisma.user.findFirst({where:{tenantId,resetTokenHash:require('../utils/emailVerification').hashToken(req.params.token)},select:{id:true,email:true}});
  if (key.includes('@')) return prisma.user.findFirst({where:{tenantId,email:key.toLowerCase()},select:{id:true,email:true}});
  if (/^[+\d\s-]+$/.test(key)) {
    const phone = require('../utils/phone').normalizePhone(key);
    if (phone) return prisma.user.findFirst({where:{tenantId,role:'parent',phone},select:{id:true,email:true}});
  }
  const student = await prisma.student.findFirst({where:{tenantId,rollNumber:key.toUpperCase()},select:{user:{select:{id:true,email:true}}}});
  return student?.user;
}
// Serialize each pair of counters in a stable order across API replicas.
async function record(scope, keys, limit) {
  return prisma.$transaction(async tx => {
    const now = new Date(), locked = [];
    for (const key of [...keys].sort()) {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
      const where = { scope_key: { scope, key } };
      const prior = await tx.loginAttempt.findUnique({where});
      const state = advance(prior, now, limit);
      if (state === prior) continue;
      await tx.loginAttempt.upsert({where,create:{scope,key,...state},update:state});
      if (state.lockedUntil) locked.push(key);
    }
    return locked;
  });
}
async function log(scope, action, flow) {
  if (scope === 'platform') return prisma.platformAudit.create({data:{id:newId(),admin:'account-security',action,detail:{flow}}});
  return audit(null, scope, {module:'auth',action,meta:{flow}});
}
function guard(flow, handler, platform = false) {
  return wrap(async (req,res,next) => {
    const scope = platform ? 'platform' : String(req.tenant._id);
    const user = await subject(req, flow, platform);
    const identifier = user?.id || req.body?.identifier || req.body?.email || 'unidentified';
    const account = bucket(scope,flow,'account',identifier);
    const keys = [account,bucket(scope,flow,'ip',req.ip)];
    const lock = await prisma.loginAttempt.findFirst({where:{scope,key:{in:keys},lockedUntil:{gt:new Date()}},orderBy:{lockedUntil:'desc'}});
    if (lock) {
      res.set('Retry-After',String(Math.ceil((lock.lockedUntil-Date.now())/1000)));
      return res.status(429).json({success:false,message:'Too many attempts. Try again later.'});
    }
    async function count() {
      const locked = await record(scope,keys,threshold());
      if (locked.length) await log(scope,'Temporary authentication lockout',flow);
      if (locked.includes(account) && user?.email) {
        // Keep provider latency and availability outside the credential response.
        void sendEmail({to:user.email,subject:'Temporary sign-in protection',text:'Too many attempts were made. Try later or contact your administrator.',event:'account-lockout'}).catch(()=>{});
      }
    }
    if (flow === 'reset-request') await count();
    return handler(req,res,async error => {
      try {
        if (flow !== 'reset-request' && error && [400,401].includes(error.statusCode)) await count();
        next(error);
      } catch (err) { next(err); }
    });
  });
}
async function unlock(scope, userId, ip) {
  const flows = ['password','reset-link','reset-request','otp','totp'];
  const keys = flows.flatMap(flow => [bucket(scope,flow,'account',userId),...(ip?[bucket(scope,flow,'ip',ip)]:[])]);
  await prisma.loginAttempt.deleteMany({where:{scope,key:{in:keys}}});
  await log(scope,'Administrator cleared authentication lockout','unlock');
}
module.exports = {guard, unlock, advance, enforceMfa, bucket, record};
