'use strict';
const {newId}=require('../../../services/db/id');
const {dailySummaries,isAttended,known}=require('./attendanceSummary');
const {fail}=require('../../operations/services/operations');
const localClock=(now=new Date())=>{
  const p=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(now).map(x=>[x.type,x.value]));
  return {day:p.year+'-'+p.month+'-'+p.day,time:p.hour+':'+p.minute};
};
const dateOnly=day=>new Date(day+'T00:00:00.000Z');
const dayKey=date=>new Date(date).toISOString().slice(0,10);
const classOf=s=>({branchId:s.branchId,year:s.year,semester:s.semester,section:s.section});
const policyOf=alerts=>['flag','auto','approval'].includes(alerts?.lateArrivalPolicy)?alerts.lateArrivalPolicy:'flag';
const cutoffOf=alerts=>/^([01]\d|2[0-3]):[0-5]\d$/.test(alerts?.absenceCutoff||'')?alerts.absenceCutoff:'17:00';
const closed=(date,alerts,now)=>{const c=localClock(now),day=dayKey(date);return day<c.day||(day===c.day&&c.time>=cutoffOf(alerts));};
const audit=(tx,tenantId,actor,action,entityId,meta)=>tx.auditLog.create({data:{id:newId(),tenantId,userId:actor||null,action,module:'attendance',entityType:'AttendanceSession',entityId,meta}});
const recordStatus=(s,studentId)=>s?.records?.find(r=>r.student===studentId)?.status;
async function reconcile(tx,tenantId,cls,date,alerts,actor=null,now=new Date()) {
  const sessions=await tx.attendanceSession.findMany({where:{tenantId,...cls,date,source:'live'},orderBy:{periodNumber:'asc'}});
  const map=new Map(sessions.map(s=>[s.id,s]));
  const events=await tx.attendanceLateEvent.findMany({where:{tenantId,date,earlierSessionId:{in:sessions.map(s=>s.id)}}});
  const eventMap=new Map(events.map(e=>[e.earlierSessionId+':'+e.studentId,e]));
  for(const earlier of sessions) for(const rec of earlier.records||[]){
    const key=earlier.id+':'+rec.student;
    let ev=eventMap.get(key);
    const later=sessions.find(s=>s.periodNumber>earlier.periodNumber&&recordStatus(s,rec.student)==='present');
    const relevant=rec.status==='absent'||(rec.status==='late'&&ev?.status==='converted');
    if(!later||!relevant) {
      if(ev&&ev.status!=='void'){
        if(!later&&ev.status==='converted'&&rec.status==='late'){
          rec.status='absent';
          await tx.attendanceSession.update({where:{tenantId_id:{tenantId,id:earlier.id}},data:{records:earlier.records}});
          await audit(tx,tenantId,actor,'Late arrival reversed',earlier.id,{studentId:rec.student,from:'late',to:'absent',reason:'Later presence removed'});
        }
        await tx.attendanceLateEvent.update({where:{tenantId_id:{tenantId,id:ev.id}},data:{status:'void'}});
        await audit(tx,tenantId,actor,'Late arrival invalidated',earlier.id,{studentId:rec.student,eventId:ev.id});
      }
      continue;
    }
    if(!ev||ev.status==='void'){
      const policy=policyOf(alerts),status={flag:'flagged',auto:'waiting',approval:'pending'}[policy];
      const data={laterSessionId:later.id,policy,status,reviewedById:null};
      ev=ev?await tx.attendanceLateEvent.update({where:{tenantId_id:{tenantId,id:ev.id}},data}):await tx.attendanceLateEvent.create({data:{id:newId(),tenantId,studentId:rec.student,earlierSessionId:earlier.id,date,...data}});
      await audit(tx,tenantId,actor,'Late arrival detected',earlier.id,{studentId:rec.student,eventId:ev.id,earlierPeriod:earlier.periodNumber,laterPeriod:later.periodNumber,policy});
    }else if(ev.laterSessionId!==later.id){
      ev=await tx.attendanceLateEvent.update({where:{tenantId_id:{tenantId,id:ev.id}},data:{laterSessionId:later.id}});
    }
    if(ev.status==='converted'&&rec.status==='absent'){
      await tx.attendanceLateEvent.update({where:{tenantId_id:{tenantId,id:ev.id}},data:{status:'rejected',reviewedById:actor}});
      await audit(tx,tenantId,actor,'Late conversion manually superseded',earlier.id,{studentId:rec.student,eventId:ev.id});
      continue;
    }
    if(ev.status==='waiting'&&closed(date,alerts,now)){
      rec.status='late';
      await tx.attendanceSession.update({where:{tenantId_id:{tenantId,id:earlier.id}},data:{records:earlier.records}});
      await tx.attendanceLateEvent.update({where:{tenantId_id:{tenantId,id:ev.id}},data:{status:'converted'}});
      await audit(tx,tenantId,actor,'Late arrival automatically converted after cutoff',earlier.id,{studentId:rec.student,from:'absent',to:'late',eventId:ev.id});
    }
  }
  // If an edited session removed a record entirely, retire its obsolete event.
  for(const ev of events) if(!recordStatus(map.get(ev.earlierSessionId),ev.studentId)&&ev.status!=='void'){
    await tx.attendanceLateEvent.update({where:{tenantId_id:{tenantId,id:ev.id}},data:{status:'void'}});
    await audit(tx,tenantId,actor,'Late arrival invalidated',ev.earlierSessionId,{studentId:ev.studentId,eventId:ev.id});
  }
}
async function decision(tx,tenantId,eventId,actor,approve){
  const ev=await tx.attendanceLateEvent.findFirst({where:{tenantId,id:eventId,status:'pending'},include:{earlier:true,later:true}});
  if(!ev) throw fail(404,'Pending late arrival not found');
  if(ev.earlier.markedById!==actor) throw fail(403,'Only the earlier period teacher may review this late arrival');
  if(recordStatus(ev.earlier,ev.studentId)!=='absent'||recordStatus(ev.later,ev.studentId)!=='present') throw fail(409,'Attendance evidence changed. Reload before reviewing.');
  if(approve) await tx.attendanceSession.update({where:{tenantId_id:{tenantId,id:ev.earlierSessionId}},data:{records:ev.earlier.records.map(r=>r.student===ev.studentId?{...r,status:'late'}:r)}});
  await tx.attendanceLateEvent.update({where:{tenantId_id:{tenantId,id:ev.id}},data:{status:approve?'converted':'rejected',reviewedById:actor}});
  await audit(tx,tenantId,actor,approve?'Late arrival approved':'Late arrival rejected',ev.earlierSessionId,{studentId:ev.studentId,eventId:ev.id,from:'absent',to:approve?'late':'absent'});
}
async function describe(db,tenantId,cls,subjectId,date,period,students,actor){
  const sessions=await db.attendanceSession.findMany({where:{tenantId,...cls,date},orderBy:{periodNumber:'asc'}});
  const session=sessions.find(s=>s.subjectId===subjectId&&s.periodNumber===period);
  const earlier=sessions.filter(s=>s.periodNumber<period);
  const dayMap=new Map(dailySummaries(sessions).map(d=>[d.studentId,d.status]));
  const prefill=students.map(s=>{
    const prev=[...earlier].reverse().find(p=>known(recordStatus(p,s.id)));
    const prior=recordStatus(prev,s.id),saved=recordStatus(session,s.id);
    return {studentId:s.id,previousPeriod:prev?.periodNumber??null,previousStatus:prior??null,dayStatus:dayMap.get(s.id)??null,suggestedStatus:known(saved)?saved:prior==='absent'?'absent':'present'};
  });
  const labels={present:'Present',absent:'Absent',excused:'Excused leave',late:'Late'};
  const records=session?students.map(s=>({studentId:s.id,rollNumber:s.rollNumber,code:recordStatus(session,s.id)||null,status:labels[recordStatus(session,s.id)]||'Not marked'})):[];
  const absentees=records.filter(r=>r.code==='absent').map(r=>r.rollNumber);
  const lateEvents=session&&session.markedById===actor?await db.attendanceLateEvent.findMany({where:{tenantId,earlierSessionId:session.id,status:'pending'},select:{id:true,studentId:true,later:{select:{periodNumber:true}}}}):[];
  return {source:session?.source||null,sessionExists:!!session,date:dayKey(date),periodNumber:period,totalStudents:students.length,presentCount:records.filter(r=>isAttended(r.code)).length,absentCount:absentees.length,excusedCount:records.filter(r=>r.code==='excused').length,absentees,records,prefill,lateEvents,canEdit:!session||session.source==='live'&&session.markedById===actor,updatedAt:session?.updatedAt||null};
}
module.exports={localClock,dateOnly,dayKey,classOf,cutoffOf,closed,policyOf,audit,reconcile,decision,describe};
