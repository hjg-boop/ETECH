const http=require('node:http'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require('playwright-core');
const dist=path.resolve(__dirname,'../dist');
(async()=>{
const server=http.createServer((req,res)=>{let file=path.join(dist,decodeURIComponent(req.url.split('?')[0]));if(!fs.existsSync(file)||fs.statSync(file).isDirectory())file=path.join(dist,'index.html');res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':file.endsWith('.html')?'text/html':'application/octet-stream');res.end(fs.readFileSync(file));});
await new Promise(r=>server.listen(5185,'127.0.0.1',r));
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
try{
for(const [role,url,heading] of [['student','/student/fees','నా ఫీజులు'],['parent','/parent','నా పిల్లలు'],['faculty','/faculty/classes','నా తరగతులు'],['accountant','/accountant/students','విద్యార్థుల ఫీజు రికార్డులు'],['student','/academic-progress','విద్యా పురోగతి'],['admin','/admin/students','Students']]){
const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'block'}),page=await context.newPage(),errors=[];
page.on('pageerror',e=>errors.push(e.message));
await page.addInitScript(()=>{localStorage.setItem('cp_tenant','fixture');localStorage.setItem('cp_user','{}');localStorage.setItem('cp_language','te');localStorage.setItem('cp_theme','light');});
await page.route('**/api/**',async route=>{const p=new URL(route.request().url()).pathname;let data=[];
if(p.endsWith('/tenants/current'))data={id:'fixture',name:'పరీక్ష కాలేజీ',slug:'fixture',accessLevel:'full',features:['campusTools','onlineExams','library','transport'],site:{}};
else if(p.endsWith('/auth/me'))data={user:{id:'u',name:'పరీక్ష వినియోగదారు',role,emailVerified:true,staffRoles:[]},profile:{id:'s',rollNumber:'MBA001',year:1,semester:1,branch:{code:'MBA',programType:'MBA'}}};
else if(p.endsWith('/health'))return route.fulfill({json:{success:true,version:'1.1.0'}});
else if(p.endsWith('/session/csrf'))return route.fulfill({json:{csrf:'a'.repeat(64)}});
else if(p.endsWith('/fees/mine/installments'))data={installments:[]};
else if(p.endsWith('/fees/mine'))data=[{_id:'account',academicYear:'2026-27',totalAmount:1000,paidAmount:400,scholarshipApplied:600,balance:0,heads:[{_id:'head',label:'కాలేజీ ఫీజు',category:'college',amount:1000,paid:400,balance:0}],scholarships:[{_id:'sch',schemeName:'ప్రభుత్వ సహాయం',status:'received',awardedAmount:600,receivedAmount:600,pendingAmount:0}]}];
else if(p==='/api/students')data=[{_id:'student',rollNumber:'MBA001',year:1,semester:1,studentStatus:'active',user:{name:'Test Student',status:'active'},branch:{code:'MBA',programType:'MBA'}}];
else if(p.endsWith('/tenants/usage'))data={status:'active',autoRenews:true};
else if(p.endsWith('/fees/students'))data={rows:[],pages:1};
else if(p.endsWith('/marks/progress/mine'))data={programType:'MBA',cgpa:8,percentage:80,backlogs:[],eligible:true,semesters:[]};
else if(p.endsWith('/my-classes'))data={classes:[]};
else if(p.includes('/online-fees'))data={enabled:false,accounts:[]};
await route.fulfill({json:{success:true,data}});
});
await page.goto('http://127.0.0.1:5185'+url);await page.getByRole('heading',{name:heading,exact:true}).first().waitFor({timeout:15000});await page.waitForTimeout(500);
if(role==='admin'){
  await page.getByRole('button',{name:'మరిన్ని చర్యలు',exact:true}).click();
  const popup=page.locator('.table-action-popup');await popup.waitFor();
  assert.equal(await popup.locator('button').last().textContent(),'తొలగించండి');
  assert.equal(await popup.locator('button').last().evaluate(e=>getComputedStyle(e).color),'rgb(220, 38, 38)');
  await popup.locator('button').last().click();await page.getByRole('heading',{name:/Are you sure/i}).waitFor();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
 }
 assert.deepEqual(errors,[],role+' runtime errors');
const dimensions=await page.evaluate(()=>({scroll:document.documentElement.scrollWidth,width:innerWidth,lang:document.documentElement.lang}));
assert.equal(dimensions.lang,'te');assert.ok(dimensions.scroll<=dimensions.width+1,role+' page overflows: '+JSON.stringify(dimensions));
const small=await page.locator('.dashboard-content .btn:visible').evaluateAll(elements=>elements.filter(e=>e.getBoundingClientRect().height<43.5).map(e=>({text:e.textContent,height:e.getBoundingClientRect().height})));assert.deepEqual(small,[],role+' small touch targets');

console.log('PASS mobile Telugu '+role+' '+url+' '+JSON.stringify(dimensions));await context.close();
}
}finally{await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
