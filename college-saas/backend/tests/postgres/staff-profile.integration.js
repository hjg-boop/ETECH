const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
test('staff profile: every role self-only, approvals, masked private fields, salary permissions, two tenants',async t=>{
 assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES,'YES');
 process.env.NODE_ENV='test';process.env.JWT_SECRET=crypto.randomBytes(32).toString('hex');
 const db=require('../../services/db/prisma'),app=require('../../server'),sign=require('../../utils/generateToken'),{newId}=require('../../services/db/id');
 const roles=['admin','hod','faculty','accountant','staff','principal','vice_principal','hostel_warden','transport_manager','librarian','admission_officer','examination_cell','placement_officer','hr_manager','website_manager','receptionist','maintenance_support','canteen_staff','student','parent'];
 const fixtures=[];
 for(let n=0;n<2;n++){
   const id=newId(),slug='staff-profile-'+id;await db.tenant.create({data:{id,slug,name:'Synthetic college',status:'active',plan:'enterprise'}});
   const department=await db.department.create({data:{id:newId(),tenantId:id,name:'Science',code:'SCI'}}),otherDept=await db.department.create({data:{id:newId(),tenantId:id,name:'Other',code:'OTHER'}});
   const users={};for(const role of roles){
    const direct=['admin','hod','faculty','accountant','student','parent','staff'].includes(role),u=await db.user.create({data:{id:newId(),tenantId:id,role:direct?role:'staff',name:'Synthetic '+role,email:role+'@example.invalid',password:'unusable',departmentId:role==='faculty'||role==='hod'?department.id:otherDept.id}});
    users[role]=u;
    if(!direct)await db.staffWorkspaceGrant.create({data:{tenantId:id,userId:u.id,workspace:role,permissions:role==='principal'?['attendance','payroll_review']:[]}});
    if(role==='faculty')await db.faculty.create({data:{id:newId(),tenantId:id,userId:u.id,employeeId:'T001',departmentId:department.id}});
   }
   const month='2026-01',staff=users.staff;
   await db.staffShift.create({data:{id:newId(),tenantId:id,userId:staff.id,day:new Date('2026-01-10'),startTime:'09:00',endTime:'17:00'}});
   await db.staffAttendance.create({data:{id:newId(),tenantId:id,userId:staff.id,day:new Date('2026-01-10'),checkedInAt:new Date('2026-01-10T03:45:00Z'),checkedOutAt:new Date('2026-01-10T12:00:00Z')}});
   const slip=await db.facultyPayslip.create({data:{id:newId(),tenantId:id,staffUserId:staff.id,month,employeeName:'Synthetic employee',employeeCode:'S001',basic:'20000',allowances:'2000',deductions:'1000',netPay:'21000',publishedAt:new Date(),calculation:{attendance:{scheduledDays:20,paidDays:19},statutory:[]}}});
   fixtures.push({id,slug,users,department,otherDept,slip});
 }
 const [a,b]=fixtures,server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect()});
 async function request(x,role,path,body,method=body?'POST':'GET',raw=false){
  const u=x.users[role],headers={'X-Tenant':x.slug,Authorization:'Bearer '+sign(u.id,u.role,x.id,{version:u.tokenVersion})};
  if(body&&!(body instanceof FormData))headers['Content-Type']='application/json';
  const r=await fetch('http://127.0.0.1:'+server.address().port+'/api'+path,{method,headers,body:body instanceof FormData?body:body?JSON.stringify(body):undefined});
  return {status:r.status,data:raw?Buffer.from(await r.arrayBuffer()):await r.json()};
 }
 for(const role of roles){
  const r=await request(a,role,'/staff-profile/mine?month=2026-01');
  if(['admin','student','parent'].includes(role)){assert.equal(r.status,403,role);continue;}
  assert.equal(r.status,200,role+': '+JSON.stringify(r.data));assert.equal(r.data.data.user.id,a.users[role].id);assert.equal(r.data.data.exitVisible,false);
  const own=await request(a,role,'/payroll/mine');assert.equal(own.status,200,role);assert.ok(own.data.data.every(s=>s.staffUserId===a.users[role].id||role==='faculty'));
  if(role!=='staff')assert.equal((await request(a,role,'/payroll/'+a.slip.id+'/pdf',undefined,'GET',true)).status,404);
  const salary=await request(a,role,'/staff-profile/summary?month=2026-01&salary=true');
  assert.equal(salary.status,['accountant','principal','hr_manager'].includes(role)?200:403,role);
  const summary=await request(a,role,'/staff-profile/summary?month=2026-01');
  assert.equal(summary.status,['principal','hod'].includes(role)?200:403,role);
  if(role==='hod'){assert.ok(summary.data.data.rows.every(u=>['hod','faculty'].includes(u.role)));assert.ok(!JSON.stringify(summary.data).includes('netPay'))}
 }
 const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Kolkata',dateStyle:'short'}).format(new Date());
 const options=await request(a,'hr_manager','/extended-operations/employee-options');assert.equal(options.status,200);assert.ok(options.data.data.some(u=>u._id===a.users.faculty.id));assert.ok(!options.data.data.some(u=>u._id===b.users.faculty.id));
 const shift={userId:a.users.faculty.id,day:date,startTime:'09:00',endTime:'17:00'};
 assert.equal((await request(a,'hr_manager','/advanced-campus/shifts',shift,'PUT')).status,200);
 assert.equal((await request(b,'hr_manager','/advanced-campus/shifts',shift,'PUT')).status,404);
 assert.equal((await request(a,'faculty','/advanced-campus/shifts/mine')).status,200);
 assert.equal((await request(a,'faculty','/extended-operations/employee-options')).status,403);
 const self=await request(a,'staff','/staff-profile/mine?month=2026-01');assert.equal(self.data.data.attendance.daysWorked,1);assert.equal(self.data.data.attendance.lateMarks,1);assert.equal(self.data.data.attendance.lossOfPayDays,1);assert.equal(self.data.data.salaryYtd.net,'21000.00');
 assert.equal((await request(a,'staff','/payroll/'+a.slip.id+'/pdf',undefined,'GET',true)).status,200);
 assert.equal((await request(b,'staff','/payroll/'+a.slip.id+'/pdf',undefined,'GET',true)).status,404);
 const image=new FormData();image.set('photo',new Blob([Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jNn0AAAAASUVORK5CYII=','base64')],{type:'image/png'}),'synthetic.png');
 const photo=await request(a,'faculty','/auth/photo',image);assert.equal(photo.status,200,JSON.stringify(photo.data));
 const photoUrl=new URL(photo.data.data.url);assert.ok(photoUrl.searchParams.has('sig'));
 assert.equal((await fetch(photoUrl)).status,200);
 photoUrl.search='';assert.equal((await fetch(photoUrl)).status,403);
 assert.equal(await db.auditLog.count({where:{tenantId:a.id,userId:a.users.faculty.id,action:'Updated profile photo'}}),1);
 assert.equal((await request(a,'faculty','/staff-profile/mine/contact',{phone:'9876543210',name:'Unauthorized'},'PATCH')).status,200);
 assert.notEqual((await db.user.findUnique({where:{id:a.users.faculty.id}})).name,'Unauthorized');
 const change=await request(a,'faculty','/staff-profile/mine/changes',{field:'bank_account',value:'123456789012'});assert.equal(change.status,201,JSON.stringify(change.data));
 assert.equal(change.data.data.displayValue,'•••• 9012');assert.ok(!JSON.stringify(change.data).includes('123456789012'));
 const id=change.data.data.id;
 assert.equal((await request(b,'admin','/staff-profile/requests/'+id,{decision:'approved'},'PATCH')).status,404);
 assert.equal((await request(a,'hod','/staff-profile/requests/'+id,{decision:'approved'},'PATCH')).status,403);
 const queue=await request(a,'admin','/staff-profile/requests');assert.ok(!JSON.stringify(queue.data).includes('123456789012'));
 assert.equal((await request(a,'admin','/staff-profile/requests/'+id,{decision:'approved'},'PATCH')).status,200);
 const profile=await request(a,'faculty','/staff-profile/mine');assert.equal(profile.data.data.user.staffPersonalProfile.bankLast4,'9012');assert.ok(!JSON.stringify(profile.data).includes('bankAccountEnc'));
 const stored=await db.staffPersonalProfile.findUnique({where:{tenantId_userId:{tenantId:a.id,userId:a.users.faculty.id}}});assert.notEqual(stored.bankAccountEnc,'123456789012');
 const name=await request(a,'faculty','/staff-profile/mine/changes',{field:'name',value:'Approved synthetic name'});
 assert.equal((await db.user.findUnique({where:{id:a.users.faculty.id}})).name,'Synthetic faculty');
 assert.equal((await request(a,'admin','/staff-profile/requests/'+name.data.data.id,{decision:'approved'},'PATCH')).status,200);
 assert.equal((await db.user.findUnique({where:{id:a.users.faculty.id}})).name,'Approved synthetic name');
 const proposal=await request(a,'staff','/staff-profile/mine/changes',{field:'salary',value:'30000'});
 assert.equal((await request(a,'admin','/staff-profile/requests/'+proposal.data.data.id,{decision:'approved'},'PATCH')).status,200);
 assert.equal((await db.facultyPayslip.findUnique({where:{id:a.slip.id}})).netPay.toFixed(2),'21000.00');
 assert.equal((await request(a,'admin','/staff-profile/settings',{staffSelfExitEnabled:true},'PUT')).status,200);
 assert.equal((await request(a,'staff','/staff-profile/mine')).data.data.exitVisible,true);
 assert.equal((await request(b,'staff','/staff-profile/mine')).data.data.exitVisible,false);
 assert.ok(await db.auditLog.count({where:{tenantId:a.id,module:'staff_profile'}})>=6);
});
