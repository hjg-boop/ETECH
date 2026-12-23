'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const enabled=process.env.CONFIRM_DISPOSABLE_POSTGRES==='YES'&&!!process.env.DATABASE_URL;
test('Campus growth APIs: two-tenant roles, live records, approvals, idempotent ledger and conflict checks',{skip:!enabled},async t=>{
 Object.assign(process.env,{NODE_ENV:'test',JWT_SECRET:crypto.randomBytes(32).toString('hex'),PLATFORM_JWT_SECRET:crypto.randomBytes(32).toString('hex'),EMAIL_PROVIDER:'console'});
 const db=require('../../services/db/prisma'),app=require('../../server'),{newId:id}=require('../../services/db/id'),token=require('../../utils/generateToken'),g=require('../../modules/operations/services/campusGrowth');
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect();});
 const root='http://127.0.0.1:'+server.address().port+'/api';
 async function fixture(){
  const tid=id(),slug='growth-'+tid;
  await db.tenant.create({data:{id:tid,slug,name:'Growth test',plan:'enterprise',status:'active'}});
  const departmentId=id(),branchId=id(),subjectId=id();
  await db.department.create({data:{id:departmentId,tenantId:tid,name:'Science',code:'SCI'}});
  await db.branch.create({data:{id:branchId,tenantId:tid,departmentId,name:'Engineering',code:'CSE'}});
  await db.section.create({data:{id:id(),tenantId:tid,branchId,year:1,semester:1,name:'A'}});
  const users={};
  for(const [label,role] of [['admin','admin'],['reviewer','admin'],['student','student'],['student2','student'],['faculty','faculty'],['cover','faculty'],['parent','parent'],['accountant','accountant'],['staff','staff'],['admissions','staff'],['placement','staff'],['exams','staff']]){
   const u=await db.user.create({data:{id:id(),tenantId:tid,name:'Fixture '+label,email:id()+'@example.invalid',password:'not-a-password-hash',role,departmentId:role==='faculty'?departmentId:undefined}});
   users[label]={id:u.id,token:token(u.id,role,tid,{version:u.tokenVersion}),role};
  }
  for(const [label,workspace] of [['admissions','admission_officer'],['placement','placement_officer'],['exams','examination_cell']])await db.staffWorkspaceGrant.create({data:{tenantId:tid,userId:users[label].id,workspace}});
  for(const [index,label] of ['student','student2'].entries()){
   const s=await db.student.create({data:{id:id(),tenantId:tid,userId:users[label].id,rollNumber:'R'+index,branchId,year:1,semester:1,section:'A',usesCollegeBus:true}});
   users[label].studentId=s.id;
  }
  await db.parentChild.create({data:{tenantId:tid,parentId:users.parent.id,studentId:users.student.studentId}});
  for(const label of ['faculty','cover']){
   const f=await db.faculty.create({data:{id:id(),tenantId:tid,userId:users[label].id,departmentId,employeeId:label}});users[label].facultyId=f.id;
  }
  await db.subject.create({data:{id:subjectId,tenantId:tid,branchId,departmentId,subjectName:'Maths',subjectCode:'MATH',year:1,semester:1,facultyId:users.faculty.facultyId}});
  for(const label of ['faculty','cover'])await db.facultyAssignment.create({data:{id:id(),tenantId:tid,branchId,departmentId,subjectId,facultyId:users[label].facultyId,year:1,semester:1,section:'A'}});
  await db.canteenSettings.create({data:{tenantId:tid,walletEnabled:true,maxDailyPaise:100000}});
  const w=await db.wallet.create({data:{id:id(),tenantId:tid,studentId:users.student.studentId}});
  const wallet=require('../../modules/canteen/services/canteenWallet');
  await db.$transaction(tx=>wallet.ledger(tx,{tenantId:tid,walletId:w.id,type:'topup',amountPaise:100000,idempotencyKey:'fixture-topup',reference:'fixture'}));
  await db.studentFeeAccount.create({data:{id:id(),tenantId:tid,studentId:users.student.studentId,academicYear:'2026-27',totalAmount:100,paidAmount:100}});
  return {tid,slug,users,departmentId,branchId,subjectId,walletId:w.id};
 }
 const A=await fixture(),B=await fixture();
 const req=async(c,role,path,method='GET',body,status=200)=>{
  const multipart=body instanceof FormData;
  const r=await fetch(root+path,{method,headers:{'X-Tenant':c.slug,Authorization:'Bearer '+c.users[role].token,...(body!==undefined&&!multipart?{'Content-Type':'application/json'}:{})},body:body===undefined?undefined:multipart?body:JSON.stringify(body)});
  const text=await r.text();let data;try{data=JSON.parse(text);}catch{data=text;}
  assert.equal(r.status,status,`${method} ${path}: ${typeof data==='string'?data.slice(0,160):JSON.stringify(data).slice(0,300)}`);return data.data;
 };
 const p='/campus-growth';
 await t.test('overview and role boundaries',async()=>{
  assert.equal((await req(A,'admin',p+'/overview')).students,2);
  for(const role of ['student','parent','staff','faculty','accountant'])await req(A,role,p+'/overview','GET',undefined,403);
  for(const [path,role] of [['/crm','staff'],['/development/review','accountant'],['/clinic','faculty'],['/evidence','student'],['/vendors','parent'],['/exam-options','placement'],['/service-charges','faculty']])await req(A,role,p+path,'GET',undefined,403);
  await req(A,'admin',p+'/group-sharing','PUT',{enabled:true},409);
  await req(A,'admin',p+'/report-schedule','PUT',{enabled:true,nextRunAt:new Date(Date.now()+60000).toISOString()});
  assert.equal((await req(B,'admin',p+'/report-schedule')),null);
 });
 await t.test('group sharing is opt-in and bound to the linked partner',async()=>{
  const {signPlatformToken}=require('../../middleware/platformAuth');
  const pa=await db.platformAdmin.create({data:{id:id(),name:'Partner A',email:id()+'@example.invalid',password:'unusable',isPartner:true,mfaEnabled:true}});
  const pb=await db.platformAdmin.create({data:{id:id(),name:'Partner B',email:id()+'@example.invalid',password:'unusable',isPartner:true,mfaEnabled:true}});
  await db.tenant.update({where:{id:A.tid},data:{partnerId:pa.id}});
  await db.tenant.update({where:{id:B.tid},data:{partnerId:pb.id}});
  await req(A,'admin',p+'/group-sharing','PUT',{enabled:true});
  async function groups(partner){const r=await fetch(root+'/platform/partner/group-overview',{headers:{Authorization:'Bearer '+signPlatformToken(partner.id,partner.tokenVersion)}});assert.equal(r.status,200);return (await r.json()).data;}
  assert.deepEqual((await groups(pa)).map(x=>x.id),[A.tid]);
  assert.deepEqual(await groups(pb),[]);
  await req(A,'admin',p+'/group-sharing','PUT',{enabled:false});
  assert.deepEqual(await groups(pa),[]);
 });
 await t.test('accreditation PDF and independent approval',async()=>{
  const PDF=require('pdfkit'),doc=new PDF(),chunks=[];
  const done=new Promise((resolve,reject)=>{doc.on('data',x=>chunks.push(x));doc.on('end',()=>resolve(Buffer.concat(chunks)));doc.on('error',reject);});
  doc.text('Synthetic accreditation evidence');doc.end();const bytes=await done;
  const form=new FormData();for(const [k,v] of Object.entries({framework:'NAAC',criterion:'1',academicYear:'2026-27',title:'Evidence test'}))form.set(k,v);
  form.set('file',new Blob([bytes],{type:'application/pdf'}),'evidence.pdf');
  const e=await req(A,'admin',p+'/evidence','POST',form,201);
  assert.ok(e.file.url);
  await req(A,'admin',p+'/evidence/'+e.id,'PATCH',{status:'submitted'});
  await req(A,'admin',p+'/evidence/'+e.id,'PATCH',{status:'verified'},409);
  await req(B,'reviewer',p+'/evidence/'+e.id,'PATCH',{status:'verified'},404);
  await req(A,'reviewer',p+'/evidence/'+e.id,'PATCH',{status:'verified'});
  assert.equal((await req(B,'admin',p+'/evidence')).items.length,0);
  await require('../../services/fileStorage').deleteStoredFile(e.file);
 });
 await t.test('admission pipeline isolated',async()=>{
  const lead=await db.admissionEnquiry.create({data:{id:id(),tenantId:A.tid,name:'Synthetic applicant',phone:'0000000000'}});
  const date=new Date(Date.now()+60000).toISOString();
  await req(A,'admissions',p+'/crm/'+lead.id,'PATCH',{followUpAt:date,assignedToId:A.users.admissions.id,contacted:true});
  await req(B,'admissions',p+'/crm/'+lead.id,'PATCH',{followUpAt:date},404);
  await req(A,'admissions',p+'/crm/'+lead.id,'PATCH',{followUpAt:date,assignedToId:B.users.admissions.id},400);
  assert.equal((await req(A,'admissions',p+'/crm')).items[0].status,'contacted');
  assert.equal((await req(B,'admissions',p+'/crm')).items.length,0);
 });
 await t.test('student records and no-dues approval',async()=>{
  const r=await req(A,'student',p+'/development/mine','POST',{kind:'portfolio',title:'Test project',description:'Test'},201);
  assert.equal((await req(A,'student2',p+'/development/mine')).items.length,0);
  await req(B,'admin',p+'/development/'+r.id,'PATCH',{status:'verified'},404);
  await req(A,'placement',p+'/development/'+r.id,'PATCH',{status:'verified'});
  const c=await req(A,'student',p+'/development/mine','POST',{kind:'clearance'},201);
  await req(A,'placement',p+'/development/'+c.id,'PATCH',{status:'verified'},403);
  await req(A,'admin',p+'/development/'+c.id,'PATCH',{status:'verified'});
  assert.equal((await req(A,'student',p+'/development/mine')).clearance.clear,true);
  const download=async(c,role)=>fetch(root+p+'/development/mine/'+c.id+'/clearance-pdf',{headers:{'X-Tenant':A.slug,Authorization:'Bearer '+A.users[role].token}});
  const pdf=await download(c,'student');assert.equal(pdf.status,200);assert.equal(Buffer.from(await pdf.arrayBuffer()).subarray(0,4).toString(),'%PDF');
  assert.equal((await download(c,'student2')).status,404);
  assert.equal((await req(B,'admin',p+'/development/review')).items.length,0);
 });
 await t.test('clubs and one-time event check-in',async()=>{
  const club=await req(A,'admin',p+'/clubs','POST',{name:'Robotics',description:'Test club'},201);
  await req(B,'student',p+'/clubs/'+club.id+'/membership','PUT',{join:true},404);
  await req(A,'student',p+'/clubs/'+club.id+'/membership','PUT',{join:true});
  assert.equal((await req(A,'student',p+'/clubs')).items[0]._count.members,1);
  const e=await db.campusEvent.create({data:{id:id(),tenantId:A.tid,title:'Fixture',location:'Hall',startsAt:new Date(Date.now()-60000),endsAt:new Date(Date.now()+3600000),published:true,createdById:A.users.admin.id}});
  await db.campusEventRegistration.create({data:{id:id(),tenantId:A.tid,eventId:e.id,userId:A.users.student.id}});
  const ticket=await req(A,'student',p+'/event-tickets/'+e.id+'/token','POST',{});
  assert.ok(ticket.qr.startsWith('data:image/png'));
  await req(A,'student2',p+'/event-tickets/'+e.id+'/token','POST',{},404);
  await req(B,'admin',p+'/event-check-in','POST',{code:ticket.code},409);
  await req(A,'admin',p+'/event-check-in','POST',{code:ticket.code});
  await req(A,'admin',p+'/event-check-in','POST',{code:ticket.code},409);
  assert.ok((await req(A,'student',p+'/event-tickets')).items[0].checkedInAt);
 });
 await t.test('vendor isolation and clinic appointments',async()=>{
  await req(A,'admin',p+'/vendors','POST',{name:'Fixture vendor',category:'Lab'},201);
  assert.equal((await req(B,'admin',p+'/vendors')).items.length,0);
  const c=await req(A,'student',p+'/clinic/mine','POST',{scheduledAt:new Date(Date.now()+86400000).toISOString()},201);
  await req(B,'admin',p+'/clinic/'+c.id,'PATCH',{status:'confirmed'},404);
  await req(A,'admin',p+'/clinic/'+c.id,'PATCH',{status:'confirmed'});
  assert.equal((await req(A,'student2',p+'/clinic/mine')).items.length,0);
  assert.equal((await req(A,'student',p+'/clinic/mine')).items[0].status,'confirmed');
 });
 await t.test('wallet debit: same request, same charge, ownership and exact ledger balance',async()=>{
  const input={studentId:A.users.student.studentId,category:'printing',description:'Printing job',amountPaise:1500,requestKey:crypto.randomUUID()};
  await req(B,'accountant',p+'/service-charges','POST',input,404);
  const c=await req(A,'accountant',p+'/service-charges','POST',input,201);
  const dup=await req(A,'accountant',p+'/service-charges','POST',input,201);assert.equal(c.id,dup.id);
  await req(A,'student2',p+'/service-charges/'+c.id+'/pay','POST',{},404);
  await req(B,'student',p+'/service-charges/'+c.id+'/pay','POST',{},404);
  const paid=await Promise.all([1,2].map(()=>req(A,'student',p+'/service-charges/'+c.id+'/pay','POST',{})));
  for(const result of paid){assert.equal(result.id,c.id);assert.equal(result.status,'paid');}
  assert.equal(await db.auditLog.count({where:{tenantId:A.tid,action:'Campus service wallet payment',entityId:c.id}}),1);
  assert.equal((await db.wallet.findUnique({where:{tenantId_id:{tenantId:A.tid,id:A.walletId}}})).balancePaise,98500);
  assert.equal(await db.walletTransaction.count({where:{tenantId:A.tid,reference:'charge:'+c.id}}),1);
  await req(A,'accountant',p+'/service-charges/'+c.id+'/cancel','PATCH',{},409);
  const book=await db.libraryBook.create({data:{id:id(),tenantId:A.tid,title:'Fixture book'}});
  const fine=await db.libraryIssue.create({data:{id:id(),tenantId:A.tid,studentId:A.users.student.studentId,bookId:book.id,dueDate:new Date(),status:'returned',finePaise:500,fineState:'pending'}});
  await req(B,'student',p+'/library-fines/'+fine.id+'/pay','POST',{},404);
  const settled=await Promise.all([1,2].map(()=>req(A,'student',p+'/library-fines/'+fine.id+'/pay','POST',{})));
  for(const result of settled){assert.equal(result.id,fine.id);assert.equal(result.paid,true);}
  assert.equal(await db.walletTransaction.count({where:{tenantId:A.tid,reference:'fine:'+fine.id}}),1);
  assert.equal((await db.wallet.findUnique({where:{tenantId_id:{tenantId:A.tid,id:A.walletId}}})).balancePaise,98000);
 });
 await t.test('substitute, draft proposal and exam allocation',async()=>{
  const date=new Date(Date.now()+86400000*3);while(date.getUTCDay()===0)date.setUTCDate(date.getUTCDate()+1);
  const d=date.toISOString().slice(0,10),day=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'][date.getUTCDay()];
  const slot=await db.timetableSlot.create({data:{id:id(),tenantId:A.tid,branchId:A.branchId,subjectId:A.subjectId,facultyId:A.users.faculty.facultyId,year:1,semester:1,section:'A',day,periodNumber:1,startTime:'09:00',endTime:'09:50'}});
  await req(B,'admin',p+'/substitutions/options?slotId='+slot.id+'&date='+d,'GET',undefined,400);
  const result=await req(A,'admin',p+'/substitutions/options?slotId='+slot.id+'&date='+d);
  assert.equal(result.options[0].id,A.users.cover.facultyId);
  await req(A,'admin',p+'/substitutions','POST',{slotId:slot.id,date:d},201);
  assert.equal((await req(A,'student',p+'/substitutions/mine')).items.length,1);
  assert.equal((await req(B,'student',p+'/substitutions/mine')).items.length,0);
  const query='?branch='+A.branchId+'&year=1&semester=1&section=A';
  const proposal=await req(A,'admin','/timetable/draft/propose'+query,'POST',{periods:[{startTime:'08:00',endTime:'08:50'}],loads:[{subjectId:A.subjectId,count:2}]});
  assert.equal(proposal.slots.length,2);assert.equal(proposal.unplaced.length,0);
  await req(B,'admin','/timetable/draft/propose'+query,'POST',{periods:[{startTime:'08:00',endTime:'08:50'}],loads:[{subjectId:A.subjectId,count:2}]},404);
  const e=await db.exam.create({data:{id:id(),tenantId:A.tid,branchId:A.branchId,subjectId:A.subjectId,year:1,semester:1,name:'Fixture Exam',examType:'semester',date:new Date(d+'T00:00:00Z')}});
  const body={rooms:[{room:'Room A',capacity:2}]};
  await req(B,'exams',p+'/exam-allocation/'+e.id+'/preview','POST',body,404);
  assert.equal((await req(A,'exams',p+'/exam-allocation/'+e.id+'/preview','POST',body)).seats.length,2);
  await req(A,'exams',p+'/exam-allocation/'+e.id+'/commit','POST',{...body,confirm:true},201);
  await req(A,'exams',p+'/exam-allocation/'+e.id+'/commit','POST',{...body,confirm:true},409);
 });
});
