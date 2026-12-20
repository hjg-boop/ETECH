// Inventory only: route matching is based on Express' registered stack; runtime
// authorization, computed URLs and conditional UI flows need the browser suite.
const fs = require("node:fs"), path = require("node:path");
const app = require("../server");
const root = path.resolve(__dirname, "../../frontend/src");
const {registered,routeRevision} = require("../services/routeContract");
const health = require("../services/health");
const manifestPath = path.join(root,"config/api-contract.json");
function manifest(){
 return {version:health.version,routeRevision:routeRevision(app._router.stack),schemaRevision:health.schemaRevision};
}
function verifyManifest(){
 const expected = JSON.parse(fs.readFileSync(manifestPath,"utf8"));
 return JSON.stringify(expected) === JSON.stringify(manifest());
}
function files(dir){
  return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?files(path.join(dir,e.name)):/\.[jt]sx?$/.test(e.name)?[path.join(dir,e.name)]:[]);
}
function inventory(){
 const routes=registered(app._router.stack), calls=[];
 for(const file of files(root)){
   const source=fs.readFileSync(file,"utf8");
   const pattern=/\b(api|platformApi|axios|client)\s*\.\s*(get|post|put|patch|delete|head|options|request)\s*\(\s*(?:(["'`])((?:\\.|(?!\3)[\s\S])*?)\3|([^,\n)]+))/g;
   for(const m of source.matchAll(pattern)){
     const [,client,verb,quote,literal,expression]=m, method=verb.toUpperCase();
     let candidate=literal?.replace(/\$\{[^}]+\}/g,"fixture").split("?")[0];
     const dynamic = !quote || quote==="`" && literal.includes("${") || /^\s*\+/.test(source.slice(m.index+m[0].length));
     if(client==="axios" && candidate?.startsWith("http")) candidate=new URL(candidate).pathname.replace(/^\/api/,"");
     const resolved=candidate?.startsWith("/") && !/^\s*\+/.test(source.slice(m.index+m[0].length));
     const matched=resolved&&routes.some(r=>r.matches("/api"+candidate,method));
     calls.push({file:path.relative(root,file),line:source.slice(0,m.index).split("\n").length,method,expression:literal??expression?.trim(),status:matched?"matched":dynamic?"unresolved-dynamic":resolved?"unmatched-literal":"unresolved"});
   }
   // Dynamic bracket dispatch is used by several shared CRUD screens. Record
   // the dispatch explicitly rather than treating its computed verb as GET.
   for(const m of source.matchAll(/\b(api|platformApi|axios|client)\s*\[([^\]\n]+)\]\s*\(\s*([^,\n)]+)/g)) calls.push({file:path.relative(root,file),line:source.slice(0,m.index).split("\n").length,method:m[2].trim(),expression:m[3].trim(),status:"unresolved-dynamic"});
   for(const m of source.matchAll(/\bfetch\s*\(([^\n;]+)/g)) calls.push({file:path.relative(root,file),line:source.slice(0,m.index).split("\n").length,method:"FETCH",expression:m[1].slice(0,180),status:"unresolved-dynamic"});
 }
 return {routes:routes.map(({method,mounts,path})=>({method,mounts,path})),calls};
}
if(require.main===module){
 if(process.argv.includes("--write-contract")) fs.writeFileSync(manifestPath,JSON.stringify(manifest(),null,2)+"\n");
 const result=inventory();
 const counts=Object.fromEntries([...new Set(result.calls.map(c=>c.status))].map(s=>[s,result.calls.filter(c=>c.status===s).length]));
 console.log(JSON.stringify({...result,counts},null,2));
 if(process.argv.includes("--check")){
  if(result.calls.some(c=>c.status==="unmatched-literal")) process.exitCode=1;
  if(!verifyManifest()){
   console.error("API contract is stale. Review the route audit and run node scripts/audit-api-routes.js --write-contract from backend.");
   process.exitCode=1;
  }
 }
}
module.exports={inventory,manifest,verifyManifest};
