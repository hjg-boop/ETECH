const {validateEncryptionKey}=require('./secretBox');
function validateSecurityConfig() {
  if(process.env.NODE_ENV!=='production') return;
  const keys=['JWT_SECRET','PLATFORM_JWT_SECRET','UPLOAD_SIGNING_KEY','CARD_SIGNING_KEY'];
  for(const k of keys) if(!process.env[k]||Buffer.byteLength(process.env[k])<32||/^(change|replace|your|example)/i.test(process.env[k])) throw new Error(k+' must be a strong key of at least 32 bytes');
  if(new Set(keys.map(k=>process.env[k])).size!==keys.length) throw new Error('Signing keys must be distinct');
  for(const k of ['DATABASE_URL','ENCRYPTION_KEY','REDIS_URL']) if(!process.env[k]) throw new Error(k+' is required');
  validateEncryptionKey();
}
module.exports={validateSecurityConfig};
