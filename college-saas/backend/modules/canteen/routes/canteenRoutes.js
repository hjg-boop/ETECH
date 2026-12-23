'use strict';
const express=require('express'), wrap=require('express-async-handler');
const db=require('../../../services/db/prisma'), {newId}=require('../../../services/db/id');
const {protect}=require('../../../middleware/authMiddleware'), {staffAccess}=require('../../../middleware/staffAccess');
const {requireFeature}=require('../../../middleware/tenantMiddleware');
const {createLimiter}=require('../../../middleware/rateLimit');
const {fail,serializable,reply}=require('../../operations/services/operations');
const w=require('../services/canteenWallet');
const router=express.Router();
const tenant=r=>r.user.tenantId;
const roles=(...allowed)=>(r,s,n)=>allowed.includes(r.user.role)?n():n(fail(403,'Access denied'));
const admin=roles('admin'), finance=roles('admin','accountant'), self=roles('student','parent');
const staff=staffAccess('canteen_staff');
const crypto=require('crypto');
function tagHash(tenantId,value) {
 if(typeof value!=='string'||!/^[A-Za-z0-9:_-]{4,128}$/.test(value.trim())) throw fail(400,'Invalid card tag');
 const secret=process.env.CARD_SIGNING_KEY||(process.env.NODE_ENV!=='production'?process.env.JWT_SECRET:null);
 if(!secret) throw fail(503,'Card signing is unavailable');
 return crypto.createHmac('sha256',secret).update('canteen-rfid:'+tenantId+':'+value.trim().toUpperCase()).digest('hex');
}
async function rfidStudent(req,t) {
 const device=await db.campusDevice.findFirst({where:{tenantId:t,deviceCode:String(req.body.deviceCode||''),kind:'rfid',active:true}});
 const supplied=crypto.createHash('sha256').update(String(req.get('x-device-token')||'')).digest();
 const expected=Buffer.from(device?.tokenHash||'','hex');
 if(!device||supplied.length!==expected.length||!crypto.timingSafeEqual(supplied,expected)) throw fail(403,'Invalid device credentials');
 const tag=await db.canteenCardTag.findUnique({where:{tenantId_tagHash:{tenantId:t,tagHash:tagHash(t,req.body.identifier)}}});
 if(!tag) throw fail(404,'Card not linked');
 const student=await db.student.findFirst({where:{tenantId:t,id:tag.studentId,studentStatus:'active'},
  select:{id:true,user:{select:{name:true,photo:true}}}});
 if(!student) throw fail(404,'Active student not found');
 return student;
}
const noSupport=(r,s,n)=>r.impersonatedBy?n(fail(403,'Canteen actions are unavailable in support mode')):n();
const limit=createLimiter({windowMs:60000,max:30,keyFn:r=>r.user.tenantId+':'+r.user.id});
function page(req) {
 const p=Number(req.query.page||1);if(!Number.isSafeInteger(p)||p<1||p>10000) throw fail(400,'Invalid page');return (p-1)*50;
}
router.use(protect,noSupport,requireFeature('campusTools'),(r,s,n)=>{s.set('Cache-Control','private, no-store');n();});
router.get('/settings',admin,wrap(async(r,s)=>reply(s,'Canteen settings',await w.settings(db,tenant(r)))));
router.put('/settings',admin,wrap(async(r,s)=>{
 const t=tenant(r), b=r.body||{}, data={};
 for(const k of ['walletEnabled','staffDeductionEnabled','alertsEnabled']) if(k in b) {
  if(typeof b[k]!=='boolean') throw fail(400,'Invalid setting');data[k]=b[k];
 }
 for(const k of ['minTopupPaise','maxTopupPaise','maxDailyPaise','lowBalancePaise']) if(k in b)
  data[k]=w.paise(b[k],{zero:k==='lowBalancePaise'});
 const row=await serializable(async tx=>{
  const cfg={...await w.settings(tx,t),...data};
  if(cfg.minTopupPaise>cfg.maxTopupPaise) throw fail(400,'Invalid top-up range');
  const out=await tx.canteenSettings.upsert({where:{tenantId:t},create:{tenantId:t,...data},update:data});
  await w.auditTx(tx,t,r.user.id,'Canteen settings changed',null);return out;
 });reply(s,'Settings saved',row);
}));
router.get('/wallet',roles('student','parent','admin','accountant'),wrap(async(r,s)=>{
 const t=tenant(r), student=await w.studentFor(db,t,r.user,r.query.studentId);
 const wallet=await w.ensureWallet(db,t,student.id), skip=page(r);
 const [transactions,total]=await db.$transaction([
  db.walletTransaction.findMany({where:{tenantId:t,walletId:wallet.id},orderBy:[{createdAt:'desc'},{id:'desc'}],skip,take:50}),
  db.walletTransaction.count({where:{tenantId:t,walletId:wallet.id}})
 ]);reply(s,'Wallet',{wallet,transactions,total,settings:await w.settings(db,t)});
}));
router.get('/children',roles('parent'),wrap(async(r,s)=>{
 const rows=await db.parentChild.findMany({where:{tenantId:tenant(r),parentId:r.user.id},
  select:{student:{select:{id:true,rollNumber:true,studentStatus:true,user:{select:{name:true}}}}}});
 reply(s,'Linked children',rows.map(x=>x.student));
}));
router.get('/students',finance,wrap(async(r,s)=>{
 const q=String(r.query.search||'').trim();
 if(q.length<2||q.length>80) throw fail(400,'Enter 2–80 search characters');
 const rows=await db.student.findMany({where:{tenantId:tenant(r),studentStatus:'active',
  OR:[{rollNumber:{contains:q,mode:'insensitive'}},{user:{name:{contains:q,mode:'insensitive'}}}]},
  select:{id:true,rollNumber:true,user:{select:{name:true}}},orderBy:{rollNumber:'asc'},take:30});
 reply(s,'Students',rows);
}));
router.put('/card-tags',admin,limit,wrap(async(r,s)=>{
 const t=tenant(r),student=await w.studentFor(db,t,r.user,r.body.studentId),hash=tagHash(t,r.body.identifier);
 await serializable(async tx=>{
  await tx.canteenCardTag.upsert({where:{tenantId_studentId:{tenantId:t,studentId:student.id}},
   create:{id:newId(),tenantId:t,studentId:student.id,tagHash:hash},update:{tagHash:hash}});
  await w.auditTx(tx,t,r.user.id,'Canteen RFID tag linked',student.id);
 });reply(s,'Card linked',{linked:true});
}));
router.delete('/card-tags/:studentId',admin,limit,wrap(async(r,s)=>{
 const t=tenant(r);
 await serializable(async tx=>{
  await tx.canteenCardTag.deleteMany({where:{tenantId:t,studentId:r.params.studentId}});
  await w.auditTx(tx,t,r.user.id,'Canteen RFID tag removed',r.params.studentId);
 });reply(s,'Card removed',{removed:true});
}));
router.post('/wallet/adjust',finance,limit,wrap(async(r,s)=>{
 const t=tenant(r), student=await w.studentFor(db,t,r.user,r.body.studentId);
 const amount=r.body.amountPaise;
 if(!Number.isSafeInteger(amount)||!amount||Math.abs(amount)>w.MAX) throw fail(400,'Invalid signed adjustment in paise');
 const reason=typeof r.body.reason==='string'?r.body.reason.trim():'';
 if(!reason||reason.length>200) throw fail(400,'A reason of up to 200 characters is required');
 const k='adjust:'+w.key(r.body.requestKey), reference=w.digest([student.id,amount,reason,r.user.id]);
 const row=await serializable(async tx=>{
  const wallet=await w.ensureWallet(tx,t,student.id);
  const old=await tx.walletTransaction.findUnique({where:{tenantId_idempotencyKey:{tenantId:t,idempotencyKey:k}}});
  const entry=await w.ledger(tx,{tenantId:t,walletId:wallet.id,type:'adjustment',amountPaise:amount,
   idempotencyKey:k,reference,createdById:r.user.id,note:reason});
  if(!old) await w.auditTx(tx,t,r.user.id,'Canteen wallet adjusted',entry.id);return entry;
 });reply(s,'Adjustment recorded',row,201);
}));
router.put('/wallet/controls',roles('parent','admin','accountant'),wrap(async(r,s)=>{
 const t=tenant(r), student=await w.studentFor(db,t,r.user,r.body.studentId);
 const cfg=await w.settings(db,t), b=r.body, data={};
 if('parentLimitPaise' in b) {data.parentLimitPaise=b.parentLimitPaise===null?null:w.paise(b.parentLimitPaise);
  if(data.parentLimitPaise>cfg.maxDailyPaise) throw fail(400,'Limit exceeds college maximum');}
 if('blockedCategories' in b) {
  if(!Array.isArray(b.blockedCategories)||b.blockedCategories.length>50||b.blockedCategories.some(x=>typeof x!=='string'||!x.trim()||x.length>80)) throw fail(400,'Invalid categories');
  data.blockedCategories=b.blockedCategories.map(x=>x.trim());
 }
 if('parentAlerts' in b) {if(typeof b.parentAlerts!=='boolean') throw fail(400,'Invalid alert setting');data.parentAlerts=b.parentAlerts;}
 if(r.user.role!=='parent') {
  if('dailyLimitPaise' in b) data.dailyLimitPaise=b.dailyLimitPaise===null?null:w.paise(b.dailyLimitPaise);
  if('status' in b) {if(!['active','frozen'].includes(b.status)) throw fail(400,'Invalid status');data.status=b.status;}
  if('lowBalancePaise' in b) data.lowBalancePaise=w.paise(b.lowBalancePaise,{zero:true});
 } else if(['dailyLimitPaise','status','lowBalancePaise'].some(k=>k in b)) throw fail(403,'College setting required');
 const row=await serializable(async tx=>{
  const wallet=await w.ensureWallet(tx,t,student.id);
  const out=await tx.wallet.update({where:{tenantId_id:{tenantId:t,id:wallet.id}},data});
  await w.auditTx(tx,t,r.user.id,'Canteen wallet controls changed',wallet.id);return out;
 });reply(s,'Controls saved',row);
}));
const payments=require('../services/canteenPayments');
router.post('/topups',self,limit,wrap(async(r,s)=>reply(s,'Top-up order',await payments.createTopup(
 tenant(r),r.user,r.body.studentId,r.body.amountPaise,r.body.requestKey),201)));
