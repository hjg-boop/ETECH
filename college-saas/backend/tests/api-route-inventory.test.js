const test=require("node:test");
const assert=require("node:assert/strict");
process.env.NODE_ENV="test";
process.env.CLIENT_URL="http://localhost:5173";
test("registered Express routes match literal methods in frontend calls",()=>{
 const {routes,calls}=require("../scripts/audit-api-routes").inventory();
 assert.ok(routes.length>600 && calls.length>450);
 assert.deepEqual(calls.filter(c=>c.status==="unmatched-literal"),[]);
});
test("missing route is distinguishable from a missing record",()=>{
 const {notFound,errorHandler}=require("../middleware/errorMiddleware");
 let status;let output;
 const res={status(n){status=n;this.statusCode=n;return this;},json(value){output=value;}};
 notFound({},res,error=>errorHandler(error,{},res,()=>{}));
 assert.equal(status,404);assert.equal(output.code,"ROUTE_NOT_FOUND");
 errorHandler(Object.assign(Error("Student not found"),{statusCode:404}),{},res,()=>{});
 assert.equal(output.code,undefined);
});

test("the frontend API contract matches the actual registered routes and migrations",()=>{
 const {verifyManifest,manifest}=require("../scripts/audit-api-routes");
 assert.equal(verifyManifest(),true,"Regenerate the frontend contract after auditing route or migration changes");
 const data=manifest();
 assert.match(data.routeRevision,/^[0-9a-f]{24}$/);
 assert.match(data.schemaRevision,/^[0-9a-f]{12}$/);
});
test("route revision changes on method, path, mount or registration-order changes",()=>{
 const express=require("express");
 const {routeRevision}=require("../services/routeContract");
 function fingerprint(method="get",route="/student",mount="/api",reverse=false){
  const app=express(), r=express.Router();
  if(reverse)r.get("/other",()=>{});
  r[method](route,()=>{});
  if(!reverse)r.get("/other",()=>{});
  app.use(mount,r);
  return routeRevision(app._router.stack);
 }
 const base=fingerprint();
 assert.equal(base,fingerprint());
 assert.notEqual(base,fingerprint("post"));
 assert.notEqual(base,fingerprint("get","/faculty"));
 assert.notEqual(base,fingerprint("get","/student","/other"));
 assert.notEqual(base,fingerprint("get","/student","/api",true));
});
test("historically missing mentor, leave, concession and canteen routes are registered",()=>{
 const {registered}=require("../services/routeContract");
 const routes=registered(require("../server")._router.stack);
 const examples=[
  ["GET","/academic-duties"],["GET","/academic-duties/students"],
  ["POST","/academic-duties"],["PATCH","/academic-duties/fixture/end"],
  ["GET","/student-life/mentor/checkins"],["POST","/student-life/mentor/checkins"],
  ["GET","/student-life/leaves/review"],["POST","/student-life/leaves/fixture/review"],
  ["GET","/fees/concessions"],["POST","/fees/concessions/fixture/review"],
  ["GET","/canteen/wallet"],["POST","/canteen/topups"],["GET","/canteen/orders"]
 ];
 for(const [method,path] of examples)
  assert.ok(routes.some(r=>r.matches("/api"+path,method)),method+" "+path+" missing");
});
test("health and readiness expose the same contract and direct 503 when unready",async()=>{
 const app=require("../server");
 const health=require("../services/health");
 const expected=require("../scripts/audit-api-routes").manifest();
 const original=health.status;
 let current=true;
 health.status=async()=>({current,schemaRevision:expected.schemaRevision});
 const server=app.listen(0,"127.0.0.1");
 try{
  await new Promise((resolve,reject)=>{server.once("listening",resolve);server.once("error",reject);});
  const base="http://127.0.0.1:"+server.address().port+"/api";
  for(const state of [true,false]){
   current=state;
   for(const path of ["/health","/ready"]){
    const response=await fetch(base+path,{redirect:"manual"});
    assert.equal(response.status,state?200:503);
    const data=await response.json();
    assert.equal(data.routeRevision,expected.routeRevision);
    assert.equal(data.schemaRevision,expected.schemaRevision);
    assert.equal(data.success,state);
   }
  }
  current=true;
  const path=require("node:path");
  const exec=require("node:util").promisify(require("node:child_process").execFile);
  const script=path.resolve(__dirname,"../../frontend/scripts/verify-hosted-api.mjs");
  const verified=await exec(process.execPath,[script,base,"http://localhost:5173"]);
  assert.match(verified.stdout,/PASS: matching API routes/);
  await assert.rejects(exec(process.execPath,[script,base,"https://untrusted.example.invalid"]),/CORS origin\/credentials mismatch/);
 }finally{
  health.status=original;
  await new Promise(resolve=>server.close(resolve));
 }
});
