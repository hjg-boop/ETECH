'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
test('ERP column mapping, atomic commit, opening fee balance, tenant isolation and import replay',async t=>{
 assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES,'YES');
 process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');
 const db=require('../../services/db/prisma'),app=require('../../server'),sign=require('../../utils/generateToken'),{newId}=require('../../services/db/id');
 const fixtures=[];
 for(let n=0;n<2;n++){
  const id=newId(),slug='import-'+id;await db.tenant.create({data:{id,slug,name:'Synthetic',status:'active',plan:'enterprise'}});
  const admin=await db.user.create({data:{id:newId(),tenantId:id,name:'Admin',email:'admin@example.invalid',password:'unusable',role:'admin'}});
  const staff=await db.user.create({data:{id:newId(),tenantId:id,name:'Staff',email:'staff@example.invalid',password:'unusable',role:'staff'}});
  const d=await db.department.create({data:{id:newId(),tenantId:id,name:'Computing',code:'CSE'}});
  await db.branch.create({data:{id:newId(),tenantId:id,name:'Computer science',code:n?'OTHER':'CSE',departmentId:d.id,totalYears:4,termsPerYear:2}});
  for(const [label,isCurrent] of [['2025-26',false],['2026-27',true]])await db.academicYear.create({data:{id:newId(),tenantId:id,label,isCurrent}});
  fixtures.push({id,slug,admin,staff});
 }
 const [a,b]=fixtures,server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect();});
 async function post(x,action,kind,csv,mapping={},digest='',role='admin'){
  const form=new FormData();form.set('file',new Blob([csv],{type:'text/csv'}),'export.csv');form.set('kind',kind);form.set('mapping',JSON.stringify(mapping));form.set('digest',digest);
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/api/erp-import/'+action,{method:'POST',headers:{'X-Tenant':x.slug,Authorization:'Bearer '+sign(x[role].id,x[role].role,x.id,{version:0})},body:form});return {status:r.status,body:await r.json()};
 }
 const data='StudentName,Email,RollNumber,BranchCode,Year,Semester,Section,AdmissionYear,ResidenceType,UsesCollegeBus\nSample,student@example.invalid,25CSE001,CSE,2,3,A,2025,Hosteller,Yes';
 assert.equal((await post(a,'columns','students',data)).status,200);
 assert.equal((await post(a,'preview','students',data,{Name:'StudentName'},'','staff')).status,403);
 const bad=await post(b,'preview','students',data,{Name:'StudentName'});assert.equal(bad.status,200);assert.equal(bad.body.data.rejected,1);
 const result=await post(a,'preview','students',data,{Name:'StudentName'});assert.equal(result.status,200,JSON.stringify(result.body));assert.equal(result.body.data.validCount,1);assert.equal(await db.student.count({where:{tenantId:a.id}}),0);
 assert.equal((await post(a,'commit','students',data,{Name:'StudentName'},'tampered')).status,409);
 const committed=await post(a,'commit','students',data,{Name:'StudentName'},result.body.data.digest);assert.equal(committed.status,200,JSON.stringify(committed.body));assert.equal(committed.body.data.imported,1);
 const replay=await post(a,'commit','students',data,{Name:'StudentName'},result.body.data.digest);assert.equal(replay.body.data.replayed,true);
 const child=await db.student.findFirst({where:{tenantId:a.id,rollNumber:'25CSE001'}});assert.equal(child.residence,'hosteller');assert.equal(child.usesCollegeBus,true);
 const check=await db.user.findFirst({where:{tenantId:a.id,id:child.userId}});assert.equal(check.mustChangePassword,true);
 async function importKind(kind,csv,x=a){const p=await post(x,'preview',kind,csv);assert.equal(p.status,200,JSON.stringify(p.body));assert.equal(p.body.data.validCount,1,JSON.stringify(p.body));const r=await post(x,'commit',kind,csv,{},p.body.data.digest);assert.equal(r.status,200,JSON.stringify(r.body));}
 await importKind('parents','Name,Email,Phone,ChildRollNumber\nParent,parent@example.invalid,9876543210,25CSE001');
 await importKind('staff','Name,Email,Role,DepartmentCode,EmployeeId\nTeacher,teacher@example.invalid,faculty,CSE,T001');
 await importKind('fees','RollNumber,AcademicYear,OutstandingBalance\n25CSE001,2025-26,1250.25');
 const balance=await require('../../modules/finance/controllers/feeController').ensureFeeAccount(a.id,child.id,'2025-26',a.admin.id);
 assert.equal(balance.totalAmount.toFixed(2),'1250.25');assert.equal(balance.heads.length,1);assert.equal(balance.importedOpeningBalance,true);
 const foreign=await post(b,'preview','fees','RollNumber,AcademicYear,OutstandingBalance\n25CSE001,2025-26,1250.25');assert.equal(foreign.body.data.rejected,1);
 assert.equal(await db.erpImportBatch.count({where:{tenantId:a.id}}),4);assert.equal(await db.erpImportBatch.count({where:{tenantId:b.id}}),0);
 assert.equal(await db.payment.count({where:{tenantId:a.id}}),0);
});