router.post('/topups/verify',self,limit,wrap(async(r,s)=>reply(s,'Payment verified',await payments.verifyClient(tenant(r),r.user,r.body))));
router.post('/topups/:id/refund-source',finance,limit,wrap(async(r,s)=>reply(s,'Refund status',
 await payments.refundSource(tenant(r),r.user,r.params.id,r.body.reason))));
router.post('/topups/:id/reconcile-credit',finance,limit,wrap(async(r,s)=>reply(s,'Top-up reconciled',
 await payments.reconcileCredit(tenant(r),r.user,r.params.id))));
router.post('/topups/:id/reconcile-refund',finance,limit,wrap(async(r,s)=>reply(s,'Refund reconciled',
 await payments.reconcileRefund(tenant(r),r.user,r.params.id))));
router.get('/topups/reconciliation',finance,wrap(async(r,s)=>{
 const t=tenant(r), skip=page(r);
 const [rows,total]=await db.$transaction([db.canteenTopup.findMany({where:{tenantId:t},omit:{checkoutSession:true,gatewayFingerprint:true},orderBy:{createdAt:'desc'},skip,take:50}),
  db.canteenTopup.count({where:{tenantId:t}})]);
 const creds=await payments.credentials(t), razor=require('../../../utils/razorpay');
 const results=[];
 for(const row of rows) {
  const credit=await db.walletTransaction.findUnique({where:{tenantId_idempotencyKey:{tenantId:t,idempotencyKey:'topup:'+row.id}}});
  let providerStatus='unknown';
  if(row.providerOrderId) try {
   const list=await razor.callWith(creds,'GET','/orders/'+row.providerOrderId+'/payments');
   providerStatus=(list.items||[]).map(x=>x.status).join(',')||'no payments';
  } catch {}
  results.push({id:row.id,amountPaise:row.amountPaise,status:row.status,providerStatus,
   credited:Boolean(credit),mismatch:providerStatus.includes('captured')&&!credit||['refund_pending','creation_unknown','disputed','refund_failed'].includes(row.status)});
 }
 reply(s,'Reconciliation', {items:results,total});
}));
router.get('/topups/:id/receipt',roles('student','parent','admin','accountant'),wrap(async(r,s)=>{
 const t=tenant(r), row=await db.canteenTopup.findFirst({where:{tenantId:t,id:r.params.id}});
 if(!row||!['credited','refund_pending','refunded'].includes(row.status)) throw fail(404,'Receipt not found');
 const wallet=await db.wallet.findUnique({where:{tenantId_id:{tenantId:t,id:row.walletId}}});
 const student=await w.studentFor(db,t,r.user,wallet.studentId);
 const [college,user]=await Promise.all([db.tenant.findUnique({where:{id:t}}),db.user.findFirst({where:{tenantId:t,id:student.userId},select:{name:true}})]);
 const {buildReceiptPdf}=require('../../../utils/receiptPdf');
 const pdf=await buildReceiptPdf({college,student:{name:user.name,rollNumber:student.rollNumber,year:student.year,semester:student.semester,section:student.section},
  receipt:{number:'CW-'+row.id,date:row.createdAt,mode:'Razorpay',transactionId:row.providerPaymentId,academicYear:''},
  item:{label:'Canteen wallet top-up',feeAmount:row.amountPaise/100,paid:row.amountPaise/100,balance:0},collectedBy:'Online'});
 s.type('application/pdf').attachment('canteen-topup-'+row.id+'.pdf').send(pdf);
}));
router.get('/menu',(r,s,n)=>['student','parent','admin','accountant'].includes(r.user.role)?n():staff(r,s,n),wrap(async(r,s)=>{
 const t=tenant(r), cfg=await w.settings(db,t);
 // Staff without a canteen grant cannot read management data.
 const manager=['admin','accountant'].includes(r.user.role);
 const items=await db.canteenProduct.findMany({where:{tenantId:t,...(['student','parent'].includes(r.user.role)?{available:true}:{})},orderBy:[{category:'asc'},{name:'asc'}]});
 reply(s,'Menu',{items,settings:cfg});
}));
router.get('/orders',roles('student','parent'),wrap(async(r,s)=>{
 const t=tenant(r), student=await w.studentFor(db,t,r.user,r.query.studentId);
 const rows=await db.canteenOrder.findMany({where:{tenantId:t,studentId:student.id},orderBy:{createdAt:'desc'},skip:page(r),take:50});
 reply(s,'Orders',rows);
}));
router.post('/orders',self,limit,wrap(async(r,s)=>{
 const t=tenant(r), student=await w.studentFor(db,t,r.user,r.body.studentId);
 const cfg=await w.settings(db,t);
 const mode=cfg.walletEnabled?'wallet':'counter_cash';
 let order;
 try {order=await w.placeOrder({tenantId:t,user:r.user,studentId:student.id,items:r.body.items,
  requestKey:r.body.requestKey,paymentMode:mode,slotId:r.body.slotId||null});}
 catch(e) {
  if(e.message==='Daily spending limit reached') {
   const day=w.dayBounds()[0].toISOString().slice(0,10);
   await w.enqueue(db,t,student.id,'limit_reached','limit:'+student.id+':'+day);
  }
  throw e;
 }
 reply(s,'Order placed',order,201);
}));
router.post('/orders/:id/cancel',self,limit,wrap(async(r,s)=>{
 const t=tenant(r), student=await w.studentFor(db,t,r.user,r.body.studentId);
 reply(s,'Order cancelled',await w.changeStatus({tenantId:t,user:r.user,studentId:student.id,orderId:r.params.id,status:'cancelled'}));
}));
router.get('/orders/:id/pickup-qr',self,wrap(async(r,s)=>{
 const t=tenant(r), student=await w.studentFor(db,t,r.user,r.query.studentId);
 const order=await db.canteenOrder.findFirst({where:{tenantId:t,id:r.params.id,studentId:student.id}});
 if(!order?.pickupCode||['cancelled','collected','refunded'].includes(order.status)) throw fail(404,'Pickup code unavailable');
 const qr=await require('qrcode').toDataURL('canteen:'+order.id+':'+order.pickupCode);
 reply(s,'Pickup QR',{qr,code:order.pickupCode});
}));
router.get('/slots',roles('student','parent','admin','accountant','faculty','hod','staff'),wrap(async(r,s)=>{
 const rows=await db.canteenSlot.findMany({where:{tenantId:tenant(r),active:true,endsAt:{gt:new Date()}},orderBy:{startsAt:'asc'}});
 reply(s,'Slots',rows);
}));
router.put('/slots',admin,wrap(async(r,s)=>{
 const b=r.body,t=tenant(r),start=new Date(b.startsAt),end=new Date(b.endsAt);
 if(typeof b.label!=='string'||!b.label.trim()||b.label.length>80||!Number.isFinite(+start)||!Number.isFinite(+end)||end<=start||
 !Number.isInteger(b.capacity)||b.capacity<1||b.capacity>100000) throw fail(400,'Invalid slot');
 const row=await serializable(async tx=>{
  const out=await tx.canteenSlot.create({data:{id:newId(),tenantId:t,label:b.label.trim(),startsAt:start,endsAt:end,capacity:b.capacity}});
  await w.auditTx(tx,t,r.user.id,'Canteen slot created',out.id);return out;
 });reply(s,'Slot created',row,201);
}));
router.patch('/slots/:id',admin,wrap(async(r,s)=>{
 if(typeof r.body.active!=='boolean') throw fail(400,'Invalid slot state');
 const t=tenant(r),row=await serializable(async tx=>{
  const changed=await tx.canteenSlot.updateMany({where:{tenantId:t,id:r.params.id},data:{active:r.body.active}});
  if(!changed.count) throw fail(404,'Slot not found');
  await w.auditTx(tx,t,r.user.id,'Canteen slot changed',r.params.id);
  return tx.canteenSlot.findFirst({where:{tenantId:t,id:r.params.id}});
 });reply(s,'Slot updated',row);
}));
router.get('/board',staff,wrap(async(r,s)=>{
 const rows=await db.canteenOrder.findMany({where:{tenantId:tenant(r),status:{in:['placed','accepted','preparing','ready','collected','completed']}},
  orderBy:{createdAt:'desc'},take:100});
 reply(s,'Live orders',rows.map(({pickupCode,requestHash,requestKey,...row})=>row));
}));
router.patch('/orders/:id/status',staff,limit,wrap(async(r,s)=>{
 const t=tenant(r);
 if(r.body.status==='collected') {
  const row=await db.canteenOrder.findFirst({where:{tenantId:t,id:r.params.id},select:{pickupCode:true}});
  if(!row||!row.pickupCode||String(r.body.pickupCode||'').toUpperCase()!==row.pickupCode) throw fail(403,'Pickup code required');
 }
 reply(s,'Order updated',await w.changeStatus({tenantId:t,user:r.user,orderId:r.params.id,status:r.body.status,reason:r.body.reason}));
}));
router.post('/counter',staff,limit,wrap(async(r,s)=>{
 const t=tenant(r), b=r.body;
 if(!['wallet','counter_cash','counter_upi'].includes(b.paymentMode)) throw fail(400,'Invalid payment mode');
 let student=null;
 if(b.studentId||b.rollNumber||b.deviceCode) {
  let where={tenantId:t,studentStatus:'active'};
  if(b.deviceCode) {
   const matched=await rfidStudent(r,t);where.id=matched.id;
  } else if(b.studentId) {
   if(!require('../../../utils/cardCode').verifyCard('student',String(b.studentId),String(b.cardCode||''))) throw fail(403,'Invalid student card');
   where.id=b.studentId;
  } else where.rollNumber=String(b.rollNumber);
  student=await db.student.findFirst({where,select:{id:true}});
  if(!student) throw fail(404,'Active student not found');
 }
 const order=await w.placeOrder({tenantId:t,user:r.user,studentId:student?.id,items:b.items,requestKey:b.requestKey,
  paymentMode:b.paymentMode,slotId:b.slotId||null,counterSale:true});
 reply(s,'Counter order recorded',order,201);
}));
router.post('/identify',staff,limit,wrap(async(r,s)=>{
 const t=tenant(r),b=r.body;
 if(b.deviceCode) {
  const row=await rfidStudent(r,t);
  return reply(s,'Identity confirmed',{id:row.id,name:row.user.name,photo:row.user.photo?.url||null});
 }
 let where={tenantId:t,studentStatus:'active'};
 if(b.studentId) {
  if(!require('../../../utils/cardCode').verifyCard('student',String(b.studentId),String(b.cardCode||''))) throw fail(403,'Invalid student card');
  where.id=b.studentId;
 } else if(typeof b.rollNumber==='string'&&b.rollNumber.length<=80) where.rollNumber=b.rollNumber;
 else throw fail(400,'Enter a roll number or signed card');
 const row=await db.student.findFirst({where,select:{id:true,user:{select:{name:true,photo:true}}}});
 if(!row) throw fail(404,'Student not found');
 reply(s,'Identity confirmed',{id:row.id,name:row.user.name,photo:row.user.photo?.url||null});
}));
router.get('/my-sales',staff,wrap(async(r,s)=>{
 const t=tenant(r);
 const rows=await db.canteenOrder.findMany({where:{tenantId:t,createdById:r.user.id},orderBy:{createdAt:'desc'},skip:page(r),take:50});
 reply(s,'My sales',rows.map(({pickupCode,requestHash,requestKey,...row})=>row));
}));
function productData(b,partial=false) {
 const data={};
 for(const k of ['name','category']) if(!partial||k in b) {
  if(typeof b[k]!=='string'||!b[k].trim()||b[k].length>100) throw fail(400,'Invalid menu '+k);
  data[k]=b[k].trim();
 }
 if(!partial||'pricePaise' in b) data.price=(w.paise(b.pricePaise,{max:999999999})/100).toFixed(2);
 if('stock' in b) {
  if(b.stock!==null&&(!Number.isSafeInteger(b.stock)||b.stock<0||b.stock>1000000)) throw fail(400,'Invalid stock');
  data.stock=b.stock;
 }
 if('available' in b) {if(typeof b.available!=='boolean') throw fail(400,'Invalid availability');data.available=b.available;}
 if('dietary' in b) {if(!['veg','non_veg','unspecified'].includes(b.dietary)) throw fail(400,'Invalid dietary tag');data.dietary=b.dietary;}
 if('lowStockThreshold' in b) {if(!Number.isInteger(b.lowStockThreshold)||b.lowStockThreshold<0||b.lowStockThreshold>1000000) throw fail(400,'Invalid stock threshold');data.lowStockThreshold=b.lowStockThreshold;}
 if('schedule' in b) {
  if(!Array.isArray(b.schedule)||b.schedule.length>10||b.schedule.some(x=>!Number.isInteger(x.start)||!Number.isInteger(x.end)||x.start<0||x.end>1440||x.end<=x.start)) throw fail(400,'Invalid serving schedule');
  data.schedule=b.schedule;
 }
 return data;
}
router.post('/products',staff,wrap(async(r,s)=>{
 const t=tenant(r),data=productData(r.body);
 const row=await serializable(async tx=>{
  const out=await tx.canteenProduct.create({data:{id:newId(),tenantId:t,...data}});
  await w.auditTx(tx,t,r.user.id,'Canteen menu item created',out.id);return out;
 });reply(s,'Menu item created',row,201);
}));
router.patch('/products/:id',staff,wrap(async(r,s)=>{
 const t=tenant(r),data=productData(r.body,true);
 const row=await serializable(async tx=>{
  const current=await tx.canteenProduct.findFirst({where:{tenantId:t,id:r.params.id}});
  if(!current) throw fail(404,'Menu item not found');
  if('stock' in data&&data.stock!==current.stock) throw fail(400,'Use stock change with a reason');
  const out=await tx.canteenProduct.updateMany({where:{tenantId:t,id:r.params.id},data});
  if(!out.count) throw fail(404,'Menu item not found');
  await w.auditTx(tx,t,r.user.id,'Canteen menu item or price changed',r.params.id);
  return tx.canteenProduct.findFirst({where:{tenantId:t,id:r.params.id}});
 });reply(s,'Menu item updated',row);
}));
router.delete('/products/:id',staff,wrap(async(r,s)=>{
 // Keep historical references and stock audit intact by retiring the item.
 const t=tenant(r);
 const row=await serializable(async tx=>{
  const out=await tx.canteenProduct.updateMany({where:{tenantId:t,id:r.params.id},data:{available:false}});
  if(!out.count) throw fail(404,'Menu item not found');
  await w.auditTx(tx,t,r.user.id,'Canteen menu item retired',r.params.id);return {retired:true};
 });reply(s,'Menu item retired',row);
}));
router.post('/products/:id/image',staff,require('../../../middleware/uploadMiddleware').singleImageUpload('image'),wrap(async(r,s)=>{
 if(!r.file) throw fail(400,'Image required');
 const t=tenant(r),product=await db.canteenProduct.findFirst({where:{tenantId:t,id:r.params.id}});
 if(!product) throw fail(404,'Menu item not found');
 const stored=await require('../../../services/fileStorage').storeFile(r,{buffer:r.file.buffer,originalName:r.file.originalname,mimeType:r.file.mimetype,folder:'canteen-menu'});
 const row=await serializable(async tx=>{
  const out=await tx.canteenProduct.update({where:{tenantId_id:{tenantId:t,id:product.id}},data:{imageUrl:stored.url||stored.fileUrl}});
  await w.auditTx(tx,t,r.user.id,'Canteen menu image changed',product.id);return out;
 });reply(s,'Image saved',row);
}));
router.post('/products/:id/stock-change',staff,limit,wrap(async(r,s)=>{
 const {quantity,reason,requestKey}=r.body,kind=r.body.kind||'adjustment',t=tenant(r);
 if(!Number.isSafeInteger(quantity)||!quantity||Math.abs(quantity)>1000000||typeof reason!=='string'||!reason.trim()||reason.length>200) throw fail(400,'Quantity and reason required');
 if(!['adjustment','wastage'].includes(kind)||(kind==='wastage'&&quantity>=0)) throw fail(400,'Invalid stock change type');
 const k='stock:'+w.digest([t,w.key(requestKey)]);
 const row=await serializable(async tx=>{
  // The audit entry is the idempotency record for stock changes.
  const old=await tx.canteenStockChange.findFirst({where:{tenantId:t,id:k.slice(6,30)}});
  if(old) {if(old.productId!==r.params.id||old.quantity!==quantity||old.reason!==reason||old.kind!==kind) throw fail(409,'Request key already used');return old;}
  const id=k.slice(6,30);
  const changed=await tx.canteenProduct.updateMany({where:{tenantId:t,id:r.params.id,stock:{not:null,gte:Math.max(0,-quantity),lte:1000000-Math.max(0,quantity)}},data:{stock:{increment:quantity}}});
  if(!changed.count) throw fail(409,'Tracked stock unavailable or insufficient');
  const out=await tx.canteenStockChange.create({data:{id,tenantId:t,productId:r.params.id,quantity,kind,reason,createdById:r.user.id}});
  await w.auditTx(tx,t,r.user.id,'Canteen stock changed',out.id);return out;
 });reply(s,'Stock changed',row);
}));
router.post('/staff-purchases',roles('faculty','hod','accountant','staff'),limit,wrap(async(r,s)=>
 reply(s,'Staff purchase recorded',await w.placeOrder({tenantId:tenant(r),user:r.user,items:r.body.items,
 requestKey:r.body.requestKey,paymentMode:'staff_deduction',counterSale:true}),201)));
