const crypto = require('crypto');
const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function encode(buf) {
  let bits=0,v=0,out='';
  for(const b of buf){v=(v<<8)|b;bits+=8;while(bits>=5){out+=alphabet[(v>>>(bits-5))&31];bits-=5;}}
  if(bits) out+=alphabet[(v<<(5-bits))&31];
  return out;
}
function decode(s) {
  let bits=0,v=0,out=[];
  for(const c of s.toUpperCase()){const n=alphabet.indexOf(c);if(n<0) throw new Error('Invalid TOTP secret');v=(v<<5)|n;bits+=5;if(bits>=8){out.push((v>>>(bits-8))&255);bits-=8;}}
  return Buffer.from(out);
}
function code(secret,step) {
  const b=Buffer.alloc(8);b.writeBigUInt64BE(BigInt(step));
  const h=crypto.createHmac('sha1',decode(secret)).update(b).digest(), o=h[19]&15;
  return String((h.readUInt32BE(o)&0x7fffffff)%1000000).padStart(6,'0');
}
function verify(secret,value,now=Date.now()) {
  if(typeof value!=='string'||!/^\d{6}$/.test(value)) return null;
  const step=Math.floor(now/30000);
  for(const n of [step,step-1,step+1]) if(crypto.timingSafeEqual(Buffer.from(code(secret,n)),Buffer.from(value))) return n;
  return null;
}
module.exports={newSecret:()=>encode(crypto.randomBytes(20)),code,verify};
