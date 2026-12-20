// Each frontend origin has separate host-only cookies on the API. A registered
// college domain must never be able to use a session issued to another origin.
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const safe = new Set(['GET','HEAD','OPTIONS']);
function origin(req) {
  return req.headers.origin || (req.headers.host ? req.protocol+'://'+req.headers.host : 'cli');
}
function name(req, kind) {
  const suffix = crypto.createHash('sha256').update(JSON.stringify([origin(req), kind==='college' ? (req.headers['x-tenant'] || req.headers['x-tenant-host'] || '') : ''])).digest('hex').slice(0,24);
  return (process.env.NODE_ENV === 'production' ? '__Host-' : '')+'etech_'+kind+'_'+suffix;
}
function options() {
  const crossSite = process.env.SESSION_SAME_SITE === 'none';
  return {httpOnly:true, secure:crossSite || process.env.NODE_ENV==='production', sameSite:crossSite?'none':'lax',path:'/'};
}
function legacy(req) {
  return !req.headers.origin && !req.headers['sec-fetch-site'] &&
    (process.env.NODE_ENV==='test' || (process.env.NODE_ENV!=='production' && process.env.STAGING_BEARER_AUTH==='true'));
}
function token(req,platform=false) {
  return req.cookies?.[name(req,platform?'platform':'college')] ||
    (legacy(req) && /^Bearer /.test(req.headers.authorization||'') ? req.headers.authorization.slice(7) : null);
}
function issue(req,res,value,platform=false) {
  res.set('Cache-Control','no-store');
  if(legacy(req) && !req.get('x-etech-browser')) return {token:value};
  const expiresAt=jwt.decode(value).exp*1000;
  res.cookie(name(req,platform?'platform':'college'),value,{...options(),expires:new Date(expiresAt)});
  return {expiresAt};
}
function logout(platform) {
  return (req,res)=>{res.clearCookie(name(req,platform?'platform':'college'),options());res.json({success:true});};
}
function csrf(req,res) {
  const cookie=name(req,'csrf');
  const nonce=req.cookies[cookie];
  const value=/^[a-f0-9]{64}$/.test(nonce||'')?nonce:crypto.randomBytes(32).toString('hex');
  res.cookie(cookie,value,options()).set('Cache-Control','no-store').json({csrf:value});
}
function protectWrites(req,res,next) {
  if(safe.has(req.method)) return next();
  if(req.method==='POST'&&/^\/(?:online-fees\/webhook|canteen-webhooks)\/[a-f0-9]{24}$/.test(req.path))return next();
  const sessionCookie=Object.keys(req.cookies||{}).some(k=>k.includes('etech_'));
  const browser=req.headers.origin || req.headers['sec-fetch-site'] || sessionCookie || req.get('x-etech-browser');
  if(!browser) return next(); // provider signatures, devices and other non-browser requests have no ambient credentials
  const a=req.get('x-csrf-token')||'', b=req.cookies[name(req,'csrf')]||'';
  if(!/^[a-f0-9]{64}$/.test(a)||!/^[a-f0-9]{64}$/.test(b)||!crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b)))
    return res.status(403).json({success:false,code:'CSRF',message:'Refresh the page and try again.'});
  next();
}
module.exports={token,issue,csrf,protectWrites,name,logout,options};
