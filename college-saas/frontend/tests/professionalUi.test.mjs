import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = file => readFileSync(new URL("../"+file,import.meta.url),"utf8");
const css = read("src/styles/premium-workspace.css");
const palette = {
  platform:"#6d28d9","college-admin":"#1e3a8a",principal:"#9f1239",hod:"#4338ca",faculty:"#0f766e",
  student:"#0ea5e9",parent:"#ea580c",accountant:"#166534",admission:"#0891b2",exam:"#334155",
  librarian:"#92400e",warden:"#be185d",transport:"#ca8a04",placement:"#059669",hr:"#475569",website:"#a21caf"
};
const luminance = hex => {
  const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
};
const contrast=(a,b)=> (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
for(const [role,hex] of Object.entries(palette)){
  const declaration=css.match(new RegExp('\\[data-panel="'+role+'"\\]\\s*\\{([^}]+)\\}'))?.[1];
  assert.ok(declaration,role+" palette missing");
  assert.match(declaration,new RegExp("--role-accent: "+hex+";"));
  const action=declaration.match(/--role-action: (#[0-9a-f]{6});/)?.[1];
  const light=declaration.match(/--role-light: (#[0-9a-f]{6});/)?.[1];
  assert.ok(action&&contrast(action,"#ffffff")>=4.5,role+" white-label contrast");
  assert.ok(light&&contrast(light,"#162136")>=4.5,role+" dark text contrast");
}
assert.doesNotMatch(css,/#346247|#45634b|#284c37/i,"One global sage palette must not override role accents");
assert.match(css,/--dash-bg: #f5f7fa;/);
assert.match(css,/border-top:3px solid var\(--role-accent\)/);
assert.match(css,/\.btn-primary \{background:var\(--role-action\)/);
assert.match(css,/\.sidebar-link\.active \{ background:var\(--premium-nav-active\)/);
assert.match(css,/\.sidebar-link:hover \{ background:var\(--premium-nav-hover\)/);
assert.match(css,/--dash-accent: var\(--role-light\)/);
assert.match(css,/\.badge-success \{background:#dcfce7;color:#166534;/);
assert.match(css,/\.badge-danger \{background:#fee2e2;color:#b91c1c;/);
assert.match(css,/\.badge-warning \{background:#fef3c7;color:#92400e;/);
assert.match(css,/\.badge-info \{background:#dbeafe;color:#1d4ed8;/);
const source=read("src/pages/marketing/Landing.jsx");
const pricing=read("src/pages/marketing/marketing.css");
assert.match(source,/api\.get\("\/tenants\/plans"/);
assert.match(source,/p\.priceInrMonthly == null \? "Custom pricing" : inr\(p\.priceInrMonthly\)/);
assert.match(source,/p\.limits\.students/);
assert.match(source,/p\.limits\.faculty/);
assert.match(source,/mk-plan-details/);
assert.match(source,/mk-compare/);
assert.match(pricing,/@media\(max-width:959px\)\s*\{\s*\.mk-pricing \.mk-plans \{grid-template-columns:minmax\(0,1fr\)/);
assert.match(pricing,/\.mk-pricing \.mk-plan > \.mk-btn \{[^}]*min-height:46px/);
const billing=read("src/pages/admin/AdminBilling.jsx");
for(const path of ["/tenants/usage","/billing/checkout","/billing/sync","/billing/cancel"]) assert.ok(billing.includes(path));
assert.match(billing,/p\.features\?\.includes\(key\)/);
assert.match(billing,/billing-plan-grid/);
assert.match(billing,/className="billing-meter"/);
console.log("Professional UI: 16 original role hues, accessible action/dark contrast, independent status badges, and catalogue-driven pricing contracts verified.");
