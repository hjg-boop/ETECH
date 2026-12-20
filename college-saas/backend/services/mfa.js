const jwt=require('jsonwebtoken'), crypto=require('crypto'), bcrypt=require('bcryptjs');
const prisma=require('./db/prisma'), box=require('../utils/secretBox'), totp=require('../utils/totp');
const {signPlatformToken}=require('../middleware/platformAuth'), generateToken=require('../utils/generateToken');
const fail=(statusCode,message)=>Object.assign(new Error(message),{statusCode});
const hash=code=>crypto.createHash('sha256').update(code.trim().toUpperCase()).digest('hex');
const secretFor=platform=>platform?process.env.PLATFORM_JWT_SECRET:process.env.JWT_SECRET;
function challenge(user,platform=false) {
  return jwt.sign({scope:'mfa-challenge',id:user.id,tid:platform?undefined:user.tenantId,ver:user.tokenVersion,platform},
    secretFor(platform),{algorithm:'HS256',expiresIn:'5m'});
}
function decode(token,platform) {
  try {const p=jwt.verify(token,secretFor(platform),{algorithms:['HS256']});
    if(p.scope!=='mfa-challenge'||p.platform!==platform||!p.id||(!platform&&!p.tid)) throw Error();
    return p;
  } catch {throw fail(401,'Verification session expired. Sign in again.');}
}
async function load(token,platform) {
  const p=decode(token,platform), model=platform?prisma.platformAdmin:prisma.user;
  const where=platform?{id:p.id,tokenVersion:p.ver,disabled:false}:{id:p.id,tenantId:p.tid,tokenVersion:p.ver,status:'active'};
  const user=await model.findFirst({where});
  if(!user) throw fail(401,'Verification session expired.');
  return {user,model,where,p};
}
async function setup(req,res,platform=false) {
  const {user,model,where}=await load(req.body.challenge,platform);
  if(!platform && user.tenantId!==String(req.tenant?._id)) throw fail(403,"Verification session belongs to another college");
  if(user.mfaEnabled) throw fail(409,'Authenticator already configured');
  const secret=totp.newSecret();
  const result=await model.updateMany({where:{...where,mfaEnabled:false},data:{
    mfaPendingSecretEnc:box.encrypt(secret),mfaPendingExpires:new Date(Date.now()+300000)}});
  if(!result.count) throw fail(409,'Account changed');
  const uri='otpauth://totp/'+encodeURIComponent('Campus Cloud:'+user.email)+'?secret='+secret+'&issuer=Campus%20Cloud';
  res.set('Cache-Control','no-store').json({success:true,data:{secret,uri}});
}
async function verify(req,res,platform=false) {
  const {user,model,where}=await load(req.body.challenge,platform);
  if(!platform && user.tenantId!==String(req.tenant?._id)) throw fail(403,"Verification session belongs to another college");
  const value=String(req.body.code||'').slice(0,100);
  let step=null, recoveryCodes;
  if(!user.mfaEnabled) {
    if(!user.mfaPendingSecretEnc||!user.mfaPendingExpires||user.mfaPendingExpires<new Date()) throw fail(400,'Set up your authenticator first');
    step=totp.verify(box.decrypt(user.mfaPendingSecretEnc),value);
    if(step===null) throw fail(401,'Invalid code');
    recoveryCodes=Array.from({length:8},()=>crypto.randomBytes(8).toString('hex').toUpperCase());
    const result=await model.updateMany({where:{...where,mfaEnabled:false,mfaPendingSecretEnc:user.mfaPendingSecretEnc},data:{
      mfaEnabled:true,mfaSecretEnc:user.mfaPendingSecretEnc,mfaPendingSecretEnc:null,mfaPendingExpires:null,
      mfaLastStep:step,mfaRecoveryHashes:recoveryCodes.map(hash)}});
    if(!result.count) throw fail(401,'Verification already used');
  } else {
    step=totp.verify(box.decrypt(user.mfaSecretEnc),value);
    const recovery=hash(value), isRecovery=user.mfaRecoveryHashes.includes(recovery);
    if((step===null || (user.mfaLastStep!==null && step<=user.mfaLastStep))&&!isRecovery) throw fail(401,'Invalid or previously used code');
    const result=await model.updateMany({where:{...where,mfaEnabled:true,mfaLastStep:user.mfaLastStep,
      mfaRecoveryHashes:{equals:user.mfaRecoveryHashes}},data:isRecovery?
      {mfaRecoveryHashes:user.mfaRecoveryHashes.filter(h=>h!==recovery)}:{mfaLastStep:step}});
    if(!result.count) throw fail(401,'Verification already used');
  }
  const expectedVersion = user.tokenVersion + (user.mfaEnabled ? 0 : 1);
  const fresh=await model.findFirst({where:platform?{id:user.id,tokenVersion:expectedVersion,disabled:false}:{id:user.id,tokenVersion:expectedVersion,tenantId:user.tenantId,status:'active'}});
  if(!fresh) throw fail(401,'Account unavailable');
  const token=platform?signPlatformToken(fresh.id,fresh.tokenVersion):generateToken(fresh.id,fresh.role,fresh.tenantId,{version:fresh.tokenVersion});
  const {id,name,email,role,phone,photo,emailVerified,mustChangePassword}=fresh;
  res.set('Cache-Control','no-store').json({success:true,data:{...require('../middleware/browserSession').issue(req,res,token,platform),user:{id,name,email,role,phone,photo,emailVerified,mustChangePassword,...(platform?{isPartner:fresh.isPartner}:{})},recoveryCodes}});
}
module.exports={challenge,decode,setup,verify};
