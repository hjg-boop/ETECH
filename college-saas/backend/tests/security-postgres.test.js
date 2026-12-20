const test=require('node:test'), assert=require('node:assert/strict'), crypto=require('crypto');
const enabled=Boolean(process.env.SECURITY_TEST_DATABASE_URL);
if(enabled) process.env.DATABASE_URL=process.env.SECURITY_TEST_DATABASE_URL;
test('PostgreSQL tenant boundaries and session revocation', {skip:!enabled}, async()=>{
 process.env.JWT_SECRET='test-college-'.repeat(4);
 const prisma=require('../services/db/prisma'), {protectPostgres}=require('../middleware/postgresAuthMiddleware');
 const sign=require('../utils/generateToken');
 const id=()=>crypto.randomBytes(12).toString('hex'), tenants=[id(),id()], users=[];
 const run=async(token,tenant)=>{
  let result={passed:false};
  const req={headers:{authorization:'Bearer '+token},tenant:{_id:tenant},baseUrl:'/api/staff-access',originalUrl:'/api/staff-access',method:'GET'};
  const res={status(n){result.status=n;return this;},json(x){result.body=x;return this;}};
  await protectPostgres(req,res,()=>{result={passed:true,user:req.user};});
  return result;
 };
 try {
  for(const t of tenants) await prisma.tenant.create({data:{id:t,name:'Security test',slug:'test-'+t}});
  for(const t of tenants) for(const role of ['admin','hod','faculty','accountant','student','parent','staff']) {
   const u=await prisma.user.create({data:{id:id(),tenantId:t,name:'Test',email:role+'@example.invalid',password:'hash',role}});
   users.push(u);
   const token=sign(u.id,role,t,{version:u.tokenVersion});
   assert.equal((await run(token,t)).passed,true);
   assert.equal((await run(token,tenants.find(x=>x!==t))).passed,false);
   assert.equal(await prisma.user.findFirst({where:{tenantId:tenants.find(x=>x!==t),id:u.id}}),null);
  }
  const u=users[0], token=sign(u.id,u.role,u.tenantId,{version:u.tokenVersion});
  await prisma.user.update({where:{id:u.id},data:{password:'changed'}});
  assert.equal((await run(token,u.tenantId)).passed,false);
  const fresh=await prisma.user.findUnique({where:{id:u.id}});
  const t2=sign(u.id,u.role,u.tenantId,{version:fresh.tokenVersion});
  await prisma.user.update({where:{id:u.id},data:{role:'hod'}});
  assert.equal((await run(t2,u.tenantId)).passed,false);
  const f=await prisma.user.findUnique({where:{id:u.id}});
  const t3=sign(u.id,f.role,u.tenantId,{version:f.tokenVersion});
  await prisma.user.update({where:{id:u.id},data:{status:'inactive'}});
  assert.equal((await run(t3,u.tenantId)).passed,false);
 } finally {
  await prisma.tenant.deleteMany({where:{id:{in:tenants}}});await prisma.$disconnect();
 }
});
