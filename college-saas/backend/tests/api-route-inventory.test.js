const test=require("node:test");
const assert=require("node:assert/strict");
process.env.NODE_ENV="test";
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
