const test=require('node:test'), assert=require('node:assert/strict'), {EventEmitter}=require('node:events');
const {createLimiter}=require('../middleware/rateLimit');
test('failed attempts lock account and IP while successful logins release their count',async()=>{
 const limit=createLimiter({windowMs:60000,max:2,keyFn:r=>r.account,countFailuresOnly:true});
 async function hit(account,ip,status) {
  const res=new EventEmitter();res.statusCode=200;res.set=()=>res;
  res.status=n=>{res.statusCode=n;return res;};res.json=()=>{res.emit('finish');};
  let allowed=false;
  await limit({account,ip,baseUrl:'/test-rate-limit',route:{path:'/login'}},res,()=>{allowed=true;res.statusCode=status;res.emit('finish');});
  return {allowed,status:res.statusCode};
 }
 assert.equal((await hit('a','ip1',200)).allowed,true);
 assert.equal((await hit('a','ip1',401)).allowed,true);
 assert.equal((await hit('a','ip2',401)).allowed,true);
 assert.equal((await hit('a','ip3',401)).status,429);
 assert.equal((await hit('b','ip1',401)).allowed,true);
 assert.equal((await hit('c','ip1',401)).status,429);
});
