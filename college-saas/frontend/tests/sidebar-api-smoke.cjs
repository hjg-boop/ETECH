// Real API, synthetic database and built UI; no provider calls or customer records.
// Run after db:migrate:deploy and npm run build. Requires an isolated PostgreSQL database.
const assert=require("node:assert/strict"), crypto=require("node:crypto"), path=require("node:path");
const express=require("../../backend/node_modules/express");
const {measureLayout}=require("./layoutMetrics.cjs");
const layoutAudit=process.env.SIDEBAR_LAYOUT_AUDIT==="1";
const {chromium}=require("playwright-core");
if(process.env.CONFIRM_DISPOSABLE_POSTGRES!=="YES" || !process.env.DATABASE_URL) throw Error("Disposable database required");
process.env.NODE_ENV="test";
process.env.JWT_SECRET=crypto.randomBytes(32).toString("hex");
process.env.PLATFORM_JWT_SECRET=crypto.randomBytes(32).toString("hex");
const origin=process.env.SIDEBAR_SMOKE_ORIGIN||"http://localhost:5000";
if(!/^http:\/\/(localhost|127\.0\.0\.1):\d+$/.test(origin)) throw Error("Use a local test origin");
process.env.CLIENT_URL=origin;
const db=require("../../backend/services/db/prisma");
const app=require("../../backend/server");
const session=require("../../backend/middleware/browserSession");
const token=require("../../backend/utils/generateToken");
const {signPlatformToken}=require("../../backend/middleware/platformAuth");
const {newId}=require("../../backend/services/db/id");

