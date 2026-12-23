const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('crypto');
const enabled=Boolean(process.env.CANTEEN_TEST_DATABASE_URL);
test('canteen ledger, isolation, races and webhook replay',{skip:!enabled},async t=>{
 process.env.DATABASE_URL=process.env.CANTEEN_TEST_DATABASE_URL;
 process.env.NODE_ENV='test';process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');
 process.env.CANTEEN_ALLOW_TEST_PAYMENTS='true';
 const db=require('../../services/db/prisma'), app=require('../../server'), w=require('../../modules/canteen/services/canteenWallet');
 const {newId}=require('../../services/db/id'), sign=require('../../utils/generateToken');
 const {encrypt}=require('../../utils/secretBox'), pay=require('../../modules/canteen/services/canteenPayments');
 const tenants=[];
 for(let i=0;i<2;i++) {
  const id=newId(),slug='canteen-test-'+id;
  await db.tenant.create({data:{id,name:'Synthetic college',slug,plan:'enterprise',status:'active'}});
  const users={};
  for(const role of ['admin','accountant','student','parent','staff','faculty','hod']) {
   const u=await db.user.create({data:{id:newId(),tenantId:id,name:'Test '+role,email:role+'@example.invalid',password:'test',role}});
   users[role]=u;
  }
  const dep=await db.department.create({data:{id:newId(),tenantId:id,name:'Test',code:'T'}});
  const branch=await db.branch.create({data:{id:newId(),tenantId:id,departmentId:dep.id,name:'Test',code:'T'}});
  const student=await db.student.create({data:{id:newId(),tenantId:id,userId:users.student.id,branchId:branch.id,rollNumber:'T1',year:1,semester:1}});
  await db.parentChild.create({data:{tenantId:id,parentId:users.parent.id,studentId:student.id}});
  await db.canteenSettings.create({data:{tenantId:id,walletEnabled:true,maxDailyPaise:10000}});
  const product=await db.canteenProduct.create({data:{id:newId(),tenantId:id,name:'Meal',category:'Lunch',price:'30.00',stock:5}});
  const wallet=await w.ensureWallet(db,id,student.id);
  tenants.push({id,slug,users,student,product,wallet});
 }
 const [a,b]=tenants, server=app.listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect();});
 async function api(tenant,role,path,method='GET',body,extraHeaders={}) {
  const u=tenant.users[role],token=sign(u.id,u.role,tenant.id,{version:u.tokenVersion});
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/canteen'+path,{
   method,headers:{'X-Tenant':tenant.slug,Authorization:'Bearer '+token,'Content-Type':'application/json',...extraHeaders},
   ...(body?{body:JSON.stringify(body)}:{})});
  return {status:response.status,data:await response.json()};
 }
 const adjustment={studentId:a.student.id,amountPaise:6000,reason:'Test credit',requestKey:'adjustment-test-0001'};
 assert.equal((await api(a,'admin','/wallet/adjust','POST',adjustment)).status,201);
 assert.equal((await api(a,'admin','/wallet/adjust','POST',adjustment)).status,201);
 assert.equal((await api(b,'admin','/wallet/adjust','POST',adjustment)).status,404);
 assert.equal((await api(b,'parent','/wallet?studentId='+a.student.id)).status,403);
 assert.equal((await api(a,'student','/wallet?studentId='+b.student.id)).data.data.wallet.studentId,a.student.id);
 assert.equal((await api(a,'staff','/wallet?studentId='+a.student.id)).status,403);
 assert.equal((await api(a,'parent','/wallet?studentId='+a.student.id)).status,200);
 assert.equal((await api(a,'staff','/board')).status,403);
 await db.staffWorkspaceGrant.create({data:{tenantId:a.id,userId:a.users.staff.id,workspace:'canteen_staff'}});
 assert.equal((await api(a,'staff','/board')).status,200);
 assert.equal((await api(b,'staff','/board')).status,403);
 const deviceToken=crypto.randomBytes(32).toString('hex'),deviceCode='rfid-'+newId();
 await db.campusDevice.create({data:{id:newId(),tenantId:a.id,deviceCode,name:'Test reader',kind:'rfid',
  tokenHash:crypto.createHash('sha256').update(deviceToken).digest('hex'),createdById:a.users.admin.id}});
 assert.equal((await api(a,'admin','/card-tags','PUT',{studentId:a.student.id,identifier:'TESTTAG1234'})).status,200);
 assert.equal((await api(b,'admin','/card-tags','PUT',{studentId:a.student.id,identifier:'TESTTAG1234'})).status,404);
 const identify={deviceCode,identifier:'TESTTAG1234'},headers={'X-Device-Token':deviceToken};
 assert.equal((await api(a,'staff','/identify','POST',identify)).status,403);
 assert.equal((await api(a,'staff','/identify','POST',identify,headers)).data.data.id,a.student.id);
 assert.equal((await api(b,'admin','/identify','POST',identify,headers)).status,403);
 const body=k=>({items:[{productId:a.product.id,quantity:1,price:1}],requestKey:k});
 const results=await Promise.all(['purchase-race-0001','purchase-race-0002','purchase-race-0003'].map(k=>api(a,'student','/orders','POST',body(k))));
 assert.equal(results.filter(x=>x.status===201).length,2);
 assert.equal(results.filter(x=>x.status===409).length,1);
 const winner=results.find(x=>x.status===201).data.data;
 assert.equal(winner.total,'30');
 assert.equal((await api(b,'student','/orders','POST',body('cross-tenant-0001'))).status,409);
 const before=await db.wallet.findUnique({where:{tenantId_id:{tenantId:a.id,id:a.wallet.id}}});
 assert.equal(before.balancePaise,0);
 const cancel=await Promise.all([1,2].map(()=>api(a,'student','/orders/'+winner.id+'/cancel','POST',{})));
 assert.ok(cancel.every(x=>x.status===200));
 const txs=await db.walletTransaction.findMany({where:{tenantId:a.id,walletId:a.wallet.id}});
 assert.equal(txs.reduce((n,x)=>n+x.amountPaise,0),3000);
 await assert.rejects(()=>db.walletTransaction.update({where:{id:txs[0].id},data:{note:'tamper'}}));
 assert.equal((await api(b,'admin','/reports?from=2026-01-01&to=2026-01-02')).data.data.walletLiabilityPaise,0);
 assert.equal((await api(b,'admin','/orders/'+winner.id+'/refund','POST',{reason:'test'})).status,404);
 // Last stock race with distinct requests, independently funded.
 await db.canteenProduct.update({where:{tenantId_id:{tenantId:a.id,id:a.product.id}},data:{stock:1}});
 const stock=await Promise.all(['stock-race-test-01','stock-race-test-02'].map(k=>api(a,'student','/orders','POST',body(k))));
 assert.equal(stock.filter(x=>x.status===201).length,1);
 assert.equal(stock.filter(x=>x.status===409).length,1);
 const providerOrderId='order_'+newId();
 const topup=await db.canteenTopup.create({data:{id:newId(),tenantId:a.id,walletId:a.wallet.id,requestKey:'topup-replay-test-1',
  amountPaise:2000,providerOrderId,status:'created',createdById:a.users.parent.id,providerMode:'test'}});
 await db.paymentGateway.create({data:{id:newId(),tenantId:a.id,enabled:true,keyId:'rzp_test_test1234',keySecretEnc:encrypt('test-secret'),webhookSecretEnc:encrypt('test-webhook')}});
 const payload={event:'payment.captured',payload:{payment:{entity:{id:'pay_'+newId(),order_id:providerOrderId,amount:2000,currency:'INR',status:'captured'}}}};
 const raw=JSON.stringify(payload),signature=crypto.createHmac('sha256','test-webhook').update(raw).digest('hex');
 const hook=async sig=>fetch('http://127.0.0.1:'+server.address().port+'/api/canteen-webhooks/'+a.id,{
  method:'POST',headers:{'Content-Type':'application/json','X-Razorpay-Signature':sig},body:raw});
 assert.equal((await hook('bad')).status,400);
 const hooks=await Promise.all([hook(signature),hook(signature)]);
 assert.ok(hooks.every(r=>r.status===200));
 assert.equal(await db.walletTransaction.count({where:{tenantId:a.id,idempotencyKey:'topup:'+topup.id}}),1);
 assert.equal((await db.canteenTopup.findFirst({where:{tenantId:a.id,id:topup.id}})).status,'credited');
 assert.equal((await api(b,'admin','/students?search=T1')).data.data[0].id,b.student.id);
 assert.equal((await api(b,'admin','/wallet?studentId='+a.student.id)).status,404);
 assert.equal((await api(a,'parent','/wallet/controls','PUT',{studentId:a.student.id,parentLimitPaise:1000})).status,200);
 await db.canteenProduct.update({where:{tenantId_id:{tenantId:a.id,id:a.product.id}},data:{stock:5}});
 assert.equal((await api(a,'student','/orders','POST',body('parent-limit-test-01'))).status,409);
 assert.equal((await api(a,'parent','/wallet/controls','PUT',{studentId:a.student.id,parentLimitPaise:null,blockedCategories:['Lunch']})).status,200);
 assert.equal((await api(a,'student','/orders','POST',body('blocked-test-00001'))).status,403);
 await api(a,'parent','/wallet/controls','PUT',{studentId:a.student.id,blockedCategories:[]});
 await db.canteenSettings.update({where:{tenantId:a.id},data:{maxDailyPaise:100000}});
 await api(a,'admin','/wallet/adjust','POST',{...adjustment,amountPaise:6000,requestKey:'adjustment-test-0002'});
 const repeat=await Promise.all([1,2].map(()=>api(a,'student','/orders','POST',body('double-submit-test-01'))));
 assert.ok(repeat.every(x=>x.status===201));
 const order=repeat[0].data.data;
 assert.equal(repeat[1].data.data.id,order.id);
 assert.equal((await api(a,'student','/orders','POST',{...body('double-submit-test-01'),items:[{productId:a.product.id,quantity:2}]})).status,409);
 for(const status of ['accepted','preparing','ready','collected']) {
  const r=await api(a,'admin','/orders/'+order.id+'/status','PATCH',{status,pickupCode:order.pickupCode});
  assert.equal(r.status,200);
 }
 const refund=()=>api(a,'admin','/orders/'+order.id+'/refund','POST',{reason:'Test return'});
 assert.equal((await refund()).status,200);assert.equal((await refund()).status,200);
 assert.equal(await db.walletTransaction.count({where:{tenantId:a.id,idempotencyKey:'refund:'+order.id}}),1);
 const razor=require('../../utils/razorpay'),original=razor.callWith;
 try {
  razor.callWith=async()=>({id:'rfnd_'+newId(),status:'pending'});
  const first=await api(a,'accountant','/topups/'+topup.id+'/refund-source','POST',{reason:'Test refund'});
  assert.equal(first.status,200);assert.equal(first.data.data.status,'refund_pending');
  assert.equal((await api(a,'accountant','/topups/'+topup.id+'/refund-source','POST',{reason:'Test refund'})).status,200);
  const saved=await db.canteenTopup.findFirst({where:{tenantId:a.id,id:topup.id}});
  assert.equal(await pay.confirmRefund(a.id,{id:saved.refundId,payment_id:saved.providerPaymentId,amount:2000,status:'processed'}),true);
  assert.equal(await db.walletTransaction.count({where:{tenantId:a.id,idempotencyKey:'source-refund:'+topup.id}}),1);
 } finally {razor.callWith=original;}
 const second=await db.canteenTopup.create({data:{id:newId(),tenantId:a.id,walletId:a.wallet.id,requestKey:'refund-failure-test-01',
  amountPaise:1000,providerOrderId:'order_'+newId(),status:'created',createdById:a.users.parent.id,providerMode:'test'}});
 const paymentId='pay_'+newId();
 await pay.creditCaptured(a.id,{id:paymentId,order_id:second.providerOrderId,amount:1000,currency:'INR',status:'captured'});
 try {
  const refundId='rfnd_'+newId();
  razor.callWith=async(_c,method)=>method==='POST'?{id:refundId,status:'pending'}:
   {items:[{id:refundId,amount:1000,status:'failed'}]};
  assert.equal((await api(a,'accountant','/topups/'+second.id+'/refund-source','POST',{reason:'Test failure'})).status,200);
  assert.equal((await api(a,'accountant','/topups/'+second.id+'/reconcile-refund','POST',{})).data.data.status,'refund_failed');
  assert.equal(await db.walletTransaction.count({where:{tenantId:a.id,idempotencyKey:'source-refund-failed:'+second.id}}),1);
 } finally {razor.callWith=original;}
 const third=await db.canteenTopup.create({data:{id:newId(),tenantId:a.id,walletId:a.wallet.id,requestKey:'dispute-test-0001',
  amountPaise:1000,providerOrderId:'order_'+newId(),status:'created',createdById:a.users.parent.id,providerMode:'test'}});
 const disputedPayment='pay_'+newId();
 await pay.creditCaptured(a.id,{id:disputedPayment,order_id:third.providerOrderId,amount:1000,currency:'INR',status:'captured'});
 assert.equal(await pay.recordDispute(b.id,{payment_id:disputedPayment}),false);
 assert.equal(await pay.recordDispute(a.id,{payment_id:disputedPayment}),true);
 assert.equal((await db.wallet.findUnique({where:{tenantId_id:{tenantId:a.id,id:a.wallet.id}}})).status,'frozen');
 process.env.CANTEEN_ALLOW_TEST_PAYMENTS='false';
 await assert.rejects(()=>pay.creditCaptured(a.id,{id:disputedPayment,order_id:third.providerOrderId,amount:1000,currency:'INR',status:'captured'}),e=>e.statusCode===403);
 const balance=await db.wallet.findUnique({where:{tenantId_id:{tenantId:a.id,id:a.wallet.id}}});
 const sum=await db.walletTransaction.aggregate({where:{tenantId:a.id,walletId:a.wallet.id},_sum:{amountPaise:true}});
 assert.equal(balance.balancePaise,sum._sum.amountPaise);
});
