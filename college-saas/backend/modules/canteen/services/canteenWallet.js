'use strict';
const crypto=require('crypto');
const prisma=require('../../../services/db/prisma');
const {newId}=require('../../../services/db/id');
const {fail,serializable}=require('../../operations/services/operations');
const MAX=1000000000;
const digest=x=>crypto.createHash('sha256').update(JSON.stringify(x)).digest('hex');
function key(value) {
 if(typeof value!=='string'||!/^[A-Za-z0-9_-]{16,100}$/.test(value)) throw fail(400,'A unique request key of 16–100 characters is required');
 return value;
}
function paise(value,{zero=false,max=MAX}={}) {
 if(!Number.isSafeInteger(value)||value<(zero?0:1)||value>max) throw fail(400,'Enter a valid integer amount in paise');
 return value;
}
async function settings(db,tenantId) {
 return await db.canteenSettings.findUnique({where:{tenantId}}) || {
  tenantId,walletEnabled:false,minTopupPaise:1000,maxTopupPaise:500000,maxDailyPaise:100000,
  lowBalancePaise:10000,staffDeductionEnabled:false,alertsEnabled:false
 };
}
async function studentFor(db,tenantId,user,studentId) {
 let where={tenantId,studentStatus:'active'};
 if(user.role==='student') where.userId=user.id;
 else if(user.role==='parent') {
  if(!/^[a-f0-9]{24}$/i.test(String(studentId||''))) throw fail(403,'Choose a linked child');
  const link=await db.parentChild.findUnique({where:{tenantId_parentId_studentId:{tenantId,parentId:user.id,studentId}}});
  if(!link) throw fail(403,'This child is not linked to your account');
  where.id=studentId;
 } else if(['admin','accountant'].includes(user.role)) {
  if(!/^[a-f0-9]{24}$/i.test(String(studentId||''))) throw fail(400,'Choose a student');
  where.id=studentId;
 } else throw fail(403,'Wallet access denied');
 const student=await db.student.findFirst({where});
 if(!student) throw fail(404,'Active student not found');
 return student;
}
async function ensureWallet(db,tenantId,studentId) {
 const cfg=await settings(db,tenantId);
 return db.wallet.upsert({where:{tenantId_studentId:{tenantId,studentId}},update:{},
  create:{id:newId(),tenantId,studentId,lowBalancePaise:cfg.lowBalancePaise}});
}
async function auditTx(db,tenantId,userId,action,entityId) {
 await db.auditLog.create({data:{id:newId(),tenantId,userId:userId||null,module:'canteen',action,entityType:'Canteen',entityId}});
}
async function ledger(db,{tenantId,walletId,type,amountPaise,idempotencyKey,reference,orderId,createdById,note}) {
 const old=await db.walletTransaction.findUnique({where:{tenantId_idempotencyKey:{tenantId,idempotencyKey}}});
 if(old) {
  if(old.walletId!==walletId||old.type!==type||old.amountPaise!==amountPaise||old.reference!==reference)
   throw fail(409,'Request key was used for a different operation');
  return old;
 }
 const wallet=await db.wallet.findUnique({where:{tenantId_id:{tenantId,id:walletId}}});
 if(!wallet||(type==='purchase'&&wallet.status!=='active')) throw fail(409,'Wallet is unavailable');
 const next=wallet.balancePaise+amountPaise;
 if(next<0||next>MAX) throw fail(409,'Insufficient balance or wallet limit exceeded');
 // Database trigger locks the wallet and applies the signed amount atomically.
 return db.walletTransaction.create({data:{id:newId(),tenantId,walletId,type,amountPaise,
  balanceAfterPaise:0,idempotencyKey,reference,orderId,createdById,note}});
}
function dayBounds(now=new Date()) {
 const local=new Date(now.getTime()+330*60000);
 const start=Date.UTC(local.getUTCFullYear(),local.getUTCMonth(),local.getUTCDate())-330*60000;
 return [new Date(start),new Date(start+86400000)];
}
function normalizeItems(items) {
 if(!Array.isArray(items)||!items.length||items.length>30) throw fail(400,'Choose 1–30 items');
 const map=new Map();
 for(const row of items) {
  if(!row||!/^[a-f0-9]{24}$/i.test(String(row.productId||''))||!Number.isInteger(row.quantity)||row.quantity<1||row.quantity>100)
   throw fail(400,'Invalid item or quantity');
  const id=String(row.productId);map.set(id,(map.get(id)||0)+row.quantity);
  if(map.get(id)>100) throw fail(400,'Maximum quantity per item is 100');
 }
 return [...map].sort(([a],[b])=>a.localeCompare(b));
}
async function enqueue(db,tenantId,studentId,event,dedupeKey) {
 if(!studentId) return;
 const cfg=await settings(db,tenantId);
 if(!cfg.alertsEnabled) return;
 await db.canteenNotification.createMany({data:{id:newId(),tenantId,studentId,event,dedupeKey},skipDuplicates:true});
}
async function placeOrder({tenantId,user,studentId,items,requestKey,paymentMode='wallet',slotId=null,counterSale=false}) {
 const k=key(requestKey), quantities=normalizeItems(items);
 if(!['wallet','counter_cash','counter_upi','staff_deduction'].includes(paymentMode)) throw fail(400,'Invalid payment mode');
 const fingerprint=digest({studentId:studentId||null,quantities,paymentMode,slotId,counterSale,userId:user.id});
 return serializable(async db=>{
  const cfg=await settings(db,tenantId);
  const old=await db.canteenOrder.findUnique({where:{tenantId_requestKey:{tenantId,requestKey:k}}});
  if(old) {if(old.requestHash!==fingerprint) throw fail(409,'Request key was used for a different order');return old;}
  if(paymentMode==='staff_deduction'&&(!cfg.staffDeductionEnabled||!['faculty','hod','accountant','staff'].includes(user.role)||studentId)) throw fail(403,'Staff deduction is disabled');
  if(paymentMode==='wallet'&&!cfg.walletEnabled) throw fail(403,'Canteen wallet is disabled');
  let wallet=null,student=null;
  if(studentId) student=await db.student.findFirst({where:{tenantId,id:studentId,studentStatus:'active'},select:{id:true}});
  if(studentId&&!student) throw fail(404,'Active student not found');
  if(paymentMode==='wallet') {
   if(!student) throw fail(400,'Student required');
   wallet=await ensureWallet(db,tenantId,student.id);
   if(wallet.status!=='active') throw fail(409,'Wallet is disabled');
  }
  if(slotId) {
   const slot=await db.canteenSlot.findFirst({where:{tenantId,id:slotId,active:true}});
   if(!slot||slot.endsAt<=new Date()) throw fail(409,'Slot unavailable');
   const used=await db.canteenOrder.count({where:{tenantId,slotId,status:{notIn:['cancelled','refunded']}}});
   if(used>=slot.capacity) throw fail(409,'Slot is full');
  }
  const products=await db.canteenProduct.findMany({where:{tenantId,id:{in:quantities.map(([id])=>id)},available:true}});
  if(products.length!==quantities.length) throw fail(409,'An item is unavailable');
  const now=new Date(), local=new Date(now.getTime()+330*60000), minutes=local.getUTCHours()*60+local.getUTCMinutes();
  let total=0;const lines=[];
  for(const p of products) {
   const q=quantities.find(([id])=>id===p.id)[1], unit=Number(p.price.mul(100).toFixed(0));
   if(!Number.isSafeInteger(unit)||unit<=0) throw fail(409,'Invalid menu price');
   if(wallet && Array.isArray(wallet.blockedCategories)&&wallet.blockedCategories.includes(p.category)) throw fail(403,'An item category is blocked by parent controls');
   const schedule=Array.isArray(p.schedule)?p.schedule:[];
   if(schedule.length&&!schedule.some(s=>Number.isInteger(s.start)&&Number.isInteger(s.end)&&minutes>=s.start&&minutes<s.end)) throw fail(409,'An item is outside its serving hours');
   total+=unit*q;paise(total);
   lines.push({productId:p.id,name:p.name,unitPaise:unit,quantity:q,linePaise:unit*q,trackedStock:p.stock!==null});
   if(p.stock!==null) {
    const changed=await db.canteenProduct.updateMany({where:{tenantId,id:p.id,available:true,stock:{gte:q}},data:{stock:{decrement:q}}});
    if(!changed.count) throw fail(409,'Insufficient stock');
   }
  }
  if(wallet) {
   const [gte,lt]=dayBounds();
   const spent=await db.walletTransaction.aggregate({where:{tenantId,walletId:wallet.id,type:'purchase',createdAt:{gte,lt}},_sum:{amountPaise:true}});
   const limit=Math.min(cfg.maxDailyPaise,wallet.dailyLimitPaise??MAX,wallet.parentLimitPaise??MAX);
   if(-(spent._sum.amountPaise||0)+total>limit) throw fail(409,'Daily spending limit reached');
  }
  const id=newId(), pickupCode=crypto.randomBytes(4).toString('hex').toUpperCase();
  const order=await db.canteenOrder.create({data:{id,tenantId,studentId:student?.id||null,
   orderNumber:'CAN-'+crypto.randomBytes(8).toString('hex').toUpperCase(),items:lines,
   total:(total/100).toFixed(2),paymentMode,status:counterSale?'collected':'placed',collectedAt:counterSale?now:null,createdById:user.id,
   requestKey:k,requestHash:fingerprint,pickupCode,slotId}});
  if(wallet) {const debit=await ledger(db,{tenantId,walletId:wallet.id,type:'purchase',amountPaise:-total,
   idempotencyKey:'purchase:'+id,reference:id,orderId:id,createdById:user.id});
   if(debit.balanceAfterPaise<=wallet.lowBalancePaise) await enqueue(db,tenantId,student.id,'low_balance','low:'+id);
  }
  return order;
 });
}
const transitions={placed:['accepted','cancelled'],accepted:['preparing','cancelled'],preparing:['ready'],ready:['collected'],collected:[],cancelled:[],refunded:[]};
async function changeStatus({tenantId,user,orderId,status,reason,studentId}) {
 return serializable(async db=>{
  const order=await db.canteenOrder.findFirst({where:{tenantId,id:orderId,...(studentId?{studentId}: {})}});
  if(!order) throw fail(404,'Order not found');
  if(order.status===status) return order;
  if(studentId && !(status==='cancelled'&&['placed','accepted'].includes(order.status))) throw fail(403,'Order cannot be cancelled');
  if(!transitions[order.status]?.includes(status)) throw fail(409,'Invalid order transition');
  if(status==='cancelled') {
   if(!studentId&&(!reason||typeof reason!=='string'||reason.trim().length>200)) throw fail(400,'Cancellation reason required');
   for(const item of Array.isArray(order.items)?order.items:[]) {
    if(item.trackedStock===false||!item.productId||!Number.isInteger(item.quantity)||item.quantity<=0) continue;
    await db.canteenProduct.updateMany({where:{tenantId,id:item.productId,stock:{not:null}},data:{stock:{increment:item.quantity}}});
   }
   if(order.paymentMode==='wallet') {
    const wallet=await db.wallet.findUnique({where:{tenantId_studentId:{tenantId,studentId:order.studentId}}});
    if(!wallet) throw fail(409,'Wallet missing');
    const debit=await db.walletTransaction.findUnique({where:{tenantId_idempotencyKey:{tenantId,idempotencyKey:'purchase:'+order.id}}});
    if(!debit) throw fail(409,'Purchase ledger missing');
    await ledger(db,{tenantId,walletId:wallet.id,type:'refund',amountPaise:-debit.amountPaise,
     idempotencyKey:'cancel:'+order.id,reference:order.id,orderId:order.id,createdById:user.id});
   }
  }
  const result=await db.canteenOrder.update({where:{tenantId_id:{tenantId,id:order.id}},data:{status,
   ...(status==='ready'?{preparedAt:new Date()}:{}),...(status==='collected'?{collectedAt:new Date()}:{}),
   ...(status==='cancelled'?{cancelledAt:new Date(),cancelReason:reason?.trim()||'Student cancellation'}:{})}});
  if(status==='ready') await enqueue(db,tenantId,order.studentId,'order_ready','ready:'+order.id);
  await auditTx(db,tenantId,user.id,'Canteen order '+status,order.id);
  return result;
 });
}
async function refundOrder(tenantId,user,orderId,reason) {
 if(typeof reason!=='string'||!reason.trim()||reason.length>200) throw fail(400,'Refund reason required');
 return serializable(async tx=>{
  const order=await tx.canteenOrder.findFirst({where:{tenantId,id:orderId}});
  if(!order) throw fail(404,'Order not found');
  if(order.status==='refunded') return order;
  if(order.status!=='collected') throw fail(409,'Only collected sales can be refunded');
  if(order.paymentMode==='wallet') {
   const wallet=await tx.wallet.findUnique({where:{tenantId_studentId:{tenantId,studentId:order.studentId}}});
   const debit=await tx.walletTransaction.findUnique({where:{tenantId_idempotencyKey:{tenantId,idempotencyKey:'purchase:'+order.id}}});
   if(!wallet||!debit) throw fail(409,'Purchase ledger missing');
   await ledger(tx,{tenantId,walletId:wallet.id,type:'refund',amountPaise:-debit.amountPaise,
    idempotencyKey:'refund:'+order.id,reference:order.id,orderId:order.id,createdById:user.id,note:reason.trim()});
  }
  const out=await tx.canteenOrder.update({where:{tenantId_id:{tenantId,id:order.id}},
   data:{status:'refunded',cancelReason:reason.trim()}});
  await auditTx(tx,tenantId,user.id,'Canteen sale refunded',order.id);return out;
 });
}
module.exports={refundOrder,MAX,digest,key,paise,settings,studentFor,ensureWallet,auditTx,ledger,dayBounds,normalizeItems,enqueue,placeOrder,changeStatus};
