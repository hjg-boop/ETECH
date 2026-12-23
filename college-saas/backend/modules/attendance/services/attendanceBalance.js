// Historical aggregate ranges are authoritative; date-specific reports cannot
// allocate undated or partially overlapping summaries to invented periods.
const day=v=>new Date(v).toISOString().slice(0,10);
const key=(studentId,subjectId,year,semester)=>[studentId,subjectId,year,semester].join('|');
const covers=(balance,date)=>day(date)<=day(balance.rangeEnd)&&(!balance.rangeStart||day(date)>=day(balance.rangeStart));
function balanceIndex(balances){return new Map(balances.map(b=>[key(b.studentId,b.subjectId,b.year,b.semester),b]));}
function sessionCovered(index,session,studentId){const b=index.get(key(studentId,session.subjectId,session.year,session.semester));return !!b&&covers(b,session.date);}
async function overlap(db,tenantId,key,studentIds){
 return db.attendanceOpeningBalance.findFirst({where:{tenantId,studentId:{in:studentIds},subjectId:key.subjectId,year:key.year,semester:key.semester,rangeEnd:{gte:key.date},OR:[{rangeStart:null},{rangeStart:{lte:key.date}}]},select:{id:true}});
}
function countAttendance(sessions,balances,{since=null,until=null}={}){
 const map=new Map(),idx=balanceIndex(balances);
 const get=id=>{if(!map.has(id))map.set(id,{total:0,present:0,openingHeld:0,openingAttended:0,excludedOpeningHeld:0,excludedOpeningAttended:0});return map.get(id);};
 for(const s of sessions)for(const r of s.records||[]){
   if(!r.student||!['present','late','absent'].includes(r.status)||sessionCovered(idx,s,r.student))continue;
   const c=get(r.student);c.total++;if(['present','late'].includes(r.status))c.present++;
 }
 for(const b of balances){
   const c=get(b.studentId);
   if((since&&(!b.rangeStart||day(b.rangeStart)<day(since)))||(until&&day(b.rangeEnd)>day(until))){c.excludedOpeningHeld+=b.classesHeld;c.excludedOpeningAttended+=b.classesAttended;continue;}
   c.total+=b.classesHeld;c.present+=b.classesAttended;c.openingHeld+=b.classesHeld;c.openingAttended+=b.classesAttended;
 }
 return map;
}
module.exports={balanceIndex,sessionCovered,overlap,countAttendance};
