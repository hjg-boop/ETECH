const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
test('four program structures preserve published grades, enforce access and isolate privacy actions',async t=>{
 assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES,'YES');
 process.env.NODE_ENV='test';process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');
 const db=require('../../services/db/prisma'),{newId}=require('../../services/db/id');
 const academic=require('../../modules/academics/services/academicProgress');
 const privacy=require('../../modules/people/services/studentPrivacy');
 const {validTerm}=require('../../utils/programTerms');
 const id=newId(),other=newId();
 for(const tenantId of [id,other]) await db.tenant.create({data:{id:tenantId,slug:'program-test-'+tenantId,name:'Fixture',status:'active'}});
 t.after(()=>db.$disconnect());
 const admin=await db.user.create({data:{id:newId(),tenantId:id,email:'admin@example.invalid',name:'Test',password:'fixture',role:'admin'}});
 const dep=await db.department.create({data:{id:newId(),tenantId:id,code:'ENG',name:'Engineering'}});
 let target;
 for(const [programType,termsPerYear] of [['Diploma',1],['BTech',2],['MTech',2],['MBA',3]]){
  const branch=await db.branch.create({data:{id:newId(),tenantId:id,departmentId:dep.id,code:programType,name:programType,programType,termsPerYear,gradingPolicy:{mode:'cgpa',passPercent:40,maxBacklogs:0,bands:[{min:80,grade:'A',points:10},{min:40,grade:'C',points:5},{min:0,grade:'F',points:0}]}}});
  const user=await db.user.create({data:{id:newId(),tenantId:id,email:programType+'@example.invalid',password:'fixture',name:'Privacy Test',role:'student'}});
  const student=await db.student.create({data:{id:newId(),tenantId:id,userId:user.id,branchId:branch.id,rollNumber:programType,year:2,semester:termsPerYear+1,parentPhone:'9000000000'},include:{branch:true,user:true}});
  assert.equal(validTerm(2,termsPerYear+1,termsPerYear),true);
  assert.equal(validTerm(2,termsPerYear,termsPerYear),false);
  const subject=await db.subject.create({data:{id:newId(),tenantId:id,branchId:branch.id,departmentId:dep.id,subjectName:'Subject',subjectCode:programType,year:2,semester:termsPerYear+1,credits:4}});
  const mark=await db.mark.create({data:{id:newId(),tenantId:id,studentId:student.id,subjectId:subject.id,semester:student.semester,total:20,examMarks:20,maxMarks:100}});
  await academic.publish(db,{tenantId:id,id:mark.id});
  let result=await academic.progress(student);
  assert.equal(result.backlogs.length,1);assert.equal(result.eligible,false);
  await db.mark.update({where:{id:mark.id},data:{total:90,examMarks:90,status:'draft'}});
  assert.equal((await academic.progress(student)).semesters[0].subjects[0].total,20);
  await academic.publish(db,{tenantId:id,id:mark.id});
  result=await academic.progress(student);assert.equal(result.cgpa,10);assert.equal(result.eligible,true);
  await db.branch.update({where:{id:branch.id},data:{gradingPolicy:{...branch.gradingPolicy,passPercent:95}}});
  assert.equal((await academic.progress(student)).cgpa,10);
  await assert.rejects(()=>academic.studentFor({user:{tenantId:other,id:admin.id,role:'admin'}},student.id));
  await assert.rejects(()=>academic.studentFor({user:{tenantId:id,id:admin.id,role:'parent'}},student.id));
  target=student;
 }
 // Exercise the mounted HTTP routes with independent tenant sessions.
 const operatorB=await db.user.create({data:{id:newId(),tenantId:other,email:'admin@example.invalid',name:'Test',password:'fixture',role:'admin'}});
 const server=require('../../server').listen(0,'127.0.0.1');
 await new Promise(r=>server.once('listening',r));
 const token=require('../../utils/generateToken');
 async function request(user,route,body){
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api'+route,{method:body?'POST':'GET',headers:{'X-Tenant':'program-test-'+user.tenantId,'Authorization':'Bearer '+token(user.id,user.role,user.tenantId,{version:user.tokenVersion}),'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  return {status:response.status,data:await response.json()};
 }
 try{
  for(const type of ['Diploma','BTech','MTech','MBA']){
   const list=await request(admin,'/marks/progress-students?programType='+type);
   assert.equal(list.status,200);assert.equal(list.data.data.length,1);assert.equal(list.data.data[0].branch.programType,type);
  }
  assert.equal((await request(operatorB,'/marks/progress/'+target.id)).status,404);
  assert.equal((await request(operatorB,'/privacy/students/'+target.id+'/export')).status,404);
  assert.equal((await request(operatorB,'/privacy/students/'+target.id+'/anonymise',{confirm:true})).status,404);
  assert.equal((await request(admin,'/marks/progress-students?programType=invalid')).status,400);
 }finally{await new Promise(r=>server.close(r));}
 await db.studentLeaveRequest.create({data:{id:newId(),tenantId:id,studentId:target.id,startDate:new Date('2099-01-01'),endDate:new Date('2099-01-02'),reason:'Personal medical information',status:'parent_pending'}});
 const exported=await privacy.exportStudent(db,{...target,user:{id:target.userId,name:target.user.name,photo:null}});
 assert.equal(exported.records.StudentLeaveRequest[0].reason,'Personal medical information');
 assert.equal(JSON.stringify(exported).includes('"password"'),false);
 const report=await privacy.anonymise(db,{user:admin},target);
 assert.ok(report.updated.some(m=>m.model==='StudentLeaveRequest'));
 assert.equal((await db.studentLeaveRequest.findFirst({where:{tenantId:id,studentId:target.id}})).reason,'[Anonymised]');
 assert.equal((await db.user.findFirst({where:{tenantId:id,id:target.userId}})).status,'inactive');
 assert.equal(report.complete,false);
 const fake={url:'https://files.example/uploads/'+other+'/sample.pdf'};
 assert.equal(privacy.ownedFile(fake,id),false);
});
