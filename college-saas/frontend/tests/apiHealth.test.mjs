import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {classifyHealth, checkApiHealth, isOfflinePublicPage} from "../src/services/apiHealth.js";
const expected = JSON.parse(readFileSync(new URL("../src/config/api-contract.json", import.meta.url)));
const data = {...expected, success:true, migrations:{current:true}};
assert.equal(classifyHealth(200,data,expected),"ready");
assert.equal(classifyHealth(200,{...data,routeRevision:"old"},expected),"mismatch");
assert.equal(classifyHealth(200,{...data,schemaRevision:"old"},expected),"mismatch");
assert.equal(classifyHealth(200,{...data,version:"0.0.0"},expected),"mismatch");
assert.equal(classifyHealth(200,{success:true,version:expected.version,migrations:{current:true}},expected),"mismatch");
assert.equal(classifyHealth(503,{},expected),"unready");
assert.equal(classifyHealth(200,{...data,migrations:{current:false}},expected),"unready");
assert.equal(classifyHealth(404,undefined,expected),"missing");
assert.equal(classifyHealth(200,undefined,expected),"invalid");
assert.equal(classifyHealth(500,data,expected),"unreachable");
assert.equal(await checkApiHealth("https://example.invalid/api/",expected,{fetcher:async (url,opts)=>{
 assert.equal(url,"https://example.invalid/api/health");assert.equal(opts.cache,"no-store");
 return {status:200,json:async()=>data};
}}),"ready");
assert.equal(await checkApiHealth("https://example.invalid/api",expected,{fetcher:async()=>{throw Error("offline");}}),"unreachable");
assert.equal(await checkApiHealth("https://example.invalid/api",expected,{fetcher:async()=>({status:200,json:async()=>{throw Error("HTML");}})}),"invalid");
for(const p of ["/admin","/student","/login","/platform","/signup","/academic-progress"])assert.equal(isOfflinePublicPage(true,p),false);
assert.equal(isOfflinePublicPage(true,"/"),true);
assert.equal(isOfflinePublicPage(true,"/try-demo"),true);
assert.equal(isOfflinePublicPage(false,"/"),false);
console.log("API release compatibility and unavailable-screen checks passed");

// Deterministic retry clock: exercise unavailable → unready → incompatible →
// ready, without sleeping in CI or making a real network request.
const {createHealthMonitor, HEALTH_RETRY_DELAYS} = await import("../src/services/apiHealth.js");
const fakeClock = () => {
 let id=0;
 const tasks=new Map();
 return {
  schedule:(fn,ms)=>{tasks.set(++id,{fn,ms});return id;},
  cancel:key=>tasks.delete(key),
  delays:()=>[...tasks.values()].map(t=>t.ms),
  tick:async()=>{
   const entry=tasks.entries().next().value;
   assert.ok(entry,"expected a scheduled retry");
   tasks.delete(entry[0]);entry[1].fn();
   await new Promise(resolve=>setImmediate(resolve));
  }
 };
};
{
 const clock=fakeClock(), updates=[], results=["unreachable","unready","mismatch","ready"];
 let count=0;
 const monitor=createHealthMonitor({check:async()=>results[count++],onState:x=>updates.push(x),...clock});
 await monitor.retryNow();
 assert.deepEqual(clock.delays(),[2000]);
 await clock.tick(); assert.deepEqual(clock.delays(),[4000]);
 await clock.tick(); assert.deepEqual(clock.delays(),[8000]);
 await clock.tick();
 assert.equal(updates.at(-1).status,"ready");assert.equal(updates.at(-1).recovered,true);
 assert.deepEqual(clock.delays(),[]);assert.equal(count,4);
 monitor.resume(); assert.equal(count,4,"healthy tabs don't poll");
 monitor.stop();
}
{
 const clock=fakeClock(),updates=[];
 let attempts=0,release,activeSignal;
 const monitor=createHealthMonitor({
  check:signal=>{attempts++;activeSignal=signal;return new Promise(resolve=>release=resolve);},
  onState:x=>updates.push(x),...clock
 });
 const first=monitor.retryNow();await monitor.retryNow();monitor.resume();
 assert.equal(attempts,1,"manual retry/online/focus cannot overlap a health request");
 release("unreachable");await first;assert.deepEqual(clock.delays(),[2000]);
 const second=monitor.retryNow();assert.deepEqual(clock.delays(),[]);
 monitor.stop();assert.equal(activeSignal.aborted,true);
 const snapshot=updates.length;release("ready");await second;
 assert.equal(updates.length,snapshot,"no update after unmount");assert.deepEqual(clock.delays(),[]);
}
{
 const clock=fakeClock();
 const monitor=createHealthMonitor({check:async()=>"unreachable",onState:()=>{},...clock});
 await monitor.retryNow();
 for(const delay of HEALTH_RETRY_DELAYS.slice(1)){await clock.tick();assert.deepEqual(clock.delays(),[delay]);}
 await clock.tick();assert.deepEqual(clock.delays(),[30000]);monitor.stop();
 assert.deepEqual(clock.delays(),[]);
}
{
 const controller=new AbortController();let received;
 const request=checkApiHealth("https://example.invalid/api",expected,{signal:controller.signal,fetcher:async(url,opts)=>{
  received=opts.signal;
  return new Promise((_,reject)=>opts.signal.addEventListener("abort",()=>reject(Error("aborted")),{once:true}));
 }});
 controller.abort();assert.equal(await request,"unreachable");assert.equal(received.aborted,true);
}
console.log("Automatic health retry: exponential backoff, mismatch protection, recovery, single-flight, cancellation and timer cleanup passed.");
