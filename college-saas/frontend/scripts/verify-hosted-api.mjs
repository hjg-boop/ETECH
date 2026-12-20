// Read-only deployment preflight: no credentials, tenant data or payment calls.
import {readFileSync} from "node:fs";
import {classifyHealth} from "../src/services/apiHealth.js";
const expected = JSON.parse(readFileSync(new URL("../src/config/api-contract.json",import.meta.url)));
const [apiInput,frontendInput] = process.argv.slice(2);
if(!apiInput || !frontendInput) throw Error("Usage: node scripts/verify-hosted-api.mjs https://api.example.com/api https://portal.example.com");
const api = new URL(apiInput), frontend = new URL(frontendInput);
if(!["https:","http:"].includes(api.protocol)||!["https:","http:"].includes(frontend.protocol)||
 api.username||api.password||frontend.username||frontend.password||api.search||api.hash||
 api.pathname.replace(/\/+$/,"")!=="/api")throw Error("Provide the API base ending /api and trusted frontend origin, without credentials.");
const origin = frontend.origin, base = api.href.replace(/\/+$/,"");
const response = await fetch(base+"/health",{headers:{Origin:origin,Accept:"application/json"},signal:AbortSignal.timeout(20000),redirect:"error"});
let data;try{data=await response.json();}catch{}
const state=classifyHealth(response.status,data,expected);
if(state!=="ready")throw Error("Backend compatibility check failed: "+state+" (HTTP "+response.status+"). Deploy the matching backend and migrations first.");
function checkCors(result){
 if(result.headers.get("access-control-allow-origin")!==origin||result.headers.get("access-control-allow-credentials")!=="true")
  throw Error("CORS origin/credentials mismatch. Check CLIENT_URL and use the exact trusted frontend origin.");
}
checkCors(response);
const preflight=await fetch(base+"/auth/login",{method:"OPTIONS",headers:{Origin:origin,"Access-Control-Request-Method":"POST","Access-Control-Request-Headers":"content-type,x-csrf-token,x-etech-browser,x-tenant"},signal:AbortSignal.timeout(20000),redirect:"error"});
if(!preflight.ok)throw Error("Login CORS preflight failed (HTTP "+preflight.status+").");
checkCors(preflight);
const allowed=(preflight.headers.get("access-control-allow-headers")||"").toLowerCase().split(",").map(s=>s.trim());
if(!["content-type","x-csrf-token","x-etech-browser","x-tenant"].every(h=>allowed.includes(h)))throw Error("Login CORS preflight is missing required request headers.");
console.log("PASS: matching API routes, schema, database readiness and credentialed CORS preflight.");
