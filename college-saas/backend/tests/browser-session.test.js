const test = require('node:test');
const assert = require('node:assert/strict');
const s = require('../middleware/browserSession');
const {advance,enforceMfa} = require('../services/loginDefense');
test('host-only secure cookies isolate tenants, origins and login realms',()=>{
  const env = process.env.NODE_ENV;
  process.env.NODE_ENV='production';
  try {
    const req = {headers:{origin:'https://portal.example','x-tenant':'one'}};
    assert.match(s.name(req,'college'),/^__Host-/);
    assert.deepEqual(s.options(),{httpOnly:true,secure:true,path:'/',sameSite:'lax'});
    const key=s.name(req,'college');
    assert.notEqual(key,s.name(req,'platform'));
    req.headers['x-tenant']='two';assert.notEqual(key,s.name(req,'college'));
    req.headers.origin='https://other.example';assert.notEqual(key,s.name(req,'college'));
  } finally { if(env===undefined) delete process.env.NODE_ENV;else process.env.NODE_ENV=env; }
});
test('state changes with ambient credentials require the matching CSRF token',()=>{
  const nonce='a'.repeat(64);
  const req={headers:{origin:'https://app.example'},cookies:{},method:'POST',get(k){return this.headers[k];}};
  req.cookies[s.name(req,'csrf')]=nonce;
  let passed=false, status;
  const res={status(n){status=n;return this;},json(){}};
  s.protectWrites(req,res,()=>{passed=true;});assert.equal(status,403);
  req.headers['x-csrf-token']='b'.repeat(64);
  s.protectWrites(req,res,()=>{passed=true;});assert.equal(passed,false);
  req.headers['x-csrf-token']=nonce;
  s.protectWrites(req,res,()=>{passed=true;});assert.equal(passed,true);
});
test('lockouts back off, expire and do not extend when already locked',()=>{
  const now=new Date(100000), first=advance(null,now,2);
  const lock=advance(first,now,2);assert.equal(+lock.lockedUntil,+now+60000);
  assert.equal(advance(lock,now,2),lock);
  const later=new Date(+lock.lockedUntil+1);
  assert.equal(+advance(advance(lock,later,2),later,2).lockedUntil,+later+120000);
  assert.equal(advance(lock,new Date(+now+3*86400000),2).level,0);
});
test('MFA policy retains immediate enforcement on historical rows and honors grace',()=>{
  assert.equal(enforceMfa({adminMfaRequired:true}),true);
  assert.equal(enforceMfa({adminMfaRequired:true,adminMfaEnforceAt:new Date(30)},29),false);
  assert.equal(enforceMfa({adminMfaRequired:true,adminMfaEnforceAt:new Date(30)},30),true);
});
