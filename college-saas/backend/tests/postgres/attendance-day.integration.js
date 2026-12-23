const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
test('daily attendance: carryover, protected periods, approvals, automatic late conversion, consolidated alerts and tenant isolation',async t=>{
  assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES,'YES');
  process.env.NODE_ENV='test';process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');
  const db=require('../../services/db/prisma'),app=require('../../server'),sign=require('../../utils/generateToken'),{newId}=require('../../services/db/id');
  const {localClock,dateOnly}=require('../../modules/attendance/services/attendanceDayFlow'),{processTenant}=require('../../modules/attendance/services/attendanceDayScheduler');
  const fixtures=[];
  const day=localClock().day;
  const beforeCutoff=new Date(day+'T06:00:00+05:30'),afterCutoff=new Date(day+'T23:59:00+05:30');
  for(let n=0;n<2;n++){
    const id=newId(),slug='attendance-'+id,tenant=await db.tenant.create({data:{id,slug,name:'Attendance test '+n,status:'active',plan:'enterprise'}});
    await db.collegeSettings.create({data:{tenantId:id,alerts:{parentAbsenceAlerts:true,parentChannel:'sms',lateArrivalPolicy:'approval',absenceCutoff:'17:00'}}});
    const dep=await db.department.create({data:{id:newId(),tenantId:id,name:'Science',code:'SCI'}});
    const branch=await db.branch.create({data:{id:newId(),tenantId:id,departmentId:dep.id,name:'Science',code:'SCI'}});
    const makeUser=(role,suffix)=>db.user.create({data:{id:newId(),tenantId:id,role,name:'Test '+suffix,email:suffix+'@example.invalid',password:'unusable'}});
    const teachers=[],subjects=[];
    for(let i=0;i<2;i++){
      const u=await makeUser('faculty','teacher'+i);
      const f=await db.faculty.create({data:{id:newId(),tenantId:id,userId:u.id,employeeId:'F'+i,departmentId:dep.id}});
      subjects.push(await db.subject.create({data:{id:newId(),tenantId:id,subjectName:'Subject '+i,subjectCode:'S'+i,departmentId:dep.id,branchId:branch.id,year:1,semester:1,facultyId:f.id}}));
      teachers.push(u);
    }
    const parent=await makeUser('parent','parent'),students=[];
    for(let i=0;i<3;i++){
      const u=await makeUser('student','student'+i),s=await db.student.create({data:{id:newId(),tenantId:id,userId:u.id,rollNumber:'R'+i,branchId:branch.id,year:1,semester:1,parentPhone:'900000000'+n}});
      await db.parentChild.create({data:{tenantId:id,parentId:parent.id,studentId:s.id}});
      await db.messagingConsent.create({data:{tenantId:id,studentId:s.id,channel:'sms',granted:i!==2,recordedBy:parent.id}});
      students.push({...s,user:u});
    }
    fixtures.push({...tenant,branch,teachers,subjects,students,parent});
  }
  const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
  t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect();});
  async function call(tenant,user,path,body,method=body?'POST':'GET'){
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{method,headers:{'X-Tenant':tenant.slug,Authorization:'Bearer '+sign(user.id,user.role,tenant.id,{version:user.tokenVersion}),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
    return {status:r.status,data:await r.json()};
  }
  const [a,b]=fixtures;
  const mark=(x,index,statuses,period=index+1)=>call(x,x.teachers[index],'/attendance/update',{branch:x.branch.id,subject:x.subjects[index].id,year:1,semester:1,section:'A',date:day,periodNumber:period,records:x.students.map((s,i)=>({student:s.id,status:statuses[i]}))},'PUT');
  const describe=(x,i)=>call(x,x.teachers[i],'/attendance/session?'+new URLSearchParams({branchId:x.branch.id,subjectId:x.subjects[i].id,year:1,semester:1,section:'A',date:day,periodNumber:i+1}));
  for(const x of fixtures){
    assert.equal((await mark(x,0,['absent','absent','absent'])).status,200);
    const pref=await describe(x,1);
    assert.equal(pref.status,200);assert.equal(pref.data.data.prefill[0].previousStatus,'absent');
    assert.equal(pref.data.data.prefill[0].suggestedStatus,'absent');
    assert.equal((await mark(x,1,['present','absent','absent'])).status,200);
  }
  const secondFaculty=await db.faculty.findFirst({where:{tenantId:a.id,userId:a.teachers[1].id}});
  await db.facultyAssignment.create({data:{id:newId(),tenantId:a.id,facultyId:secondFaculty.id,departmentId:secondFaculty.departmentId,branchId:a.branch.id,subjectId:a.subjects[0].id,year:1,semester:1,section:'A'}});
  assert.equal((await call(a,a.teachers[1],'/attendance/update',{branch:a.branch.id,subject:a.subjects[0].id,year:1,semester:1,section:'A',date:day,periodNumber:1,records:[{student:a.students[0].id,status:'present'}]},'PUT')).status,409);
  const event=await db.attendanceLateEvent.findFirst({where:{tenantId:a.id,studentId:a.students[0].id}});
  assert.equal(event.status,'pending');
  // Another tenant and the other teacher cannot approve the earlier period.
  assert.equal((await call(b,b.teachers[0],'/attendance/late-arrivals/'+event.id+'/decision',{decision:'approve'})).status,404);
  assert.equal((await call(a,a.teachers[1],'/attendance/late-arrivals/'+event.id+'/decision',{decision:'approve'})).status,403);
  assert.equal((await call(a,a.teachers[0],'/attendance/late-arrivals/'+event.id+'/decision',{decision:'approve'})).status,200);
  assert.equal((await call(a,a.teachers[0],'/attendance/update',{branch:a.branch.id,subject:a.subjects[0].id,year:1,semester:1,section:'A',date:day,periodNumber:1,records:[{student:b.students[0].id,status:'present'}]},'PUT')).status,400);
  const earlier=await db.attendanceSession.findFirst({where:{tenantId:a.id,periodNumber:1}});
  assert.equal(earlier.markedById,a.teachers[0].id);
  assert.equal(earlier.records[0].status,'late');
  assert.equal((await db.attendanceLateEvent.findFirst({where:{tenantId:b.id}})).status,'pending');
  const mine=(await call(a,a.students[0].user,'/attendance/mine')).data.data;
  assert.equal(mine.overall,100);assert.equal(mine.days.length,1);assert.equal(mine.days[0].status,'late');
  assert.equal((await call(a,a.parent,'/parent/children/'+b.students[0].id+'/attendance')).status,403);
  const messages=[],send=async m=>{messages.push(m);return {status:'sent',provider:'stub'};};
  await processTenant(a,{now:beforeCutoff,send});assert.equal(messages.length,0);
  await Promise.all([processTenant(a,{now:afterCutoff,send}),processTenant(a,{now:afterCutoff,send})]);
  assert.equal(messages.length,1);assert.equal(messages[0].event,'attendance-absence');
  const notice=await db.attendanceDayNotice.findFirst({where:{tenantId:a.id,date:dateOnly(day)}});
  assert.equal(notice.status,'accepted');assert.deepEqual(notice.acceptedStudentIds,[a.students[1].id]);
  assert.equal(await db.attendanceDayNotice.count({where:{tenantId:b.id}}),0);
  await processTenant(a,{now:afterCutoff,send});assert.equal(messages.length,1);
  // Later arrival and correction, with consent on only one remaining absent child.
  assert.equal((await mark(a,1,['present','present','absent'])).status,200);
  await processTenant(a,{now:afterCutoff,send});assert.equal(messages.length,2);assert.equal(messages[1].event,'attendance-correction');
  await processTenant(a,{now:afterCutoff,send});assert.equal(messages.length,2);
  assert.equal((await db.attendanceDayNotice.findFirst({where:{tenantId:a.id}})).acceptedStudentIds.length,0);
  // Simulation is never counted as accepted.
  await processTenant(b,{now:afterCutoff,send:async()=>({status:'sent',provider:'console'})});
  assert.equal((await db.attendanceDayNotice.findFirst({where:{tenantId:b.id}})).status,'skipped');
  // Auto-convert a separate earlier absent mark after cutoff only.
  await db.collegeSettings.update({where:{tenantId:b.id},data:{alerts:{lateArrivalPolicy:'auto',absenceCutoff:'23:59'}}});
  assert.equal((await mark(b,0,['absent','absent','absent'],3)).status,200);
  assert.equal((await mark(b,1,['present','present','absent'],4)).status,200);
  await processTenant(b,{now:afterCutoff,send});
  const auto=await db.attendanceLateEvent.findFirst({where:{tenantId:b.id,policy:'auto',studentId:b.students[0].id},include:{earlier:true}});
  assert.equal(auto.status,'converted');
  assert.equal((await mark(b,1,['absent','absent','absent'],4)).status,200);
  const reverted=await db.attendanceLateEvent.findFirst({where:{tenantId:b.id,id:auto.id},include:{earlier:true}});
  assert.equal(reverted.status,'void');assert.equal(reverted.earlier.records.find(r=>r.student===auto.studentId).status,'absent');
  await db.collegeSettings.update({where:{tenantId:b.id},data:{alerts:{lateArrivalPolicy:'flag',absenceCutoff:'17:00'}}});
  assert.equal((await mark(b,0,['absent','absent','absent'],5)).status,200);
  assert.equal((await mark(b,1,['present','absent','absent'],6)).status,200);
  const flagged=await db.attendanceLateEvent.findFirst({where:{tenantId:b.id,policy:'flag',studentId:b.students[0].id},include:{earlier:true}});
  assert.equal(flagged.status,'flagged');assert.equal(flagged.earlier.records.find(r=>r.student===flagged.studentId).status,'absent');
  assert.ok(await db.auditLog.count({where:{tenantId:a.id,module:'attendance',action:'Late arrival approved'}}));
});
