import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = file => readFileSync(new URL("../"+file,import.meta.url),"utf8");
const css = read("src/styles/premium-workspace.css");
const palette = Object.fromEntries([...css.matchAll(/--rn-([a-z-]+):\s*(#[0-9a-f]{6});/g)].map(([,key,value])=>[key,value]));
const required = {
  canvas:"#f5f7fb",card:"#ffffff",border:"#e5e7eb",text:"#1f2937",navy:"#14213d",blue:"#2563eb",
  "blue-hover":"#1d4ed8","on-blue":"#ffffff",present:"#16a34a",pending:"#d97706",overdue:"#dc2626"
};
for (const [key,color] of Object.entries(required)) assert.equal(palette[key],color,key);
const luminance = hex => {
  assert.match(hex,/^#[0-9a-f]{6}$/i);
  const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
};
const contrast=(a,b)=> (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
const p=palette;
const pairs = [
  [p.text,p.canvas],[p.text,p.card],[p.muted,p.canvas],[p.muted,p.card],
  [p.link,p.canvas],[p.link,p.card],[p.link,p.soft],
  [p["on-blue"],p.blue],[p["on-blue"],p["blue-hover"]],
  [p["nav-text"],p.navy],[p["nav-muted"],p.navy],[p["nav-text"],p["nav-hover"]],
  [p["disabled-text"],p["disabled-bg"]],[p["urgent-text"],p["urgent-bg"]],
  [p["dark-accent"],p["dark-card"]],[p["dark-accent"],p["dark-soft"]],[p["dark-accent"],p["dark-canvas"]],
  [p["dark-text"],p["dark-card"]],[p["dark-text"],p["dark-canvas"]],
  [p["dark-muted"],p["dark-card"]],[p["dark-muted"],p["dark-canvas"]],
  [p.navy,p["dark-accent"]],["#ffffff",p.navy],["#ffffff",p["blue-hover"]],
  ["#dbeafe",p["blue-hover"]],[p["nav-text"],p["blue-hover"]],
  ["#166534","#dcfce7"],["#92400e","#fef3c7"],["#b91c1c","#fee2e2"],
  ["#ffffff",p["urgent-text"]],["#ffffff","#991b1b"],["#c3e8c1","#344b38"],["#ffdcab","#503e2c"],["#ffc4b9","#58342f"]
];
for(const [fg,bg] of pairs) assert.ok(contrast(fg,bg)>=4.5,`AA contrast ${fg}/${bg}: ${contrast(fg,bg)}`);
assert.ok(contrast(p["control-border"],p.card)>=3,"light input border contrast");
assert.ok(contrast(p["dark-control-border"],p["dark-card"])>=3,"dark input border contrast");
assert.match(css,/--dash-bg: var\(--rn-canvas\);/);
assert.match(css,/--dash-nav: var\(--rn-navy\);/);
assert.match(css,/--dash-bg: var\(--rn-dark-canvas\);/);
assert.match(css,/border-top:3px solid var\(--role-accent\)/);
assert.match(css,/\.btn-primary \{background:var\(--rn-blue\);border-color:var\(--rn-blue\);color:var\(--rn-on-blue\)/);
assert.match(css,/\.sidebar-link\.active \{ background:var\(--premium-nav-active\); color:var\(--rn-on-blue\)/);
assert.match(css,/--premium-nav-active: var\(--rn-blue\);/);
assert.match(css,/\.sidebar-link:hover \{ background:var\(--premium-nav-hover\)/);
assert.match(css,/--premium-nav-hover: var\(--rn-nav-hover\);/);
assert.match(css,/--dash-accent: var\(--role-light\)/);
assert.match(css,/\.badge-success \{background:#dcfce7;color:#166534;.*--rn-present/);
assert.match(css,/\.badge-danger \{background:#fee2e2;color:#b91c1c;.*--rn-overdue/);
assert.match(css,/\.badge-warning \{background:#fef3c7;color:#92400e;.*--rn-pending/);
assert.match(css,/\.badge-info \{background:#dbeafe;color:#1d4ed8;/);
assert.match(css,/\.login-page \.login-card \{background:#fff;color:var\(--rn-text\)/);
assert.match(css,/\.login-page \{[\s\S]*?background:radial-gradient\(ellipse at 15% 0%,var\(--rn-blue-hover\),transparent 65%\),var\(--rn-navy\);/);
assert.match(css,/\.notification-badge,\.notification-count,\.unread-badge\) \{\s*background:var\(--rn-blue\)/);
assert.match(css,/\.badge-urgent \{\s*background:var\(--rn-urgent-bg\)/);
assert.match(css,/\.portal-auth-screen \{[\s\S]*?background:radial-gradient\(ellipse at 15% 0%,var\(--rn-blue-hover\),transparent 65%\),var\(--rn-navy\);/);
assert.match(read("src/features/platform/pages/PlatformLogin.jsx"),/platformApi\.post\("\/platform\/login"/);
assert.match(read("src/features/platform/pages/PlatformLogin.jsx"),/loading-state portal-auth-screen/);
assert.match(read("src/features/auth/pages/Login.jsx"),/loading-state portal-auth-screen/);
const workspace=read("src/styles/campus-workspace.css");
const dashboard=read("src/styles/dashboard-refresh.css");
assert.doesNotMatch(workspace,/\[data-panel="[^"]+"\]\s*\{\s*--dash-accent/,"No older role colors should override the unified palette");
for (const file of [workspace,dashboard]) {
  assert.match(file,/--dash-nav: var\(--rn-navy\);/);
  assert.match(file,/\.sidebar-link\.active \{ background: var\(--rn-blue\); color: var\(--rn-on-blue\)/);
}
assert.match(read("src/layouts/DashboardLayout.jsx"),/dashboard-shell dashboard-refresh/);
assert.match(read("src/features/platform/pages/PlatformPortal.jsx"),/dashboard-shell dashboard-refresh/);
assert.match(read("src/utils/theme.js"),/return "light";/);
assert.match(read("index.html"),/name="theme-color" content="#14213d"/);
const manifest=JSON.parse(read("public/manifest.webmanifest"));
assert.equal(manifest.theme_color,p.navy);
assert.equal(manifest.background_color,p.canvas);
assert.match(read("public/offline.html"),/background:#2563eb;color:#fff/);
assert.match(read("public/sw.js"),/portal-shell-v3/);
const source=read("src/features/marketing/pages/Landing.jsx");
const pricing=read("src/features/marketing/pages/marketing.css");
assert.match(source,/api\.get\("\/tenants\/plans"/);
assert.match(source,/p\.priceInrMonthly == null \? "Custom pricing" : inr\(p\.priceInrMonthly\)/);
assert.match(source,/p\.limits\.students/);
assert.match(source,/p\.limits\.faculty/);
assert.match(source,/mk-plan-details/);
assert.match(source,/mk-compare/);
assert.match(pricing,/@media\(max-width:959px\)\s*\{\s*\.mk-pricing \.mk-plans \{grid-template-columns:minmax\(0,1fr\)/);
assert.match(pricing,/\.mk-pricing \.mk-plan > \.mk-btn \{[^}]*min-height:46px/);
assert.match(pricing,/\.mk-btn-primary \{background:var\(--rn-blue\);color:var\(--rn-on-blue\)!important/);
assert.match(pricing,/\.mk-signup \.mk-form \.mk-btn-primary \{width:100%;min-height:44px;/);
assert.match(read("src/features/marketing/pages/Signup.jsx"),/className="mk mk-signup"/);
const health=read("src/styles/api-health.css");
assert.match(health,/background: radial-gradient\(ellipse at 20% 0%, var\(--rn-blue-hover\), transparent 62%\), var\(--rn-navy\);/);
assert.match(health,/background: var\(--rn-blue\); color: var\(--rn-on-blue\)/);
const billing=read("src/features/admin/pages/AdminBilling.jsx");
for(const path of ["/tenants/usage","/billing/checkout","/billing/sync","/billing/cancel"]) assert.ok(billing.includes(path));
assert.match(billing,/p\.features\?\.includes\(key\)/);
assert.match(billing,/billing-plan-grid/);
assert.match(billing,/className="billing-meter"/);
for(const style of [css,workspace,dashboard,pricing,health]){
  assert.doesNotMatch(style,/--sf-/,"Retired Student-First palette tokens");
  for(const [,key] of style.matchAll(/var\(--rn-([a-z-]+)\)/g)) assert.ok(palette[key],`Undefined Royal Navy token: ${key}`);
}
console.log(`Professional UI: Royal Navy palette, ${pairs.length} AA text contrast pairs, 2 control borders, shared panels, mobile login/signup and catalogue-driven pricing contracts verified.`);

for (const [page, endpoint, action] of [
  ["PasswordChange", 'api.put("/auth/change-password"', "Update password"],
  ["ForgotPassword", 'api.post("/auth/forgot-password"', "Send reset link"],
  ["ResetPassword", 'api.post(`/auth/reset-password/${token}`', "Reset password"]
]) {
  const text = read("src/features/auth/pages/" + page + ".jsx");
  assert.match(text,/className="portal-auth-screen password-auth-screen"/);
  assert.match(text,/className="card password-auth-card"/);
  assert.match(text,/className="password-auth-form"/);
  assert.match(text,/role="alert"/);
  assert.match(text,/disabled=\{submitting\}/);
  assert.ok(text.includes(endpoint),page+" preserves its API");
  assert.ok(text.includes(action));
  assert.doesNotMatch(text,/style=\{\{/,"Use shared password styles");
  for (const [, id] of text.matchAll(/<input id="([^"]+)"/g)) {
    assert.ok(text.includes('htmlFor="'+id+'"'), "Associated label: "+id);
  }
}
const change = read("src/features/auth/pages/PasswordChange.jsx");
assert.match(change,/autoComplete="current-password"/);
assert.match(change,/autoComplete="new-password" minLength=\{12\}/);
assert.match(change,/await logout\(\);\s*navigate\("\/login", \{ replace: true \}\)/);
assert.match(css,/\.password-auth-card\s*\{[^}]*width:min\(100%,460px\)/);
assert.match(css,/\.password-auth-form \.field input\s*\{[^}]*min-height:48px/);
assert.match(css,/\.password-auth-form \.btn-primary\s*\{[^}]*width:100%;min-height:48px/);
console.log("Password UI: shared responsive card, input and button sizing, associated labels, password autocomplete and API contracts verified.");