const workspaces={principal:"principal",hostel_warden:"hostel",transport_manager:"transport",librarian:"library",admission_officer:"admissions",examination_cell:"examination",placement_officer:"placement",hr_manager:"hr",vice_principal:"vice-principal",website_manager:"website",receptionist:"reception",maintenance_support:"maintenance",canteen_staff:"canteen"};
async function fixture(){
 const tenantId=newId(),slug="route-"+tenantId;
 await db.tenant.create({data:{id:tenantId,slug,name:"Synthetic college",status:"active",plan:"enterprise"}});
 await db.canteenSettings.create({data:{tenantId,walletEnabled:true,staffDeductionEnabled:true}});
 const departmentId=newId(),branchId=newId(),subjectId=newId(),studentId=newId(),facultyId=newId();
 await db.department.create({data:{id:departmentId,tenantId,name:"Science",code:"SCI"}});
 if(process.env.SIDEBAR_POLISH_ONLY==="1")await db.department.create({data:{id:newId(),tenantId,name:"Disposable department",code:"TEMP"}});
 await db.branch.create({data:{id:branchId,tenantId,name:"Engineering",code:"CSE",departmentId}});
 await db.section.create({data:{id:newId(),tenantId,branchId,year:1,semester:1,name:"A"}});
 const accounts=[];
 for(const label of ["admin","hod","faculty","student","parent","accountant","staff",...Object.keys(workspaces)]){
   const role=workspaces[label]?"staff":label,id=newId();
   const user=await db.user.create({data:{id,tenantId,name:"Synthetic "+label,role,email:label+"@example.invalid",password:"unusable-test-hash",departmentId:["faculty","hod"].includes(role)?departmentId:undefined}});
   accounts.push({label,role,id,version:user.tokenVersion});
   if(role==="faculty")await db.faculty.create({data:{id:facultyId,tenantId,userId:id,departmentId,employeeId:"F001"}});
   if(role==="student")await db.student.create({data:{id:studentId,tenantId,userId:id,branchId,year:1,semester:1,section:"A",rollNumber:"R001",residence:"hosteller",usesCollegeBus:true}});
   if(role==="parent")await db.parentChild.create({data:{tenantId,parentId:id,studentId}});
   if(workspaces[label])await db.staffWorkspaceGrant.create({data:{tenantId,userId:id,workspace:label,permissions:label==="principal"||label==="vice_principal"?require("../../backend/modules/workforce/services/leadershipAccess").permissions:[]}});
 }
 const dayUser=await db.user.create({data:{id:newId(),tenantId,name:"Synthetic day scholar",role:"student",email:"day@example.invalid",password:"unusable-test-hash"}});
 const day=await db.student.create({data:{id:newId(),tenantId,userId:dayUser.id,branchId,year:1,semester:1,section:"A",rollNumber:"R002",residence:"day_scholar",usesCollegeBus:false}});
 await db.parentChild.create({data:{tenantId,parentId:accounts.find(a=>a.role==="parent").id,studentId:day.id}});
 accounts.push({label:"day_scholar",role:"student",id:dayUser.id,version:dayUser.tokenVersion});
 await db.subject.create({data:{id:subjectId,tenantId,subjectName:"Maths",subjectCode:"MATH",departmentId,branchId,year:1,semester:1,facultyId}});
 await db.facultyAssignment.create({data:{id:newId(),tenantId,facultyId,departmentId,branchId,subjectId,year:1,semester:1,section:"A"}});
 if(process.env.SIDEBAR_ATTENDANCE_ONLY==="1"){
   const teacher=accounts.find(a=>a.role==="faculty");
   for(const periodNumber of [1,2])await db.timetableSlot.create({data:{id:newId(),tenantId,branchId,subjectId,facultyId,year:1,semester:1,section:"A",day:"Monday",periodNumber,startTime:periodNumber===1?"08:00":"09:00",endTime:periodNumber===1?"08:50":"09:50"}});
   const historic=new Date("2026-01-05T00:00:00Z");
   const today=new Date(new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date())+"T00:00:00Z");
   for(const date of [historic,today])await db.attendanceSession.create({data:{id:newId(),tenantId,branchId,subjectId,year:1,semester:1,section:"A",date,periodNumber:1,markedById:teacher.id,records:[{student:studentId,status:"absent"},{student:day.id,status:"present"}]}});
 }
 return {tenantId,slug,accounts,studentId};
}
(async()=>{
 const {SIDEBAR_LINKS}=await import("../src/utils/sidebarLinks.js");
 const {tenantId,slug,accounts,studentId}=await fixture();
 const operator=await db.platformAdmin.create({data:{id:newId(),name:"Synthetic operator",email:newId()+"@example.invalid",password:"unusable-test-hash",mfaEnabled:true}});
 const server=express(),dist=process.env.SIDEBAR_DIST||path.resolve(__dirname,"../dist");
 // The real Express application receives the original /api URL unchanged.
 server.use((req,res,next)=>req.path.startsWith("/api/")?app(req,res):next());
 server.use(express.static(dist));server.get("*",(_req,res)=>res.sendFile(path.join(dist,"index.html")));
 const listener=server.listen(Number(new URL(origin).port));
 await new Promise((resolve,reject)=>{listener.once("listening",resolve);listener.once("error",reject)});
 let browser;
 const issues=[],records=[],pages=[],layouts=[];
 try{
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:["--no-sandbox","--disable-dev-shm-usage"]});
  // A real browser must stop data-dependent pages before any tenant or auth
  // request when a stale backend or a temporary connection failure is detected.
  // The new reconnect screen is a polite live status, not an assertive alert.
  for(const scenario of [
    {label:"release-guard",message:"The portal and API releases do not match.",status:200},
    {label:"connection-recovery",message:"The college server may be starting, or your connection may be unavailable.",status:502}
  ]){
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
    try{
      await context.addInitScript(()=>localStorage.setItem("cp_theme","light"));
      const page=await context.newPage(), calls=[];
      let unavailable=true;
      page.on("request",request=>{
        const url=new URL(request.url());
        if(url.origin===origin&&url.pathname.startsWith("/api/"))calls.push(url.pathname);
      });
      await page.route("**/api/health",async route=>{
        if(!unavailable)return route.continue();
        if(scenario.status!==200)return route.fulfill({status:scenario.status,json:{success:false}});
        const actual=await route.fetch();
        const data=await actual.json();
        await route.fulfill({response:actual,json:{...data,routeRevision:"stale-release"}});
      });
      await page.goto(origin+"/admin/academic-duties?tenant="+slug,{waitUntil:"domcontentloaded"});
      const status=page.locator(".api-health-screen").and(page.getByRole("status"));
      await status.getByText(scenario.message,{exact:false}).waitFor();
      await status.getByText("Automatically retrying in",{exact:false}).waitFor();
      await status.getByRole("button",{name:"Retry now",exact:true}).waitFor();
      assert.deepEqual([...new Set(calls)],["/api/health"],"Unusable API must not load tenant or dashboard data");
      assert.equal(await page.locator(".dashboard-shell").count(),0);
      // A marker on the window distinguishes SPA recovery from a page reload.
      await page.evaluate(()=>{window.__etechRecoveryProbe=true;});
      unavailable=false;
      // No click, online event or reload: the next scheduled health check must
      // automatically resume bootstrap and redirect the unauthenticated user.
      await page.waitForURL(url=>url.pathname==="/login",{timeout:45000});
      assert.ok(calls.filter(path=>path==="/api/health").length>=2,"Expected an automatic health retry");
      assert.ok(calls.includes("/api/tenants/current"),"Healthy retry must resume college bootstrap");
      assert.equal(await page.evaluate(()=>window.__etechRecoveryProbe),true,"Recovery must not reload the document");
      const loginCard=page.locator(".login-page .login-card");
      await loginCard.waitFor();
      assert.equal(await loginCard.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(255, 255, 255)","Mobile sign-in must use the white card");
      const loginButton=loginCard.locator(".login-submit");
      await loginButton.waitFor();
      assert.equal(await loginButton.evaluate(el=>getComputedStyle(el).backgroundColor),await loginButton.isDisabled()?"rgb(219, 234, 254)":"rgb(37, 99, 235)","Mobile sign-in button must use the Royal Navy theme");
      assert.ok(await loginButton.evaluate(el=>el.getBoundingClientRect().height>=44),"Mobile sign-in touch target");
      pages.push({label:scenario.label,page:"/admin/academic-duties",calls:calls.length});
      // Password screens share the same UI outside the dashboard. Inspect the
      // real rendered fields without submitting a reset or changing any password.
      if(scenario.label==="release-guard"){
        const passwordPages=[
          ["/change-password","Change password",["Current password","New password"],"Update password"],
          ["/forgot-password","Reset your password",["Email"],"Send reset link"],
          ["/reset-password/synthetic-ui-only","Set a new password",["New password","Confirm new password"],"Reset password"]
        ];
        for(const [href,heading,labels,action] of passwordPages){
          await page.goto(origin+href+"?tenant="+slug,{waitUntil:"domcontentloaded"});
          const card=page.locator(".password-auth-card");
          await card.getByRole("heading",{name:heading,exact:true}).waitFor();
          for(const width of [320,390,1280]){
            await page.setViewportSize({width,height:900});
            const cardBox=await card.boundingBox();
            assert.ok(cardBox&&cardBox.width<=461&&cardBox.x>=0&&cardBox.x+cardBox.width<=width+1,"Password card must fit viewport");
            assert.equal(await card.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(255, 255, 255)");
            const button=card.getByRole("button",{name:action,exact:true});
            const buttonBox=await button.boundingBox();
            assert.ok(buttonBox&&buttonBox.height>=44,"Password submit touch target");
            assert.equal(await button.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(37, 99, 235)");
            for(const label of labels){
              const input=card.getByLabel(label,{exact:true});
              const field=await input.evaluate(el=>{
                const r=el.getBoundingClientRect(),l=el.labels[0].getBoundingClientRect();
                return {height:r.height,width:r.width,x:r.x,top:r.top,labelBottom:l.bottom};
              });
              assert.ok(field.height>=44&&field.top>=field.labelBottom,"Password label must be above a touch-friendly input");
              assert.ok(Math.abs(field.width-buttonBox.width)<=1&&Math.abs(field.x-buttonBox.x)<=1,"Password input and submit alignment");
            }
            assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Password page horizontal overflow");
          }
          pages.push({label:"password-ui",page:href,calls:0});
        }
      }
    }finally{await context.close();}
  }
  if(process.env.SIDEBAR_RELEASE_ONLY==="1"){
    const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
    try{
      const page=await context.newPage();
      await page.goto(origin+"/college-login",{waitUntil:"domcontentloaded"});
      await page.getByLabel("College code",{exact:true}).fill("admin");
      await page.getByRole("button",{name:"Continue to college login"}).click();
      await page.getByRole("alert").waitFor();
      await page.getByLabel("College code",{exact:true}).fill(slug);
      await page.getByRole("button",{name:"Continue to college login"}).click();
      await page.waitForURL(url=>url.pathname==="/login"&&url.searchParams.get("tenant")===slug);
      await page.getByText("Synthetic college",{exact:false}).first().waitFor();
      pages.push({label:"public",page:"/college-login",calls:0});
    }finally{await context.close();}
  }
  const personas=[...accounts,{label:"platform_admin",role:"platform",id:operator.id,version:operator.tokenVersion}];
  if(process.env.SIDEBAR_PRIORITY_ONLY==="1"||layoutAudit||process.env.SIDEBAR_GROWTH_ONLY==="1"){
    const partner=await db.platformAdmin.create({data:{id:newId(),name:"Synthetic partner",email:newId()+"@example.invalid",password:"unusable-test-hash",mfaEnabled:true,isPartner:true}});
    personas.push({label:"platform_partner",role:"platform",id:partner.id,version:partner.tokenVersion});
  }
  if(layoutAudit&&!process.env.SIDEBAR_ROLES){
    if(process.env.SIDEBAR_VERIFY_MARKETING==="1"){await require("./marketingLayout.cjs").verifyMarketingLayout(browser,origin,process.env.SIDEBAR_SCREENSHOTS);}
    for(const college of [false,true]){
      const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:"block"});
      try{
        if(college)await context.addInitScript(slug=>localStorage.setItem("cp_tenant",slug),slug);
        await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
        const page=await context.newPage();
        const routes=college?["/home","/academics","/placements","/campus-life","/achievements","/about","/fee-details","/apply","/login","/forgot-password"]:["/","/college-login","/signup","/demo","/try-demo","/terms","/privacy","/platform"];
        for(const href of routes){
          await page.setViewportSize({width:1280,height:900});
          await page.goto(origin+href,{waitUntil:"domcontentloaded"});
          await page.waitForLoadState("networkidle",{timeout:8000}).catch(()=>{});
          for(const width of [1280,390])layouts.push({label:college?"college-public":"marketing",page:href,...await measureLayout(page,width,900)});
        }
      }finally{await context.close();}
    }
  }
  const selected=process.env.SIDEBAR_ROLES?.split(",");
  for(const account of personas.filter(a=>!selected||selected.includes(a.label))){
   const {label,role,id,version}=account,platform=role==="platform";
   const context=await browser.newContext({viewport:{width:1280,height:900},serviceWorkers:"block"});
   try{
    const req={headers:{origin,...(!platform?{"x-tenant":slug}:{})}};
    const value=platform?signPlatformToken(id,version):token(id,role,tenantId,{version});
    await context.addCookies([{name:session.name(req,platform?"platform":"college"),value,url:origin,httpOnly:true,sameSite:"Lax"}]);
    await context.addInitScript(({slug,platform})=>{
     localStorage.setItem("cp_theme","light");
     if(platform){sessionStorage.setItem("platformSignedIn","1");}else{localStorage.setItem("cp_tenant",slug);localStorage.setItem("cp_user","{}");}
    },{slug,platform});
    await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
    const page=await context.newPage();
    let current="",pending=[];
    page.on("pageerror",error=>issues.push({label,page:current,type:"pageerror",message:error.name+":"+error.message.slice(0,140)}));
    page.on("response",response=>{
      const url=new URL(response.url());
      if(!url.pathname.startsWith("/api/"))return;
      const item={label,page:current,method:response.request().method(),endpoint:url.pathname,status:response.status()};
      records.push(item);
      if(item.status>=400) pending.push((async()=>{
       let body;try{body=await response.json();}catch{}
       item.code=body?.code||null;
       // A missing resource can legitimately be 404. The app's catch-all is not.
       if(item.status>=500||item.status===401||item.status===403||
          (item.status===404&&(!body||body?.code==="ROUTE_NOT_FOUND"||body?.message==="Route not found"))){
         issues.push({...item,type:item.status===404?"missing-route":"api-status",message:body?.message||"Non-JSON error"});
       }
      })());
    });
    let links=platform?["/platform/dashboard"]:SIDEBAR_LINKS[role].map(x=>x.to);
    if(workspaces[label])links=["/staff","/staff/"+workspaces[label],...links.filter(x=>x!=="/staff")];
    if(label==="examination_cell")links.push("/academic-progress");
    if(label==="day_scholar") links=["/student","/student/hostel","/student/bus"];
    if(label==="canteen_staff")links.push(...["menu","counter","reports","settlement"].map(tab=>"/staff/canteen?tab="+tab));
    if(process.env.SIDEBAR_ATTENDANCE_ONLY==="1"){
      const targets={faculty:["/faculty/attendance"],student:["/student/attendance"],parent:["/parent"],hod:["/hod/attendance"],admin:["/admin/messaging"],platform_admin:["/platform/dashboard"]};
      links=targets[label]||[];
    }
    if(process.env.SIDEBAR_IMPORT_ONLY==="1")links=label==="admin"?["/admin/attendance-import"]:[];
    if(process.env.SIDEBAR_PROFILE_ONLY==="1")links=label==="admin"?["/admin/staff-profiles"]:["student","parent","day_scholar","platform_admin"].includes(label)?[]:["/staff/profile"];
    if(process.env.SIDEBAR_RELEASE_ONLY==="1")links=({admin:["/admin/erp-import","/admin/online-payments"],student:["/student/fees"],parent:["/parent"],faculty:["/faculty/attendance"],accountant:["/accountant/students"],platform_admin:["/platform/partners"]})[label]||[];
    if(process.env.SIDEBAR_POLISH_ONLY==="1")links=({admin:["/admin/departments"],student:["/student","/student/fees","/student/timetable","/student/certificates","/student/mentor","/student/exam-services","/student/requests","/student/canteen"],parent:["/parent","/parent/canteen"],faculty:["/faculty/attendance","/faculty/teaching-records","/faculty/academic-duties","/faculty/mid-results","/staff/profile","/staff/requests"],accountant:["/accountant/students","/accountant/fee-structure","/staff/profile"],platform_admin:["/platform/partners"]})[label]||[];
    if(process.env.SIDEBAR_PRIORITY_ONLY==="1"){
      links=platform ? [label==="platform_partner"?"/platform/partner":"/platform/dashboard","/platform/profile",...(label==="platform_admin"?["/platform/partners"]:[])]
        : [workspaces[label]?"/staff/"+workspaces[label]:SIDEBAR_LINKS[role][0].to,SIDEBAR_LINKS[role].at(-1).to];
      if(label==="canteen_staff")links.push("/staff/canteen?tab=counter");
    }
    if(layoutAudit){
      if(platform)links=label==="platform_partner"?["/platform/partner","/platform/profile"]:["/platform/dashboard","/platform/partners","/platform/profile"];
      else if(label===role){
        if(role==="admin")links.push(...["leave-office","shift-office"].map(mode=>"/staff/advanced/"+mode));
        if(role==="staff")links.push("/staff/profile?tab=personal","/staff/profile?tab=salary","/staff/profile?tab=attendance","/staff/profile?tab=duties","/staff/profile?tab=employment","/staff/profile?tab=onboarding","/staff/profile?tab=documents");
        // Include non-sidebar static pages and student detail pages with a real synthetic record.
        const source=require("node:fs").readFileSync(path.resolve(__dirname,"../src/App.jsx"),"utf8");
        for(const line of source.split("\n")){
          const m=line.match(/<Route path="([^"]+)" element=\{<ProtectedRoute roles=\{(\[[^\]]+\])\}/);
          if(!m||line.includes("<Navigate"))continue;
          const allowed=JSON.parse(m[2]);if(allowed[0]!==role)continue;
          const href=m[1].replace(":studentId",studentId);
          if(!href.includes(":")&&!href.includes("*"))links.push(href);
        }
      }
    }
    if(process.env.SIDEBAR_GROWTH_ONLY==="1")links=({admin:["/admin/growth","/admin/timetable"],student:["/student/development"],faculty:["/faculty/substitutions"],hod:["/faculty/substitutions"],accountant:["/accountant/campus-charges"],parent:["/parent"],admission_officer:["/staff/growth/crm"],placement_officer:["/staff/growth/development"],examination_cell:["/staff/growth/exam"],platform_partner:["/platform/partner"]})[label]||[];
    let paletteChecked=false;
    for(const href of [...new Set(links)]){
      current=href;let start=records.length;
      await page.goto(origin+href,{waitUntil:"domcontentloaded",timeout:15000});
      if(!platform) await page.locator(".dashboard-shell").waitFor({timeout:5000}).catch(()=>{});
      await page.waitForLoadState("networkidle",{timeout:8000}).catch(()=>{});
      await Promise.allSettled(pending);pending=[];
      // Check the computed palette on the first rendered workspace of each
      // role rather than checking CSS source alone (lazy CSS can override it).
      if(!paletteChecked && await page.locator(".dashboard-shell.dashboard-refresh .dashboard-sidebar").count()){
        const colors=await page.locator(".dashboard-shell.dashboard-refresh").first().evaluate(shell=>{
          const active=shell.querySelector(".dashboard-sidebar .sidebar-link.active");
          return {canvas:getComputedStyle(shell).backgroundColor,
            sidebar:getComputedStyle(shell.querySelector(".dashboard-sidebar")).backgroundColor,
            activeBg:active?getComputedStyle(active).backgroundColor:null,
            activeFg:active?getComputedStyle(active).color:null};
        });
        assert.equal(colors.canvas,"rgb(245, 247, 251)",label+" Royal Navy canvas");
        assert.equal(colors.sidebar,"rgb(20, 33, 61)",label+" Royal Navy sidebar");
        if(colors.activeBg!==null){
          assert.equal(colors.activeBg,"rgb(37, 99, 235)",label+" Royal Navy selected navigation");
          assert.equal(colors.activeFg,"rgb(255, 255, 255)",label+" selected navigation text");
        }
        paletteChecked=true;
      }
      if(process.env.SIDEBAR_GROWTH_ONLY==="1"){
        const nav=page.locator(".growth-tabs button");
        const count=await nav.count();
        for(let i=0;i<Math.max(count,1);i++){
          await page.setViewportSize({width:1280,height:900});
          if(count)await nav.nth(i).click();
          await page.waitForLoadState("networkidle",{timeout:8000}).catch(()=>{});
          await Promise.allSettled(pending);pending=[];
          const tab=count?await nav.nth(i).innerText():href;
          for(const width of [1280,390]){
            const metrics=await measureLayout(page,width,900);
            layouts.push({label,page:href,tab,...metrics});
            assert.ok(metrics.overflow<=2,label+" "+tab+" horizontal overflow "+metrics.overflow);
          }
          if(count&&["admin","student"].includes(label)){
            await page.getByRole("button",{name:"Switch to Telugu"}).click();
            await page.waitForTimeout(150);
            const metrics=await measureLayout(page,390,900);
            layouts.push({label,page:href,tab,language:"te",...metrics});
            assert.ok(metrics.overflow<=2,label+" "+tab+" Telugu overflow");
            await page.getByRole("button",{name:"Switch to English"}).click();
          }
        }
        await page.setViewportSize({width:1280,height:900});
      }
      if(layoutAudit){
        for(const width of [1280,390])layouts.push({label,page:href,...await measureLayout(page,width,900)});
        await page.setViewportSize({width:1280,height:900});
        if(process.env.SIDEBAR_LAYOUT_PROGRESS)require("node:fs").writeFileSync(process.env.SIDEBAR_LAYOUT_PROGRESS,JSON.stringify(layouts));
      }

      if(process.env.SIDEBAR_PRIORITY_ONLY==="1"){
        const sidebar=page.locator(".dashboard-sidebar");
        await sidebar.waitFor();
        const footer=sidebar.locator(".sidebar-account");
        assert.equal(await footer.locator(":scope > *").count(),2,label+" profile and logout");
        const profilePath=platform?"/platform/profile":SIDEBAR_LINKS[role].at(-1).to;
        assert.equal(await footer.locator("a").getAttribute("href"),profilePath);
        assert.equal((await footer.locator("button").innerText()).trim(),"Logout");
        assert.equal(await sidebar.locator(".sidebar-pages a[href='"+profilePath+"']").count(),0);
        if(href===profilePath){
          assert.equal(await footer.locator("a").getAttribute("aria-current"),"page");
          assert.equal(await sidebar.locator("a[aria-current=page]").count(),1,label+" one active item");
        }
        if(workspaces[label]&&label!=="canteen_staff")assert.ok(await sidebar.locator("a[href='/staff/"+workspaces[label]+"']").count()>0,label+" assigned workspace");
        if(workspaces[label])assert.equal(await sidebar.locator("a[href='/staff/"+(label==="principal"?"maintenance":"principal")+"']").count(),0,label+" unassigned workspace");
        const menu=sidebar.locator(".sidebar-pages a");
        if(href==="/staff/canteen"||href==="/staff/canteen?tab=counter"){
          assert.equal(await menu.first().getAttribute("href"),"/staff/canteen?tab=board");
          assert.equal(await sidebar.locator(".sidebar-pages a[aria-current=page]").count(),1);
        }else if(href!==profilePath&&label!=="platform_admin"&&label!=="platform_partner"){
          assert.equal(await menu.first().getAttribute("href"),SIDEBAR_LINKS[role][0].to);
        }
        await page.setViewportSize({width:390,height:844});
        await page.getByRole("button",{name:"Open navigation menu",exact:true}).click();
        await footer.locator("button").waitFor({state:"visible"});
        assert.ok(await footer.locator("button").evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.bottom<=innerHeight&&r.top>=0;}),label+" visible mobile Logout");
        assert.ok(await footer.locator("a").evaluate(el=>{const r=el.getBoundingClientRect();return r.height>=44&&r.bottom<=innerHeight&&r.top>=0;}),label+" visible mobile Profile");
        if(href!==profilePath){
          await footer.locator("a").click();
          await page.waitForURL(url=>url.pathname===profilePath);
          await page.locator(".sidebar-account a[aria-current=page]").waitFor({state:"attached"});
          await page.goto(origin+href,{waitUntil:"domcontentloaded"});
          await page.waitForLoadState("networkidle",{timeout:8000}).catch(()=>{});
        }else await page.keyboard.press("Escape");
        await page.setViewportSize({width:1280,height:900});
      }
      if(label==="day_scholar"){
        assert.equal(await page.locator('a[href="/student/hostel"]').count(),0);
        assert.equal(await page.locator('a[href="/student/bus"]').count(),0);
        if(href!=="/student"&&!process.env.SIDEBAR_PRIORITY_ONLY) await page.getByRole("heading",{name:href.endsWith("hostel")?"Hostel not available":"Transport not available"}).waitFor({timeout:5000});
      }
      if(label==="student"&&href==="/student"){
        assert.ok(await page.locator('a[href="/student/hostel"]').count()>0);
        assert.ok(await page.locator('a[href="/student/bus"]').count()>0);
      }
      if(process.env.SIDEBAR_ATTENDANCE_ONLY==="1"){
        if(label==="faculty"){
          await page.locator("#attendance-session-date").fill("2026-01-05");
          await page.getByRole("button",{name:"P2",exact:true}).waitFor();
          await page.getByRole("button",{name:"P2",exact:true}).click();
          const absent=page.locator(".attendance-student-card").filter({hasText:"R001"});
          await absent.waitFor();
          assert.match(await absent.innerText(),/Absent · P1/);
          assert.match(await page.locator(".attendance-student-card").filter({hasText:"R002"}).innerText(),/Present · P1/);
          await absent.click();
          await page.getByRole("button",{name:"Save Attendance",exact:true}).click();
          await page.getByText("Attendance updated successfully.",{exact:true}).first().waitFor();
          await page.getByRole("button",{name:"P1",exact:true}).click();
          await page.locator(".attendance-student-card").filter({hasText:"R001"}).waitFor();
          assert.match(await page.locator(".attendance-student-card").filter({hasText:"R001"}).innerText(),/Late arrival/);
        }
        if(label==="student")await page.getByRole("heading",{name:"Daily attendance",exact:true}).waitFor();
        if(label==="hod")await page.getByRole("heading",{name:"Today’s recorded attendance",exact:true}).waitFor();
        if(label==="admin"){
          await page.getByText("Daily attendance cutoff (IST)",{exact:true}).waitFor();
          await page.locator('input[type="time"]').fill("18:10");
          await page.getByRole("button",{name:"Save settings",exact:true}).click();
          await page.getByText("Alert settings saved",{exact:true}).first().waitFor();
          const stored=await db.collegeSettings.findUnique({where:{tenantId}});
          assert.equal(stored.alerts.absenceCutoff,"18:10");
          assert.equal(await db.auditLog.count({where:{tenantId,module:"attendance",action:"Updated alert and late attendance settings"}}),1);
        }
      }
      if(process.env.SIDEBAR_PROFILE_ONLY==="1"){
        if(label==="admin")await page.getByRole("heading",{name:"Staff Profile Approvals",exact:true}).waitFor();
        else {
          await page.getByRole("heading",{name:"Synthetic "+label,exact:true}).waitFor();
          assert.equal(await page.getByRole("button",{name:"Exit",exact:true}).count(),0);
          if(label==="faculty"){
            await page.getByRole("button",{name:"Personal details",exact:true}).click();
            await page.getByLabel("Phone number",{exact:true}).fill("9876543210");
            await page.getByRole("button",{name:"Save changes",exact:true}).click();
            await page.getByText("Contact updated",{exact:true}).waitFor();
            assert.equal((await db.user.findUnique({where:{id}})).phone,"9876543210");
            await page.getByRole("button",{name:"Attendance",exact:true}).click();
            await page.getByRole("heading",{name:"Monthly calendar",exact:true}).waitFor();
            await page.getByRole("button",{name:"Check in",exact:true}).click();
            await page.getByRole("button",{name:"Check out",exact:true}).waitFor();
            await page.getByRole("button",{name:"Salary and payslips",exact:true}).click();
            await page.getByRole("heading",{name:"Published payslips",exact:true}).waitFor();
            await page.getByRole("button",{name:"Employment terms",exact:true}).click();
            await page.getByRole("heading",{name:"My Employment Terms",exact:true}).waitFor();
            await page.getByRole("button",{name:"Onboarding",exact:true}).click();
            await page.getByRole("heading",{name:"My Onboarding",exact:true}).waitFor();
            await page.getByRole("button",{name:"Duties",exact:true}).click();
            await page.getByRole("heading",{name:"Invigilation duties",exact:true}).waitFor();
            await page.getByRole("button",{name:"Documents",exact:true}).click();
            await page.getByRole("heading",{name:"Employment documents",exact:true}).waitFor();
            await page.goto(origin+"/faculty/profile",{waitUntil:"domcontentloaded"});
            await page.getByRole("heading",{name:"Personal details",exact:true}).waitFor();
            assert.equal(new URL(page.url()).searchParams.get("tab"),"personal");
          }
          if(["hod","principal","accountant","hr_manager"].includes(label)){
            await page.getByRole("button",{name:"Staff summary",exact:true}).click();
            await page.getByRole("heading",{name:"Staff summary",exact:true}).waitFor();
          }
          if(label==="hod")assert.equal(await page.getByRole("combobox").count(),0);
        }
        await page.waitForLoadState("networkidle",{timeout:8000}).catch(()=>{});
        await Promise.allSettled(pending);pending=[];
      }
      if(process.env.SIDEBAR_IMPORT_ONLY==="1"&&label==="admin"){
        page.on("dialog",dialog=>dialog.accept());
        await page.locator('input[type="file"]').setInputFiles({name:"attendance.csv",mimeType:"text/csv",buffer:Buffer.from("RollNumber,Date,Period,SubjectCode,Status\nR001,2026-01-05,1,MATH,P")});
        await page.getByRole("button",{name:"Preview import",exact:true}).click();
        await page.getByRole("button",{name:"Confirm and import",exact:true}).waitFor();
        assert.equal(await db.attendanceSession.count({where:{tenantId,source:"import"}}),0);
        await page.getByRole("button",{name:"Confirm and import",exact:true}).click();
        await page.getByRole("heading",{name:"Attendance import committed",exact:true}).waitFor();
        await page.getByRole("button",{name:"Undo batch",exact:true}).waitFor();
        assert.equal(await db.attendanceSession.count({where:{tenantId,source:"import"}}),1);
        await page.getByRole("button",{name:"Undo batch",exact:true}).click();
        await page.getByRole("cell",{name:"Undone",exact:true}).waitFor();
        assert.equal(await db.attendanceSession.count({where:{tenantId,source:"import"}}),0);
        await page.waitForLoadState("networkidle",{timeout:8000}).catch(()=>{});
        await Promise.allSettled(pending);pending=[];
      }
      if(label==="parent"&&href==="/parent"){
        await page.getByRole("button",{name:"Synthetic student",exact:true}).click();
        await page.getByRole("tab",{name:"Hostel",exact:true}).waitFor();
        await page.getByRole("tab",{name:"Bus",exact:true}).waitFor();
        if(process.env.SIDEBAR_ATTENDANCE_ONLY==="1"){await page.getByRole("tab",{name:"Attendance",exact:true}).click();await page.getByRole("heading",{name:"Daily attendance",exact:true}).waitFor();}
        await page.getByRole("tab",{name:"Hostel",exact:true}).click();
        await page.getByText("No room has been assigned to your child yet.",{exact:true}).waitFor();
        await page.getByRole("tab",{name:"Bus",exact:true}).click();
        await page.getByText("No bus is assigned to your child.",{exact:true}).waitFor();
        await page.getByRole("button",{name:"Synthetic day scholar",exact:true}).click();
        await page.getByText("R002",{exact:false}).first().waitFor();
        assert.equal(await page.getByRole("tab",{name:"Hostel",exact:true}).count(),0);
        assert.equal(await page.getByRole("tab",{name:"Bus",exact:true}).count(),0);
        await page.waitForLoadState("networkidle",{timeout:8000}).catch(()=>{});
        await Promise.allSettled(pending);pending=[];
      }
      if(process.env.SIDEBAR_RELEASE_ONLY==="1" && ["student","parent","faculty","accountant"].includes(label)){
        await page.setViewportSize({width:390,height:844});
        if(await page.getByRole("button",{name:"Switch to Telugu"}).count())await page.getByRole("button",{name:"Switch to Telugu"}).click();
        assert.equal(await page.locator("html").getAttribute("lang"),"te");
        await page.waitForTimeout(250);
        const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
        pages.push({label,page:href,language:"te",width:390,overflow});
        await page.getByRole("button",{name:"Switch to English"}).click();
      }
      if(process.env.SIDEBAR_POLISH_ONLY==="1"){
        if(label==="admin"){
          const row=page.getByRole("row").filter({hasText:"Science"}).first();
          await row.getByRole("button",{name:"Edit",exact:true}).click();
          await page.getByRole("heading",{name:"Edit department",exact:true}).waitFor();
          await page.locator(".modal-close").click();
          await row.getByRole("button",{name:"More actions",exact:true}).click();
          const menu=page.locator(".table-action-popup");
          await menu.waitFor();
          assert.equal(await menu.getByRole("button",{name:"Delete",exact:true}).count(),1);
          assert.equal(await menu.locator(".danger-action").count(),1);
          await menu.getByRole("button",{name:"Delete",exact:true}).click();
          await page.getByRole("heading",{name:"Are you sure?",exact:true}).waitFor();
          await page.getByRole("button",{name:"Cancel",exact:true}).click();
          assert.equal(await db.department.count({where:{tenantId,name:"Science"}}),1);
          await row.getByRole("button",{name:"More actions",exact:true}).click();
          await page.keyboard.press("Escape");
          await menu.waitFor({state:"hidden"});
          // Confirm an actual delete only for an isolated empty fixture department.
          const disposable=page.getByRole("row").filter({hasText:"Disposable department"});
          await disposable.getByRole("button",{name:"More actions",exact:true}).click();
          await menu.getByRole("button",{name:"Delete",exact:true}).click();
          await page.locator(".modal-panel").getByRole("button",{name:"Delete",exact:true}).click();
          await disposable.waitFor({state:"detached"});
          assert.equal(await db.department.count({where:{tenantId,name:"Disposable department"}}),0);
          assert.equal(await db.department.count({where:{tenantId,name:"Science"}}),1);
        }
        if(["student","parent","faculty","accountant","admin"].includes(label)){
          await page.setViewportSize({width:390,height:844});
          const optionValues=await page.locator("select").evaluateAll(selects=>selects.map(s=>[...s.options].map(o=>o.value)));
          await page.getByRole("button",{name:"Switch to Telugu"}).click();
          assert.equal(await page.locator("html").getAttribute("lang"),"te");
          await page.waitForTimeout(150);
          assert.deepEqual(await page.locator("select").evaluateAll(selects=>selects.map(s=>[...s.options].map(o=>o.value))),optionValues,"Language changed select values");
          const overflow=await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth);
          pages.push({label,page:href,language:"te",width:390,overflow});
          await page.getByRole("button",{name:"Switch to English"}).click();
          await page.setViewportSize({width:1280,height:900});
        }
      }
      const actual=new URL(page.url());
      if(actual.pathname!==href.split("?")[0])issues.push({label,page:href,type:"redirect",actual:actual.pathname});
      // At least the auth and tenant calls must have completed for college screens.
      if(!platform && !await page.locator(".dashboard-shell").count())issues.push({label,page:href,type:"no-dashboard"});
      pages.push({label,page:href,calls:records.length-start});
    }
   }finally{await context.close();}
  }
  const report=JSON.stringify({pages,records,issues,layouts},null,2);
  if(process.env.SIDEBAR_REPORT)require("node:fs").writeFileSync(process.env.SIDEBAR_REPORT,report);
  console.log(report);
  if(layoutAudit&&process.env.SIDEBAR_LAYOUT_STRICT==="1")assert.deepEqual(layouts.filter(x=>x.overflow>2).map(({label,page,width,overflow})=>({label,page,width,overflow})),[],"Page horizontal overflow");
  assert.equal(issues.length,0,`${issues.length} sidebar issues; inspect the JSON report`);
 }finally{
  await browser?.close();await new Promise(r=>listener.close(r));await db.$disconnect();
 }
})().catch(error=>{console.error(error.message);process.exitCode=1;});
