'use strict';
const db=require('../../../services/db/prisma'),crypto=require('crypto');
const {newId}=require('../../../services/db/id'),{runWithTenant}=require('../../../utils/tenantContext');
const {getAlerts,sendPhoneMessage}=require('../../../services/messaging');
const {normalizePhone}=require('../../../utils/phone');
const {hasFeature}=require('../../../config/plans');
const {serializable}=require('../../operations/services/operations');
const {localClock,dateOnly,dayKey,classOf,closed,reconcile}=require('./attendanceDayFlow');
const {dailySummaries}=require('./attendanceSummary');
const same=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const digest=(tenantId,phone)=>crypto.createHash('sha256').update(tenantId+':'+phone).digest('hex');
async function notices(tenantId,date,alerts,send,initial) {
  const previous=await db.attendanceDayNotice.findMany({where:{tenantId,date}});
  if(!initial&&!previous.some(n=>n.acceptedStudentIds.length))return;
  const sessions=await db.attendanceSession.findMany({where:{tenantId,date,source:'live'},select:{date:true,periodNumber:true,records:true}});
  const absent=dailySummaries(sessions).filter(d=>d.status==='absent').map(d=>d.studentId);
  const ids=[...new Set([...absent,...previous.flatMap(n=>n.acceptedStudentIds)])];
  if(!ids.length)return;
  const channel=alerts.parentChannel==='whatsapp'?'whatsapp':'sms';
  const students=await db.student.findMany({where:{tenantId,id:{in:ids},studentStatus:'active'},select:{id:true,parentPhone:true}});
  const consent=await db.messagingConsent.findMany({where:{tenantId,studentId:{in:ids},channel,granted:true},select:{studentId:true}});
  const allowed=new Set(consent.map(c=>c.studentId)), absentSet=new Set(absent);
  const byPhone=new Map();
  for(const s of students){
    const phone=normalizePhone(s.parentPhone);
    if(!phone||!allowed.has(s.id))continue;
    if(!byPhone.has(phone))byPhone.set(phone,{eligible:[],absent:[]});
    const group=byPhone.get(phone);group.eligible.push(s.id);if(absentSet.has(s.id))group.absent.push(s.id);
  }
  for(const [phone,group] of byPhone){
    const recipientHash=digest(tenantId,phone),desired=group.absent.sort();
    // If consent or contact changed, do not send a correction disclosing the previous child's state.
    const prior=previous.find(n=>n.recipientHash===recipientHash);
    if(prior?.acceptedStudentIds.some(s=>!group.eligible.includes(s)))continue;
    if(!initial&&!prior?.acceptedStudentIds.length)continue;
    if(!prior&&!desired.length)continue;
    if(prior&&(same(prior.acceptedStudentIds,desired)||same(prior.attemptedStudentIds,desired)||prior.status==='processing'||prior.status==='uncertain'))continue;
    const key={tenantId,date,recipientHash};
    let revision=1,claim;
    if(prior){
      revision=prior.revision+1;
      claim=await db.attendanceDayNotice.updateMany({where:{...key,revision:prior.revision,status:prior.status},data:{attemptedStudentIds:desired,status:'processing',revision}});
    }else{
      claim=await db.attendanceDayNotice.createMany({data:{id:newId(),...key,status:'processing',attemptedStudentIds:desired},skipDuplicates:true});
    }
    if(!claim.count)continue;
    const correction=Boolean(prior?.acceptedStudentIds.length),event=correction?'attendance-correction':'attendance-absence';
    const text=correction
      ? 'Attendance correction for '+dayKey(date)+': your previous absence alert changed. Check the updated attendance in your college portal.'
      : 'Daily attendance for '+dayKey(date)+': at least one linked student is recorded absent in all marked periods. Check your college portal.';
    let status='uncertain';
    try {
      const result=await send({to:phone,channel,event,text});
      status=['sent','delivered','read'].includes(result.status)&&result.provider!=='console'?'accepted':result.status==='skipped'||result.provider==='console'?'skipped':'failed';
    } catch { /* delivery might have occurred; avoid automatic replay */ }
    await db.attendanceDayNotice.updateMany({where:{...key,revision,status:'processing'},data:{status,...(status==='accepted'?{acceptedStudentIds:desired}:{})}});
  }
}
async function processTenant(tenant,{now=new Date(),send=sendPhoneMessage}={}){
  const tenantId=tenant.id;
  return runWithTenant({...tenant,_id:tenantId},async()=>{
    const alerts=await getAlerts(),today=dateOnly(localClock(now).day);
    const waiting=await db.attendanceLateEvent.findMany({where:{tenantId,status:'waiting',date:{lte:today}},include:{earlier:true},take:500});
    const groups=new Map();
    for(const ev of waiting)if(closed(ev.date,alerts,now))groups.set(JSON.stringify([ev.date,classOf(ev.earlier)]),ev);
    for(const ev of groups.values()) await serializable(tx=>reconcile(tx,tenantId,classOf(ev.earlier),ev.date,alerts,null,now));
    if(!alerts.parentAbsenceAlerts||!hasFeature(tenant,'parentAlerts'))return;
    // A crashed in-flight send is left uncertain, never blindly retried.
    await db.attendanceDayNotice.updateMany({where:{tenantId,status:'processing',updatedAt:{lt:new Date(Date.now()-10*60000)}},data:{status:'uncertain'}});
    if(closed(today,alerts,now))await notices(tenantId,today,alerts,send,true);
    const yesterday=new Date(today.getTime()-86400000);
    await notices(tenantId,yesterday,alerts,send,false);
  });
}
function start(server){
  let running=false;
  const run=async()=>{
    if(running)return;running=true;
    try{
      const tenants=await db.tenant.findMany({where:{status:{in:['active','trialing']}},select:{id:true,name:true,plan:true,limitOverrides:true,featureOverrides:true,status:true}});
      for(const tenant of tenants)try{await processTenant(tenant);}catch{console.error(JSON.stringify({event:'attendance_day_job_failed'}));}
    }catch{console.error(JSON.stringify({event:'attendance_job_failed'}));}finally{running=false;}
  };
  const timer=setInterval(run,60000);timer.unref();server.once('listening',run);server.once('close',()=>clearInterval(timer));
}
module.exports={processTenant,start};
