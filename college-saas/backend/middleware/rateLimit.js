const crypto=require('crypto');
let clientPromise;
function redis() {
  if(!process.env.REDIS_URL) return null;
  if(!clientPromise) {
    const client=require('redis').createClient({url:process.env.REDIS_URL,socket:{connectTimeout:5000,reconnectStrategy:false}});
    client.on('error',()=>{});
    clientPromise=client.connect().then(()=>client).catch(e=>{clientPromise=null;throw e;});
  }
  return clientPromise;
}
const hits=new Map();
const timer=setInterval(()=>{for(const [k,v] of hits) if(v.reset<=Date.now()) hits.delete(k);},60000);timer.unref();
const digest=k=>crypto.createHash('sha256').update(String(k)).digest('hex');
function createLimiter({windowMs,max,keyFn,message='Too many requests. Please try again later.',countFailuresOnly=false}) {
  // Explicit stable namespace is necessary across instances.
  return async (req,res,next)=>{
    const route=(req.baseUrl||'')+(req.route?.path||req.path||'');
    const prefix='etech:limit:'+digest(route+':'+windowMs+':'+max);
    const keys=[prefix+':ip:'+digest(req.ip||'unknown')];
    if(keyFn) keys.push(prefix+':account:'+digest(keyFn(req)));
    try {
      const pending=redis(), db=pending?await pending:null;
      if(!db && process.env.NODE_ENV==='production') return res.status(503).json({success:false,message:'Rate limiting unavailable'});
      for(const key of keys) {
        let count,ttl;
        if(db) {
          [count,ttl]=await db.eval("local n=redis.call('INCR',KEYS[1]); if n==1 then redis.call('PEXPIRE',KEYS[1],ARGV[1]) end; return {n,redis.call('PTTL',KEYS[1])}",
            {keys:[key],arguments:[String(windowMs)]});
        } else {
          let e=hits.get(key);if(!e||e.reset<=Date.now()){e={count:0,reset:Date.now()+windowMs};hits.set(key,e);}
          count=++e.count;ttl=e.reset-Date.now();
        }
        if(count>max) {res.set('Retry-After',String(Math.max(1,Math.ceil(ttl/1000))));return res.status(429).json({success:false,message});}
      }
      if(countFailuresOnly) res.once('finish',()=>{
        if(res.statusCode>=400) return;
        for(const key of keys) {
          if(db) db.eval("local n=tonumber(redis.call('GET',KEYS[1]) or '0'); if n>0 then redis.call('DECR',KEYS[1]) end; return 1",{keys:[key],arguments:[]}).catch(()=>{});
          else {const entry=hits.get(key); if(entry && entry.count>0) entry.count--;}
        }
      });
      next();
    } catch {res.status(503).json({success:false,message:'Rate limiting unavailable. Try again later.'});}
  };
}
module.exports={createLimiter,redis};
