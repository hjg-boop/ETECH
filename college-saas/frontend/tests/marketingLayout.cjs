const assert=require("node:assert/strict");
async function verifyMarketingLayout(browser,origin,reportDir){
 const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});
 try{
  await context.addInitScript(()=>localStorage.setItem("cp_theme","light"));
  await context.route("**/*",route=>new URL(route.request().url()).origin===origin?route.continue():route.abort());
  const page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  const response=context.request.get(origin+"/api/tenants/plans");
  await page.goto(origin,{waitUntil:"domcontentloaded"});
  const catalog=(await (await response).json()).data;
  await page.locator(".mk-plan").first().waitFor();
  assert.equal(await page.locator(".mk-plan").count(),catalog.plans.length);
  assert.equal(await page.locator(".mk-landing").evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(245, 247, 251)");
  const featured=page.locator(".mk-plan.featured");
  assert.equal(await featured.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(255, 255, 255)");
  const featuredAction=featured.locator(".mk-btn-primary");
  assert.equal(await featuredAction.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(37, 99, 235)");
  assert.equal(await featuredAction.evaluate(el=>getComputedStyle(el).color),"rgb(255, 255, 255)");
  for(const plan of catalog.plans){
   const card=page.locator(".mk-plan").filter({has:page.getByRole("heading",{name:plan.name,exact:true})});
   assert.equal(await card.locator(".mk-price").innerText(),plan.priceInrMonthly==null?"Custom pricing":`₹${plan.priceInrMonthly.toLocaleString("en-IN")} / month`);
   assert.equal(await card.locator(".mk-plan-limits strong").first().innerText(),plan.limits.students==null?"Unlimited":plan.limits.students.toLocaleString("en-IN"));
   assert.equal(await card.locator(".mk-plan-limits strong").last().innerText(),plan.limits.faculty==null?"Unlimited":plan.limits.faculty.toLocaleString("en-IN"));
   assert.ok(await card.locator("a.mk-btn").isVisible());
  }
  for(const width of [320,390,768,1280]){
   await page.setViewportSize({width,height:844});
   await page.waitForTimeout(60);
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Marketing overflow at "+width);
   const cols=await page.locator(".mk-plans").evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(" ").length);
   if(width<600)assert.equal(cols,1);
   if(width===1280){
    assert.equal(cols,3);
    const actions=await page.locator(".mk-plan > .mk-btn").evaluateAll(es=>es.map(e=>e.getBoundingClientRect().top));
    assert.ok(Math.max(...actions)-Math.min(...actions)<=2,"Desktop plan CTAs are not aligned");
   }
   for(const card of await page.locator(".mk-plan").all()){
    const bounds=await card.locator(".mk-btn").boundingBox();
    assert.ok(bounds && bounds.height>=44,"Plan CTA touch target is too small");
   }
   await page.locator(".mk-compare summary").click();
   assert.ok(await page.locator(".mk-compare").evaluate(e=>e.open));
   assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Comparison overflow at "+width);
   if(width<600)assert.equal(await page.locator(".mk-table tbody tr").first().evaluate(e=>getComputedStyle(e).display),"grid");
   await page.locator(".mk-compare summary").click();
   if(reportDir&&(width===390||width===1280)){
    await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:`${reportDir}/marketing-${width}.png`,fullPage:true});
    await page.locator("#pricing").scrollIntoViewIfNeeded();
    await page.locator("#pricing").screenshot({path:`${reportDir}/pricing-${width}.png`});
   }
  }
  await page.setViewportSize({width:390,height:844});await page.evaluate(()=>window.scrollTo(0,0));
  await page.getByRole("button",{name:"Open menu",exact:true}).click();
  assert.equal(await page.locator("#mk-nav-links").isVisible(),true);
  await page.locator("#mk-nav-links").getByRole("link",{name:"Pricing",exact:true}).click();
  await page.waitForURL(url=>url.hash==="#pricing");
  assert.equal(await page.locator("#mk-nav-links").isVisible(),false);
  const first=page.locator(".mk-plan").first();await first.locator("summary").click();
  assert.ok(await first.locator("details").evaluate(e=>e.open));
  // Verify the signup card and its disabled state in the smallest mobile layout.
  await page.setViewportSize({width:320,height:844});
  await page.goto(origin+"/signup",{waitUntil:"domcontentloaded"});
  const signup=page.locator(".mk-signup .mk-form");
  await signup.waitFor();
  assert.equal(await signup.evaluate(el=>getComputedStyle(el).backgroundColor),"rgb(255, 255, 255)");
  const submit=signup.locator("button[type=submit]");
  assert.ok(await submit.isDisabled());
  assert.ok(await submit.evaluate(el=>el.getBoundingClientRect().height>=44));
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"Signup horizontal overflow");
  assert.equal(errors.length,0,JSON.stringify(errors));
  console.log("Pricing catalogue, 320/390/768/1280px layouts, comparison, nav and plan details verified.");
 }finally{await context.close()}
}
module.exports={verifyMarketingLayout};
