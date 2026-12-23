'use strict';
const db=require('../../../services/db/prisma'), {newId}=require('../../../services/db/id');
const {fail,serializable}=require('../../operations/services/operations'), w=require('./canteenWallet');
const adapter=require('../../../services/paymentGateway');
const {encrypt,decrypt}=require('../../../utils/secretBox');
async function credentials(tenantId,existing=false) {
 const creds=adapter.fromConfig(await db.paymentGateway.findUnique({where:{tenantId}}),{existing});
 if(!creds)throw fail(503,'College payment gateway is not configured');
 return creds;
}
function requireMode(row,creds){adapter.assertOrder(row,creds);}
function allowTestMode(mode) {
 if(mode==='test'&&process.env.CANTEEN_ALLOW_TEST_PAYMENTS!=='true')
  throw fail(403,'Test top-ups are disabled on this server');
}
async function payerDetails(tenantId,user,student){
 const payer=await db.user.findFirst({where:{tenantId,id:user.id},select:{name:true,email:true,phone:true}});
 return {name:payer?.name,email:payer?.email,phone:payer?.phone||student.parentPhone||student.phone};
}
async function createTopup(tenantId,user,studentId,amount,key) {
 const k=w.key(key);w.paise(amount);
 const student=await w.studentFor(db,tenantId,user,studentId);
 const cfg=await w.settings(db,tenantId);
 if(!cfg.walletEnabled) throw fail(403,'Wallet is disabled');
 if(amount<cfg.minTopupPaise||amount>cfg.maxTopupPaise) throw fail(400,'Amount is outside the college top-up range');
 const creds=await credentials(tenantId);
 const providerMode=adapter.modeOf(creds);
 allowTestMode(providerMode);
 const reserve=async tx=>{
  const wallet=await w.ensureWallet(tx,tenantId,student.id);
  if(wallet.status!=='active') throw fail(409,'Wallet is disabled');
  const old=await tx.canteenTopup.findUnique({where:{tenantId_requestKey:{tenantId,requestKey:k}},omit:{checkoutSession:false}});
  if(old) {
   if(old.walletId!==wallet.id||old.amountPaise!==amount||old.createdById!==user.id) throw fail(409,'Request key already used');
   return {row:old,created:false};
  }
  return {row:await tx.canteenTopup.create({data:{id:newId(),tenantId,walletId:wallet.id,requestKey:k,amountPaise:amount,createdById:user.id,...adapter.orderFields(creds)}}),created:true};
 };
 let result;
 try {result=await serializable(reserve);} catch(e) {
  if(e.code!=='P2002') throw e;
  result=await serializable(reserve);
 }
 let row=result.row;
 if(!result.created) {
  if(!row.providerOrderId) throw fail(409,'Top-up creation is pending reconciliation. Contact the college.');
  requireMode(row,creds);
  const customer=await payerDetails(tenantId,user,student);
  const order={id:row.providerOrderId,paymentSessionId:row.checkoutSession?decrypt(row.checkoutSession):undefined,...(creds.provider==='payu'?{form:adapter.payuForm(creds,{id:row.providerOrderId,amount:row.amountPaise,customer,tenantId,kind:'canteen'})}:{})};
  return {topupId:row.id,...adapter.publicCheckout(creds,order),amount:row.amountPaise,currency:'INR',status:row.status};
 }
 try {
  const order=await adapter.createOrder(creds,{id:row.id,amount,receipt:'cw_'+row.id,notes:{tenantId,topupId:row.id},customer:await payerDetails(tenantId,user,student),tenantId,kind:'canteen'});
  row=await db.canteenTopup.update({where:{tenantId_id:{tenantId,id:row.id}},data:{providerOrderId:order.id,checkoutSession:order.paymentSessionId?encrypt(order.paymentSessionId):null,status:'created'}});
  return {topupId:row.id,...adapter.publicCheckout(creds,order),amount,currency:'INR',status:row.status};
 } catch {
  // The provider may have accepted an order before a timeout. Never create a second order automatically.
  await db.canteenTopup.updateMany({where:{tenantId,id:row.id,status:'creating'},data:{status:'creation_unknown'}});
  throw fail(502,'Top-up creation could not be confirmed. Contact the college before retrying.');
 }

}
async function creditCaptured(tenantId,entity) {
 if(!entity||entity.status!=='captured'||(entity.amount_refunded||0)!==0||entity.currency!=='INR'||typeof entity.id!=='string'||
    typeof entity.order_id!=='string'||!Number.isSafeInteger(entity.amount)) throw fail(400,'Invalid captured payment');
 return serializable(async tx=>{
  const row=await tx.canteenTopup.findFirst({where:{tenantId,providerOrderId:entity.order_id}});
  if(!row||row.amountPaise!==entity.amount) throw fail(404,'Matching top-up not found');
  allowTestMode(row.providerMode);
  if(row.providerPaymentId&&row.providerPaymentId!==entity.id) throw fail(409,'Payment mismatch');
  const k='topup:'+row.id;
  const existing=await tx.walletTransaction.findUnique({where:{tenantId_idempotencyKey:{tenantId,idempotencyKey:k}}});
  if(existing) return {topup:row,credited:false};
  if(row.status!=='created') throw fail(409,'Top-up is not ready for credit');
  const entry=await w.ledger(tx,{tenantId,walletId:row.walletId,type:'topup',amountPaise:row.amountPaise,
   idempotencyKey:k,reference:row.id,createdById:row.createdById});
  const updated=await tx.canteenTopup.update({where:{tenantId_id:{tenantId,id:row.id}},
   data:{status:'credited',providerPaymentId:entity.id}});
  await w.auditTx(tx,tenantId,row.createdById,'Canteen top-up credited',entry.id);
  const wallet=await tx.wallet.findUnique({where:{tenantId_id:{tenantId,id:row.walletId}}});
  await w.enqueue(tx,tenantId,wallet.studentId,'topup_received','topup:'+row.id);
  return {topup:updated,credited:true};
 });
}
async function verifyClient(tenantId,user,body) {
 const {orderId,paymentId,signature}=body;
 const row=await db.canteenTopup.findFirst({where:{tenantId,providerOrderId:String(orderId||'')}});
 if(!row) throw fail(404,'Top-up not found');
 const wallet=await db.wallet.findUnique({where:{tenantId_id:{tenantId,id:row.walletId}}});
 await w.studentFor(db,tenantId,user,wallet.studentId);
 if(user.id!==row.createdById) throw fail(403,'Only the initiating account can confirm this payment');
 const creds=await credentials(tenantId,true);requireMode(row,creds);
 const verified=await adapter.verifyClient(creds,orderId,paymentId,signature);
 const payment=await adapter.fetchPayment(creds,orderId,verified.id);
 if(payment.id!==verified.id||payment.order_id!==orderId)throw fail(400,'Payment does not match this order');
 return creditCaptured(tenantId,payment);
}
async function refundSource(tenantId,user,topupId,reason) {
 if(typeof reason!=='string'||!reason.trim()||reason.length>200) throw fail(400,'A refund reason is required');
 const creds=await credentials(tenantId,true);
 const reserved=await serializable(async tx=>{
  const row=await tx.canteenTopup.findFirst({where:{tenantId,id:topupId}});
  if(!row) throw fail(404,'Top-up not found');
  requireMode(row,creds);
  if(['refund_pending','refunded'].includes(row.status)) return {row,created:false};
  if(row.status!=='credited'||!row.providerPaymentId) throw fail(409,'Only credited top-ups can be refunded');
  await w.ledger(tx,{tenantId,walletId:row.walletId,type:'reversal',amountPaise:-row.amountPaise,
   idempotencyKey:'source-refund:'+row.id,reference:row.id,createdById:user.id,note:reason.trim()});
  const updated=await tx.canteenTopup.update({where:{tenantId_id:{tenantId,id:row.id}},data:{status:'refund_pending'}});
  await w.auditTx(tx,tenantId,user.id,'Canteen source refund reserved',row.id);
  return {row:updated,created:true};
 });
 if(!reserved.created) return reserved.row;
 let response;
 try {response=await adapter.refund(creds,reserved.row);}
 catch {throw fail(502,'Refund outcome unknown. Reconcile with the payment provider before taking further action.');}
 // A refund request can be pending at the provider. Do not claim it is processed.
 if(!response?.id) throw fail(502,'Refund outcome unknown. Reconcile with the payment provider before taking further action.');
 if(response.status==='processed') await confirmRefund(tenantId,{...response,payment_id:reserved.row.providerPaymentId,amount:reserved.row.amountPaise});
 else await db.canteenTopup.updateMany({where:{tenantId,id:topupId,status:'refund_pending'},data:{refundId:response.id}});
 return db.canteenTopup.findFirst({where:{tenantId,id:topupId}});
}
async function reconcileCredit(tenantId,user,topupId) {
 const row=await db.canteenTopup.findFirst({where:{tenantId,id:topupId}});
 if(!row||!row.providerOrderId) throw fail(404,'Top-up order not found');
 if(row.status==='credited') return {topup:row,credited:false};
 if(row.status!=='created') throw fail(409,'Top-up cannot be credited automatically');
 const creds=await credentials(tenantId,true);
 requireMode(row,creds);
 let list;try {list={items:await adapter.listPayments(creds,row.providerOrderId)};}
 catch {throw fail(502,'Payment verification unavailable');}
 const matches=(list.items||[]).filter(x=>x.status==='captured'&&x.order_id===row.providerOrderId&&x.amount===row.amountPaise&&x.currency==='INR'&&!(x.amount_refunded||0));
 if(matches.length!==1) throw fail(409,'A single matching captured payment is required');
 const result=await creditCaptured(tenantId,matches[0]);
 if(result.credited) await w.auditTx(db,tenantId,user.id,'Canteen top-up reconciled',row.id);
 return result;
}
async function reconcileRefund(tenantId,user,topupId) {
 const row=await db.canteenTopup.findFirst({where:{tenantId,id:topupId}});
 if(!row?.providerPaymentId||row.status!=='refund_pending') throw fail(409,'No pending refund to reconcile');
 const creds=await credentials(tenantId,true);requireMode(row,creds);
 let list;try {list={items:await adapter.refunds(creds,row)};}
 catch {throw fail(502,'Refund verification unavailable');}
 const matches=(list.items||[]).filter(x=>x.amount===row.amountPaise&&
  (row.refundId?x.id===row.refundId:x.notes?.canteenTopupId===row.id));
 if(matches.length!==1) throw fail(409,'A single matching refund is required. Review the provider dashboard.');
 const refund=matches[0];
 if(refund.status==='processed') {await confirmRefund(tenantId,{...refund,payment_id:row.providerPaymentId});}
 else if(refund.status==='failed') {
  await serializable(async tx=>{
   const current=await tx.canteenTopup.findFirst({where:{tenantId,id:row.id,status:'refund_pending'}});
   if(!current) return;
   await w.ledger(tx,{tenantId,walletId:row.walletId,type:'refund',amountPaise:row.amountPaise,
    idempotencyKey:'source-refund-failed:'+row.id,reference:row.id,createdById:user.id,note:'Source refund failed'});
   await tx.canteenTopup.update({where:{tenantId_id:{tenantId,id:row.id}},data:{status:'refund_failed',refundId:refund.id}});
   await w.auditTx(tx,tenantId,user.id,'Canteen failed source refund restored to wallet',row.id);
  });
 }
 return db.canteenTopup.findFirst({where:{tenantId,id:row.id}});
}
async function confirmRefund(tenantId,entity) {
 if(!entity?.id||!entity?.payment_id||entity.status!=='processed') return false;
 const row=await db.canteenTopup.findFirst({where:{tenantId,providerPaymentId:String(entity.payment_id),status:'refund_pending'}});
 if(!row||entity.amount!==row.amountPaise||(row.refundId&&row.refundId!==entity.id)) return false;
 await serializable(async tx=>{
  const changed=await tx.canteenTopup.updateMany({where:{tenantId,id:row.id,status:'refund_pending'},
   data:{status:'refunded',refundId:entity.id}});
  if(changed.count) await w.auditTx(tx,tenantId,null,'Canteen source refund processed',row.id);
 });return true;
}
async function recordDispute(tenantId,entity) {
 if(!entity?.payment_id) return false;
 return serializable(async tx=>{
  const row=await tx.canteenTopup.findFirst({where:{tenantId,providerPaymentId:String(entity.payment_id)}});
  if(!row||row.status!=='credited') return false;
  await tx.canteenTopup.update({where:{tenantId_id:{tenantId,id:row.id}},data:{status:'disputed'}});
  await tx.wallet.update({where:{tenantId_id:{tenantId,id:row.walletId}},data:{status:'frozen'}});
  await w.auditTx(tx,tenantId,null,'Canteen top-up dispute requires review',row.id);
  return true;
 });
}
module.exports={credentials,createTopup,creditCaptured,verifyClient,refundSource,confirmRefund,reconcileCredit,reconcileRefund,recordDispute};