router.post('/orders/:id/refund',staff,limit,wrap(async(r,s)=>
 reply(s,'Sale refunded',await w.refundOrder(tenant(r),r.user,r.params.id,r.body.reason))));
const reports=require('../services/canteenReports');
router.get('/reports',finance,wrap(async(r,s)=>reply(s,'Sales report',await reports.report(tenant(r),r.query.from,r.query.to))));
router.get('/reports/export',finance,wrap(async(r,s)=>{
 const report=await reports.report(tenant(r),r.query.from,r.query.to),rows=reports.reportRows(report);
 if(r.query.format==='pdf') return s.type('application/pdf').attachment('canteen-report.pdf').send(await reports.pdf(rows));
 if(r.query.format!=='csv') throw fail(400,'Choose csv or pdf');
 s.type('text/csv').attachment('canteen-report.csv').send(rows.map(x=>x.map(reports.csvCell).join(',')).join('\n'));
}));
router.get('/staff-reports',staff,wrap(async(r,s)=>{
 const own=r.user.role==='admin'?undefined:r.user.id;
 reply(s,'Staff sales report',await reports.report(tenant(r),r.query.from,r.query.to,own));
}));
router.post('/settlements',staff,limit,wrap(async(r,s)=>{
 const t=tenant(r),b=r.body,counted=w.paise(b.countedPaise,{zero:true});
 const row=await serializable(async tx=>{
  const expected=await reports.expectedCash(tx,t,r.user.id,b.day);
  const old=await tx.canteenSettlement.findUnique({where:{tenantId_staffId_day:{tenantId:t,staffId:r.user.id,day:b.day}}});
  if(old?.status==='approved') throw fail(409,'Approved settlement is locked');
  if(old&&old.countedPaise===counted&&old.expectedPaise===expected) return old;
  if(old&&(!b.note||typeof b.note!=='string'||b.note.length>200)) throw fail(400,'Reason required to edit settlement');
  const out=old?await tx.canteenSettlement.update({where:{tenantId_id:{tenantId:t,id:old.id}},
   data:{countedPaise:counted,expectedPaise:expected,note:b.note}}):await tx.canteenSettlement.create({data:{
   id:newId(),tenantId:t,staffId:r.user.id,day:b.day,expectedPaise:expected,countedPaise:counted,note:b.note?.slice(0,200)}});
  await w.auditTx(tx,t,r.user.id,'Canteen settlement saved',out.id);return out;
 });reply(s,'Settlement saved',row);
}));
router.get('/settlements',finance,wrap(async(r,s)=>reply(s,'Settlements',await db.canteenSettlement.findMany({
 where:{tenantId:tenant(r)},orderBy:{createdAt:'desc'},skip:page(r),take:50}))));
