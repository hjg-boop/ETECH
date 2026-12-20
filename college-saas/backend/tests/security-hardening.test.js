const test=require('node:test'), assert=require('node:assert/strict'), jwt=require('jsonwebtoken');
const totp=require('../utils/totp'), box=require('../utils/secretBox');
test('TOTP rejects invalid codes and verifies the current time step',()=>{
 const secret=totp.newSecret(), now=1700000000000, step=Math.floor(now/30000);
 assert.equal(totp.verify(secret,totp.code(secret,step),now),step);
 assert.equal(totp.verify(secret,'abc',now),null);
});
test('encryption rotates keys and rejects tampering',()=>{
 const old=process.env.ENCRYPTION_KEY, id=process.env.ENCRYPTION_KEY_ID, prev=process.env.ENCRYPTION_PREVIOUS_KEYS;
 try {
  process.env.ENCRYPTION_KEY='11'.repeat(32);process.env.ENCRYPTION_KEY_ID='one';
  const v=box.encrypt('test');
  process.env.ENCRYPTION_KEY='22'.repeat(32);process.env.ENCRYPTION_KEY_ID='two';
  process.env.ENCRYPTION_PREVIOUS_KEYS=JSON.stringify({one:'11'.repeat(32)});
  assert.equal(box.decrypt(v),'test');assert.throws(()=>box.decrypt(v.slice(0,-4)+'AAAA'));
 } finally {for(const [k,v] of Object.entries({ENCRYPTION_KEY:old,ENCRYPTION_KEY_ID:id,ENCRYPTION_PREVIOUS_KEYS:prev})) if(v===undefined) delete process.env[k];else process.env[k]=v;}
});
test('session tokens require a version and bind tenant and role',()=>{
 process.env.JWT_SECRET='test-only-key';
 const sign=require('../utils/generateToken');
 assert.throws(()=>sign('user','admin','tenant'));
 const p=jwt.verify(sign('user','admin','tenant',{version:3}),process.env.JWT_SECRET);
 assert.equal(p.ver,3);assert.equal(p.tid,'tenant');assert.equal(p.exp-p.iat,43200);
});
