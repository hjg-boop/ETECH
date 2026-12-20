const crypto = require('crypto');
function parseKey(raw) {
  const key = /^[a-f0-9]{64}$/i.test(raw || '') ? Buffer.from(raw,'hex') : Buffer.from(raw || '', 'base64');
  if (key.length !== 32) throw new Error('ENCRYPTION_KEY must be 32 bytes');
  return key;
}
function getKey() {
  if (process.env.ENCRYPTION_KEY) return parseKey(process.env.ENCRYPTION_KEY);
  if (process.env.NODE_ENV === 'production') throw new Error('ENCRYPTION_KEY is required in production');
  return crypto.createHash('sha256').update('dev-only:' + process.env.JWT_SECRET).digest();
}
function keyId() {
  const id = process.env.ENCRYPTION_KEY_ID || 'current';
  if (!/^[a-zA-Z0-9_-]{1,32}$/.test(id)) throw new Error('Invalid encryption key ID');
  return id;
}
function encrypt(plain) {
  const iv = crypto.randomBytes(12), cipher = crypto.createCipheriv('aes-256-gcm',getKey(),iv);
  const ct = Buffer.concat([cipher.update(String(plain),'utf8'),cipher.final()]);
  return ['v2',keyId(),iv.toString('base64url'),cipher.getAuthTag().toString('base64url'),ct.toString('base64url')].join('.');
}
function decrypt(payload) {
  const parts = String(payload || '').split('.');
  let key, iv, tag, ct;
  if (parts[0] === 'v1') { [,iv,tag,ct] = parts; key = process.env.ENCRYPTION_LEGACY_KEY ? parseKey(process.env.ENCRYPTION_LEGACY_KEY) : getKey(); }
  else if (parts[0] === 'v2') {
    const [,id,i,t,c] = parts; iv=i; tag=t; ct=c;
    if (id === keyId()) key=getKey();
    else {
      const previous=JSON.parse(process.env.ENCRYPTION_PREVIOUS_KEYS || '{}');
      if (!Object.hasOwn(previous,id)) throw new Error('Unknown encryption key ID');
      key=parseKey(previous[id]);
    }
  } else throw new Error('Unreadable secret');
  if (!iv || !tag || ct === undefined) throw new Error('Unreadable secret');
  const d=crypto.createDecipheriv('aes-256-gcm',key,Buffer.from(iv,'base64url'));
  d.setAuthTag(Buffer.from(tag,'base64url'));
  return Buffer.concat([d.update(Buffer.from(ct,'base64url')),d.final()]).toString('utf8');
}
module.exports={encrypt,decrypt,validateEncryptionKey:()=>{getKey();keyId();}};