router.get('/my-settlements',staff,wrap(async(r,s)=>reply(s,'My settlements',await db.canteenSettlement.findMany({
 where:{tenantId:tenant(r),staffId:r.user.id},orderBy:{createdAt:'desc'},skip:page(r),take:50}))));
router.patch('/settlements/:id/approve',finance,wrap(async(r,s)=>{
 const t=tenant(r),row=await serializable(async tx=>{
  const current=await tx.canteenSettlement.findFirst({where:{tenantId:t,id:r.params.id}});
  if(!current) throw fail(404,'Settlement not found');
  if(current.staffId===r.user.id) throw fail(403,'Another accountant must approve this settlement');
  if(current.status==='approved') return current;
  const out=await tx.canteenSettlement.update({where:{tenantId_id:{tenantId:t,id:current.id}},data:{status:'approved',approvedById:r.user.id}});
  await w.auditTx(tx,t,r.user.id,'Canteen settlement approved',out.id);return out;
 });reply(s,'Settlement approved',row);
}));
router.get('/payroll-export',finance,wrap(async(r,s)=>{
 const t=tenant(r),cfg=await w.settings(db,t);
 if(!cfg.staffDeductionEnabled) throw fail(403,'Staff deduction is disabled');
 const date=reports.bounds(r.query.from,r.query.to);
 const rows=await db.canteenOrder.findMany({where:{tenantId:t,paymentMode:'staff_deduction',status:'collected',createdAt:date},
 select:{createdById:true,total:true,orderNumber:true,createdAt:true},take:100001});
 if(rows.length>100000) throw fail(413,'Choose a shorter period');
 const csv=[['staff_id','order','amount_paise','date'],...rows.map(x=>[x.createdById,x.orderNumber,Number(x.total.mul(100).toFixed(0)),reports.localDay(x.createdAt)])];
 s.type('text/csv').attachment('canteen-payroll.csv').send(csv.map(x=>x.map(reports.csvCell).join(',')).join('\n'));
}));
router.get('/staff-menu',roles('faculty','hod','accountant','staff'),wrap(async(r,s)=>{
 const t=tenant(r),cfg=await w.settings(db,t);
 if(!cfg.staffDeductionEnabled) throw fail(403,'Staff deduction is disabled');
 reply(s,'Staff menu',await db.canteenProduct.findMany({where:{tenantId:t,available:true},orderBy:{name:'asc'}}));
}));
module.exports=router;
