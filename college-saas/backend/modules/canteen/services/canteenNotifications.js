'use strict';
const db=require('../../../services/db/prisma'), {runWithTenant}=require('../../../utils/tenantContext');
const {sendPhoneMessage,getAlerts}=require('../../../services/messaging');
const messages={
 order_ready:['canteen-order-ready','Your child’s canteen order is ready for pickup.'],
 low_balance:['canteen-low-balance','Your child’s canteen wallet balance is low.'],
 topup_received:['canteen-topup-received','A canteen wallet top-up was received.'],
 limit_reached:['canteen-limit-reached','Your child has reached the daily canteen spending limit.']
};
async function processTenant(tenant) {
 const tenantId=tenant.id;
 return runWithTenant({...tenant,_id:tenantId},async()=>{
  const rows=await db.canteenNotification.findMany({where:{tenantId,status:{in:['queued','processing']},
   nextAttemptAt:{lte:new Date()},OR:[{leaseUntil:null},{leaseUntil:{lt:new Date()}}]},orderBy:{createdAt:'asc'},take:50});
  for(const row of rows) {
   const claimed=await db.canteenNotification.updateMany({where:{tenantId,id:row.id,status:{in:['queued','processing']},
    OR:[{leaseUntil:null},{leaseUntil:{lt:new Date()}}]},data:{status:'processing',leaseUntil:new Date(Date.now()+120000),attempts:{increment:1}}});
   if(!claimed.count) continue;
   let status='skipped';
   try {
    const cfg=await require('./canteenWallet').settings(db,tenantId);
    const wallet=await db.wallet.findUnique({where:{tenantId_studentId:{tenantId,studentId:row.studentId}}});
    const student=await db.student.findFirst({where:{tenantId,id:row.studentId,studentStatus:'active'},select:{parentPhone:true}});
    const channel=(await getAlerts()).parentChannel==='whatsapp'?'whatsapp':'sms';
    const consent=await db.messagingConsent.findUnique({where:{tenantId_studentId_channel:{tenantId,studentId:row.studentId,channel}}});
    if(cfg.alertsEnabled&&wallet?.parentAlerts&&student?.parentPhone&&consent?.granted&&messages[row.event]) {
     const [event,text]=messages[row.event];
     const result=await sendPhoneMessage({to:student.parentPhone,text,channel,event});
     status=['sent','delivered','read'].includes(result.status)?'accepted':
      result.status==='failed'&&row.attempts<2?'queued':'failed';
    }
   } catch {status=row.attempts<2?'queued':'failed';}
   await db.canteenNotification.updateMany({where:{tenantId,id:row.id,status:'processing'},
    data:{status,leaseUntil:null,nextAttemptAt:new Date(Date.now()+60000)}});
  }
 });
}
function start(server) {
 let running=false;
 const run=async()=>{
  if(running)return;running=true;
  try {
   // Tenant enumeration is the platform job boundary. All subsequent queries are tenant scoped.
   const tenants=await db.tenant.findMany({where:{status:{in:['active','trialing']}},select:{id:true,name:true,plan:true,limitOverrides:true,featureOverrides:true,status:true}});
   for(const t of tenants) try {await processTenant(t);} catch {}
  } catch {} finally {running=false;}
 };
 const timer=setInterval(run,60000);timer.unref();server.once('listening',run);server.once('close',()=>clearInterval(timer));
}
module.exports={processTenant,start};
