const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
test('scholarship payment bounds, idempotent awards, receipts and tenant isolation',async t=>{
 assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES,'YES');
 process.env.NODE_ENV='test';process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');
 const db=require('../../services/db/prisma'),app=require('../../server'),{newId}=require('../../services/db/id');
 const sign=require('../../utils/generateToken'),{readFunding,headAllocation}=require('../../modules/finance/services/scholarshipAllocation');
 const tenants=[];
 for(let i=0;i<2;i++){
  const tenantId=newId(),slug='scholarship-'+tenantId;
  await db.tenant.create({data:{id:tenantId,slug,name:'Synthetic',status:'active',plan:'enterprise'}});
  const admin=await db.user.create({data:{id:newId(),tenantId,name:'Admin',email:'admin@example.invalid',password:'fixture',role:'admin'}});
  const user=await db.user.create({data:{id:newId(),tenantId,name:'Student',email:'student@example.invalid',password:'fixture',role:'student'}});
  const dep=await db.department.create({data:{id:newId(),tenantId,name:'Engineering',code:'ENG'}});
  const branch=await db.branch.create({data:{id:newId(),tenantId,departmentId:dep.id,name:'Computer Science',code:'CSE'}});
  const student=await db.student.create({data:{id:newId(),tenantId,userId:user.id,branchId:branch.id,rollNumber:'001',year:1,semester:1}});
  const account=await db.studentFeeAccount.create({data:{id:newId(),tenantId,studentId:student.id,academicYear:'2026-27',totalAmount:1000}});
  const head=await db.feeAccountHead.create({data:{id:newId(),tenantId,accountId:account.id,category:'college',label:'College fee',amount:1000}});
  tenants.push({tenantId,slug,admin,student,account,head});
 }
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect();});
 const [a,b]=tenants;
 async function request(tenant,path,body,method='POST',headers={}){
  const token=sign(tenant.admin.id,'admin',tenant.tenantId,{version:0});
  const response=await fetch('http://127.0.0.1:'+server.address().port+'/api/fees'+path,{method,headers:{Authorization:'Bearer '+token,'X-Tenant':tenant.slug,'Content-Type':'application/json',...headers},body:body?JSON.stringify(body):undefined});
  return {status:response.status,data:response.headers.get('content-type')?.includes('json')?await response.json():await response.text()};
 }
 const body={schemeName:'Synthetic grant',awardedAmount:700,receivedAmount:600};
 const path='/accounts/'+a.account.id+'/scholarships',headers={'Idempotency-Key':'award-test-reference-0001'};
 assert.equal((await request(a,path,body,'POST',headers)).status,201);
 assert.equal((await request(a,path,body,'POST',headers)).status,201);
 assert.equal(await db.scholarshipAward.count({where:{tenantId:a.tenantId,accountId:a.account.id}}),1);
 assert.equal((await request(b,path,body,'POST',headers)).status,404);
 assert.equal(headAllocation(await readFunding(db,a.tenantId,a.account.id))[0].balance,400);
 const payment={student:a.student.id,headId:a.head.id,amount:401,academicYear:'2026-27'};
 assert.equal((await request(a,'/payments',payment)).status,400);
 const ref={'Idempotency-Key':'manual-payment-test-0001'};
 const first=await request(a,'/payments',{...payment,amount:100},'POST',ref);
 assert.equal(first.status,201,JSON.stringify(first.data));
 const repeat=await request(a,'/payments',{...payment,amount:100},'POST',ref);
 assert.equal(repeat.status,201,JSON.stringify(repeat.data));
 assert.equal(repeat.data.data.payment.id,first.data.data.payment.id);
 assert.equal((await request(a,'/payments',{...payment,amount:101},'POST',ref)).status,409);
 assert.equal((await request(b,'/payments',{...payment,amount:100},'POST',ref)).status,404);
 assert.equal(headAllocation(await readFunding(db,a.tenantId,a.account.id))[0].balance,300);
 const paid=await request(a,'/payments',{...payment,amount:300},'POST',{'Idempotency-Key':'manual-payment-test-0002'});
 assert.equal(paid.status,201,JSON.stringify(paid.data));
 assert.equal(headAllocation(await readFunding(db,a.tenantId,a.account.id))[0].balance,0);
 assert.equal(await db.payment.count({where:{tenantId:a.tenantId,accountId:a.account.id}}),2);
 const row=await db.payment.findFirst({where:{tenantId:a.tenantId,accountId:a.account.id,requestKey:'manual-payment-test-0002'}});
 assert.equal(Number(row.scholarshipApplied),600);assert.equal(Number(row.balanceAfter),0);
 const exported=await request(a,'/reports/defaulters.csv?academicYear=2026-27',undefined,'GET');
 assert.equal(exported.status,200);assert.equal(exported.data.split('\r\n').filter(Boolean).length,1);
});
