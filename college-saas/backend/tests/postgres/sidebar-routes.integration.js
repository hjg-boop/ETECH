const test=require("node:test"),assert=require("node:assert/strict"),crypto=require("node:crypto");
test("staff approvals, initial settings races and unmatched paths keep tenant boundaries",async t=>{
 assert.equal(process.env.CONFIRM_DISPOSABLE_POSTGRES,"YES");
 process.env.NODE_ENV="test";process.env.JWT_SECRET=crypto.randomBytes(32).toString("hex");
 const db=require("../../services/db/prisma"),app=require("../../server"),sign=require("../../utils/generateToken"),{newId}=require("../../services/db/id");
 const tenants=[];
 for(let n=0;n<2;n++){
  const id=newId(),slug="route-"+id;
  await db.tenant.create({data:{id,slug,name:"Synthetic "+n,status:"active",plan:"enterprise"}});
  const admin=await db.user.create({data:{id:newId(),tenantId:id,role:"admin",name:"Admin fixture",email:"admin@example.invalid",password:"unusable"}});
  const staff=await db.user.create({data:{id:newId(),tenantId:id,role:"staff",name:"Staff fixture",email:"staff@example.invalid",password:"unusable"}});
  const flow=await db.approvalWorkflow.create({data:{id:newId(),tenantId:id,name:"Test workflow "+n,key:"workflow",steps:[{title:"Admin review",role:"admin"}],active:true}});
  tenants.push({id,slug,admin,staff,flow});
 }
 const server=app.listen(0,"127.0.0.1");await new Promise(r=>server.once("listening",r));
 t.after(async()=>{await new Promise(r=>server.close(r));await db.$disconnect();});
 async function call(tenant,user,route,body,method=body?"POST":"GET"){
  const res=await fetch("http://127.0.0.1:"+server.address().port+"/api"+route,{method,headers:{"X-Tenant":tenant.slug,Authorization:"Bearer "+sign(user.id,user.role,tenant.id,{version:user.tokenVersion}),"Content-Type":"application/json"},body:body?JSON.stringify(body):undefined});
  return {status:res.status,data:await res.json()};
 }
 const [a,b]=tenants;
 for(const tenant of tenants){
  const settings=await Promise.all(Array.from({length:5},()=>call(tenant,tenant.admin,"/settings/site")));
  assert.ok(settings.every(r=>r.status===200));
  assert.equal(await db.collegeSettings.count({where:{tenantId:tenant.id}}),1);
  const list=await call(tenant,tenant.staff,"/approval-workflows/workflows/active");
  assert.equal(list.status,200);assert.deepEqual(list.data.data.map(x=>x.id),[tenant.flow.id]);
  assert.equal((await call(tenant,tenant.staff,"/approval-workflows/requests/mine")).status,200);
  assert.equal((await call(tenant,tenant.staff,"/approval-workflows/requests/inbox")).status,200);
  assert.equal((await call(tenant,tenant.staff,"/approval-workflows/workflows")).status,403);
 }
 const denied=await call(a,a.staff,"/approval-workflows/requests",{workflowId:b.flow.id,title:"Test",description:"Synthetic request"});
 assert.equal(denied.status,404);
 assert.equal(await db.approvalCase.count({where:{tenantId:b.id}}),0);
 const missing=await call(a,a.admin,"/no-such-endpoint");
 assert.equal(missing.status,404);assert.equal(missing.data.code,"ROUTE_NOT_FOUND");
});
