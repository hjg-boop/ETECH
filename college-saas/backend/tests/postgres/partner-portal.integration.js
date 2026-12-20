'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
test('resellers can onboard and manage their own colleges only; every platform operator action is denied',async t=>{
 assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES,'YES');
 process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');process.env.PLATFORM_JWT_SECRET=crypto.randomBytes(32).toString('hex');process.env.NODE_ENV='test';
 const db=require('../../services/db/prisma'),app=require('../../server'),{newId}=require('../../services/db/id'),{signPlatformToken}=require('../../middleware/platformAuth');
 const ids=[];
 for(const role of ['operator','partner-a','partner-b']){
  ids.push(await db.platformAdmin.create({data:{id:newId(),name:role,email:role+'-'+newId()+'@example.invalid',password:'unusable',isPartner:role!=='operator',mfaEnabled:true}}));
 }
 const [op,a,b]=ids,server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect();});
 async function request(user,path,body,method=body?'POST':'GET'){
  const headers={'Content-Type':'application/json'};if(user)headers.Authorization='Bearer '+signPlatformToken(user.id,user.tokenVersion);
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{method,headers,body:body?JSON.stringify(body):undefined});return {status:r.status,data:await r.json()};
 }
 for(const path of ['/platform/stats','/platform/tenants','/platform/audit','/platform/support','/platform/leads','/platform/messaging-config','/platform/partners'])assert.equal((await request(a,path)).status,403,path);
 const invite=await request(a,'/platform/partner/invites',{});assert.equal(invite.status,201,JSON.stringify(invite.data));
 const code=invite.data.data.code;
 assert.equal(await db.partnerInvite.count({where:{partnerId:a.id,codeHash:code}}),0);
 const prefix='part-'+newId().slice(0,10),signup={collegeName:'Synthetic partner college',slug:prefix,adminName:'College owner',email:prefix+'@example.invalid',password:crypto.randomBytes(16).toString('hex'),acceptTerms:true,partnerCode:code};
 const created=await request(null,'/tenants/signup',signup);assert.equal(created.status,201,JSON.stringify(created.data));
 const row=await db.tenant.findUnique({where:{slug:prefix}});assert.equal(row.partnerId,a.id);
 assert.equal((await request(null,'/tenants/signup',{...signup,slug:prefix+'b'})).status,400);
 const own=await request(a,'/platform/partner/colleges');assert.equal(own.status,200);assert.equal(own.data.data.length,1);assert.equal(own.data.data[0].id,row.id);
 const foreign=await request(b,'/platform/partner/colleges');assert.equal(foreign.data.data.length,0);
 assert.equal((await request(b,'/platform/partner/colleges/'+row.id,{notes:'attack'},'PATCH')).status,404);
 assert.equal((await request(a,'/platform/partner/colleges/'+row.id,{notes:'Setup complete',plan:'enterprise',status:'active'},'PATCH')).status,200);
 const saved=await db.tenant.findUnique({where:{id:row.id}});assert.equal(saved.partnerNotes,'Setup complete');assert.equal(saved.status,'trialing');
 assert.equal((await request(a,'/platform/tenants/'+row.id,{status:'active'},'PATCH')).status,403);
 assert.equal((await request(op,'/platform/partners/'+a.id,{disabled:true},'PATCH')).status,200);
 assert.equal((await request(a,'/platform/partner/colleges')).status,401);
 assert.equal((await request(op,'/platform/partners')).status,200);
});
