const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto");
test("student and parent service eligibility, transactional fee/allocation changes, two colleges",async t=>{
 assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES,"YES");
 process.env.NODE_ENV="test";process.env.JWT_SECRET=crypto.randomBytes(32).toString("hex");
 const db=require("../../services/db/prisma"),app=require("../../server"),sign=require("../../utils/generateToken"),{newId}=require("../../services/db/id");
 const year="2026-27",tenants=[];
 for(let n=0;n<2;n++){
   const id=newId(),slug="services-"+id;
   await db.tenant.create({data:{id,slug,name:"Synthetic "+n,status:"active",plan:"enterprise"}});
   await db.collegeSettings.create({data:{tenantId:id,currentAcademicYear:year}});
   const department=await db.department.create({data:{id:newId(),tenantId:id,name:"Science",code:"SCI"}});
   const branch=await db.branch.create({data:{id:newId(),tenantId:id,departmentId:department.id,name:"Science",code:"SCI"}});
   const user=async(role,suffix)=>db.user.create({data:{id:newId(),tenantId:id,role,name:"Synthetic "+suffix,email:suffix+"@example.invalid",password:"unusable"}});
   const admin=await user("admin","admin"),parent=await user("parent","parent"),warden=await user("staff","warden");
   await db.staffWorkspaceGrant.create({data:{tenantId:id,userId:warden.id,workspace:"hostel_warden",permissions:[]}});
   const students=[];
   for(const [index,residence,usesCollegeBus] of [[0,"hosteller",true],[1,"day_scholar",false],[2,"day_scholar",true],[3,"hosteller",false],[4,"day_scholar",false]]){
     const u=await user("student","student"+index);
     const student=await db.student.create({data:{id:newId(),tenantId:id,userId:u.id,branchId:branch.id,rollNumber:"26SCI00"+index,year:1,semester:1,residence,usesCollegeBus}});
     if(index!==4)await db.parentChild.create({data:{tenantId:id,parentId:parent.id,studentId:student.id}});
     students.push({...student,user:u});
   }
   const hostel=await db.hostel.create({data:{id:newId(),tenantId:id,name:"Synthetic hostel",type:"Boys"}});
   const room=await db.hostelRoom.create({data:{id:newId(),tenantId:id,hostelId:hostel.id,roomNumber:"A",capacity:10}});
   const bus=await db.bus.create({data:{id:newId(),tenantId:id,busNumber:"B1",routeName:"Campus"}});
   for(const [category,defaultAmount] of [["college",1000],["hostel",200],["transport",100]])await db.feeHead.create({data:{id:newId(),tenantId:id,category,name:category,academicYear:year,defaultAmount,createdById:admin.id}});
   // Legacy inconsistent day scholar with allocation: effective hostel access is allowed but flagged.
   await db.hostelOccupancy.create({data:{tenantId:id,roomId:room.id,studentId:students[4].id}});
   tenants.push({id,slug,admin,parent,warden,students,hostel,room,bus});
 }
 const server=app.listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r));
 t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect();});
 async function call(tenant,user,path,body,method=body?"POST":"GET"){
   const res=await fetch("http://127.0.0.1:"+server.address().port+"/api"+path,{method,headers:{"X-Tenant":tenant.slug,Authorization:"Bearer "+sign(user.id,user.role,tenant.id,{version:user.tokenVersion}),"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
   return {status:res.status,data:await res.json()};
 }
 const [a,b]=tenants;
 for(const tenant of tenants){
   for(const [i,h,bus] of [[0,true,true],[1,false,false],[2,false,true],[3,true,false],[4,true,false]]){
     const s=tenant.students[i],u=s.user;
     assert.equal((await call(tenant,u,"/hostel/mine")).status,h?200:403);
     assert.equal((await call(tenant,u,"/hostel/complaints/mine")).status,h?200:403);
     assert.equal((await call(tenant,u,"/transport/mine/location")).status,bus?200:403);
     assert.equal((await call(tenant,u,"/transport/mine")).status,bus?200:403);
     assert.equal((await call(tenant,u,"/auth/me")).data.data.profile._count.hostelOccupancies,i===4?1:0);
     const parentPath="/parent/children/"+s.id;
     assert.equal((await call(tenant,tenant.parent,parentPath+"/hostel")).status,i===4||!h?403:200);
     assert.equal((await call(tenant,tenant.parent,parentPath+"/bus")).status,i===4||!bus?403:200);
     if(i!==4){const overview=(await call(tenant,tenant.parent,parentPath+"/overview")).data.data;assert.equal(overview.hostelEnabled,h);assert.equal(overview.busEnabled,bus);}
   }
   const checks=await call(tenant,tenant.warden,"/hostel/service-checks");
   assert.equal(checks.status,200);
   assert.ok(checks.data.data.items.some(s=>s.id===tenant.students[4].id&&s.warnings.some(w=>w.includes("Day scholar"))));
   assert.ok(checks.data.data.items.every(s=>tenant.students.some(child=>child.id===s.id)));
   assert.equal((await call(tenant,tenant.students[1].user,"/hostel/service-checks")).status,403);
 }
 const legacy=a.students[4];
 assert.equal((await call(a,a.admin,"/students/"+legacy.id,{residence:"day_scholar",usesCollegeBus:false,name:"Synthetic edited"},"PUT")).status,200);
 assert.equal(await db.hostelOccupancy.count({where:{tenantId:a.id,studentId:legacy.id}}),1);
 assert.equal((await call(a,a.admin,"/students/"+legacy.id,{residence:"day_scholar",reconcileServices:true},"PUT")).status,200);
 assert.equal(await db.hostelOccupancy.count({where:{tenantId:a.id,studentId:legacy.id}}),0);
 assert.equal(await db.hostelOccupancy.count({where:{tenantId:b.id,studentId:b.students[4].id}}),1);
 const s=a.students[1],foreign=b.students[1];
 const roomPath="/hostel/"+a.hostel.id+"/rooms/"+a.room.id+"/allocate";
 assert.equal((await call(a,a.warden,roomPath,{studentId:foreign.id})).status,404);
 assert.equal((await call(a,a.admin,"/transport/allocate",{student:foreign.id,bus:a.bus.id})).status,404);
 assert.equal((await call(a,a.parent,"/parent/children/"+b.students[0].id+"/hostel")).status,403);
 assert.equal((await call(a,a.parent,"/parent/children/"+b.students[0].id+"/bus")).status,403);
 assert.equal((await call(a,a.admin,"/students/"+foreign.id,{residence:"hosteller"},"PUT")).status,404);
 assert.equal((await call(a,a.warden,roomPath,{studentId:s.id})).status,200);
 assert.equal((await call(a,a.warden,roomPath,{studentId:s.id})).status,409);
 assert.equal((await call(a,a.admin,"/transport/allocate",{student:s.id,bus:a.bus.id})).status,201);
 let account=await db.studentFeeAccount.findFirstOrThrow({where:{tenantId:a.id,studentId:s.id,academicYear:year},include:{heads:true}});
 assert.equal(Number(account.totalAmount),1300);assert.equal(account.hostelOpted,true);assert.equal(account.transportOpted,true);
 const hostelHead=account.heads.find(h=>h.category==="hostel");
 // A recorded paid charge must survive a profile change. A real payment row
 // also prevents deletion via the database's restrictive foreign key.
 await db.$transaction(async tx=>{
   await tx.payment.create({data:{id:newId(),tenantId:a.id,studentId:s.id,accountId:account.id,headId:hostelHead.id,category:"hostel",feeHeadLabel:"hostel",feeAmount:200,amount:100,receiptNumber:"SYNTHETIC-1",academicYear:year,collectedById:a.admin.id}});
   await tx.feeAccountHead.update({where:{tenantId_id:{tenantId:a.id,id:hostelHead.id}},data:{paid:100}});
   await tx.studentFeeAccount.update({where:{tenantId_id:{tenantId:a.id,id:account.id}},data:{paidAmount:100}});
 });
 const result=await call(a,a.admin,"/students/"+s.id,{residence:"day_scholar",usesCollegeBus:false},"PUT");
 assert.equal(result.status,200);assert.ok(result.data.warnings.some(w=>w.includes("Hostel fee retained")));
 account=await db.studentFeeAccount.findFirstOrThrow({where:{tenantId:a.id,studentId:s.id,academicYear:year},include:{heads:true}});
 assert.equal(account.heads.some(h=>h.category==="transport"),false);assert.equal(Number(account.totalAmount),1200);
 assert.equal(Number(account.heads.find(h=>h.category==="hostel").paid),100);assert.equal(account.hostelOpted,false);
 assert.equal(await db.hostelOccupancy.count({where:{tenantId:a.id,studentId:s.id}}),0);
 assert.equal(await db.transportAllocation.count({where:{tenantId:a.id,studentId:s.id}}),0);
 assert.equal((await call(a,s.user,"/hostel/mine")).status,403);assert.equal((await call(a,s.user,"/transport/mine")).status,403);
 assert.equal((await call(a,a.parent,"/parent/children/"+s.id+"/hostel")).status,403);
 assert.ok(await db.auditLog.count({where:{tenantId:a.id,entityId:s.id,module:"student-services"}})>=3);
 assert.equal(await db.auditLog.count({where:{tenantId:b.id,entityId:s.id,module:"student-services"}}),0);
 const list=(await call(a,a.admin,"/students")).data.data;
 assert.ok(list.find(row=>row.id===s.id).serviceWarnings.some(w=>w.includes("Hostel fee retained")));
 const accountView=(await call(a,a.admin,"/fees/accounts/student/"+s.id+"?academicYear="+year)).data.data;
 assert.ok(accountView.student.serviceWarnings.some(w=>w.includes("Hostel fee retained")));
 assert.equal((await call(a,a.admin,"/fees/accounts/student/"+foreign.id)).status,404);
 assert.equal((await db.student.findFirstOrThrow({where:{tenantId:b.id,id:foreign.id}})).residence,"day_scholar");
 assert.equal(await db.hostelOccupancy.count({where:{tenantId:b.id,studentId:foreign.id}}),0);
});
