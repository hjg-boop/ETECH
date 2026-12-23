'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
test('Cashfree and PayU signed callbacks settle fee, application and wallet exactly once across two colleges',async t=>{
 assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES,'YES');
 process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');process.env.CANTEEN_ALLOW_TEST_PAYMENTS='true';process.env.ENABLE_ALTERNATIVE_PAYMENT_GATEWAYS='true';process.env.PUBLIC_API_URL='https://example.invalid';
 const db=require('../../services/db/prisma'),app=require('../../server'),{newId}=require('../../services/db/id'),{encrypt}=require('../../utils/secretBox'),g=require('../../services/paymentGateway'),sign=require('../../utils/generateToken'),w=require('../../modules/canteen/services/canteenWallet');
 const mockOrders=new Map(),fixtures=[];
 for(const provider of ['cashfree','payu']){
  const id=newId(),slug='gateway-'+id;await db.tenant.create({data:{id,slug,name:'Synthetic',status:'active',plan:'enterprise'}});
  const user=await db.user.create({data:{id:newId(),tenantId:id,name:'Student',email:'x@example.invalid',phone:'9876543210',role:'student',password:'unusable'}});
  const admin=await db.user.create({data:{id:newId(),tenantId:id,name:'Admin',email:'a@example.invalid',role:'admin',password:'unusable'}});
  const department=await db.department.create({data:{id:newId(),tenantId:id,name:'CSE',code:'CSE'}});
  const branch=await db.branch.create({data:{id:newId(),tenantId:id,name:'CSE',code:'CSE',departmentId:department.id}});
  const student=await db.student.create({data:{id:newId(),tenantId:id,userId:user.id,rollNumber:'26CSE001',branchId:branch.id,year:1,semester:1}});
  const acct=await db.studentFeeAccount.create({data:{id:newId(),tenantId:id,studentId:student.id,academicYear:'2026-27',totalAmount:'10.25'}});
  const head=await db.feeAccountHead.create({data:{id:newId(),tenantId:id,accountId:acct.id,category:'college',label:'Tuition',amount:'10.25'}});
  const c={provider,mode:'test',keyId:'test-key-'+id,keySecret:'synthetic-'+id};
  await db.paymentGateway.create({data:{id:newId(),tenantId:id,provider,mode:'test',keyId:c.keyId,keySecretEnc:encrypt(c.keySecret),enabled:true}});
  const fields=g.orderFields(c),fee=await db.onlineOrder.create({data:{id:newId(),tenantId:id,studentId:student.id,accountId:acct.id,headId:head.id,headLabel:'Tuition',amount:'10.25',razorpayOrderId:newId(),paidById:user.id,...fields}});
  const application=await db.admissionEnquiry.create({data:{id:newId(),tenantId:id,name:'Applicant',phone:'9876543210',applicationFeeAmount:'10.25',applicationFeeStatus:'pending'}});
  const adm=await db.admissionPayment.create({data:{id:newId(),tenantId:id,applicationId:application.id,amount:'10.25',razorpayOrderId:newId(),...fields}});
  const wallet=await w.ensureWallet(db,id,student.id);await db.canteenSettings.create({data:{tenantId:id,walletEnabled:true}});
  const top=await db.canteenTopup.create({data:{id:newId(),tenantId:id,walletId:wallet.id,requestKey:'mock-order-123456',amountPaise:1025,providerOrderId:newId(),createdById:user.id,status:'created',...fields}});
  const orders=[{id:fee.razorpayOrderId,kind:'fee'},{id:adm.razorpayOrderId,kind:'admission'},{id:top.providerOrderId,kind:'canteen'}].map(o=>({...o,paymentId:String(100000+mockOrders.size)+newId().slice(0,6)}));
  for(const o of orders)mockOrders.set(o.id,{...o,c});
  fixtures.push({id,slug,user,admin,c,orders,fee,adm,top,wallet});
 }
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));const realFetch=global.fetch;
 t.after(async()=>{global.fetch=realFetch;await new Promise(r=>server.close(r));await db.$disconnect();});
 global.fetch=async(url,opts)=>{
  const u=new URL(url);
  if(u.hostname==='sandbox.cashfree.com'){
   const order=mockOrders.get(u.pathname.split('/')[3]);
   assert.ok(order);assert.equal(opts.headers['x-client-id'],order.c.keyId);assert.equal(opts.headers['x-client-secret'],order.c.keySecret);
   return {ok:true,json:async()=>[{order_id:order.id,cf_payment_id:order.paymentId,payment_currency:'INR',payment_status:'SUCCESS',payment_amount:10.25,payment_group:'upi'}]};
  }
  if(u.hostname==='test.payu.in'){
   const id=opts.body.get('var1'),order=mockOrders.get(id);assert.ok(order);assert.equal(opts.body.get('key'),order.c.keyId);
   return {ok:true,json:async()=>({transaction_details:{[id]:{txnid:id,mihpayid:order.paymentId,status:'success',unmappedstatus:'captured',transaction_amount:'10.25',mode:'UPI'}}})};
  }
  return realFetch(url,opts);
 };
 const base='http://127.0.0.1:'+server.address().port+'/api';
 function signed(x,o){
  if(x.c.provider==='cashfree'){
   const raw=JSON.stringify({type:'PAYMENT_SUCCESS_WEBHOOK',data:{order:{order_id:o.id},payment:{cf_payment_id:o.paymentId,payment_status:'SUCCESS'}}}),stamp=String(Date.now());
   return {headers:{'Content-Type':'application/json','x-webhook-timestamp':stamp,'x-webhook-signature':crypto.createHmac('sha256',x.c.keySecret).update(stamp).update(raw).digest('base64')},body:raw};
  }
  const fields={key:x.c.keyId,txnid:o.id,status:'success',mihpayid:o.paymentId,amount:'10.25',firstname:'Student',email:'x@example.invalid',productinfo:'Campus fee'};
  fields.hash=crypto.createHash('sha512').update([x.c.keySecret,'success',...Array(10).fill(''),fields.email,fields.firstname,fields.productinfo,fields.amount,fields.txnid,fields.key].join('|')).digest('hex');
  return {headers:{'Content-Type':'application/x-www-form-urlencoded','Origin':'https://test.payu.in'},body:new URLSearchParams(fields)};
 }
 async function hook(x,o,dest=x){return realFetch(base+(o.kind==='canteen'?'/canteen-webhooks/':'/online-fees/webhook/')+dest.id,{method:'POST',...signed(x,o)});}
 for(const [i,x] of fixtures.entries()){
  const foreign=fixtures[1-i];
  for(const o of x.orders){
   assert.equal((await hook(x,o,foreign)).status,400);
   const first=await hook(x,o);assert.equal(first.status,200,await first.text());
   const replay=await hook(x,o);assert.equal(replay.status,200,await replay.text());
  }
  const token=sign(x.user.id,'student',x.id,{version:0});
  const foreignCheck=await realFetch(base+'/online-fees/verify',{method:'POST',headers:{'X-Tenant':x.slug,Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({razorpay_order_id:foreign.fee.razorpayOrderId})});
  assert.equal(foreignCheck.status,404);
  assert.equal((await db.onlineOrder.findUnique({where:{id:x.fee.id}})).status,'paid');
  assert.equal(await db.payment.count({where:{tenantId:x.id}}),1);
  assert.equal((await db.admissionPayment.findUnique({where:{id:x.adm.id}})).status,'paid');
  assert.equal(await db.walletTransaction.count({where:{tenantId:x.id,idempotencyKey:'topup:'+x.top.id}}),1);
  assert.equal((await db.wallet.findUnique({where:{id:x.wallet.id}})).balancePaise,1025);
 }
});
