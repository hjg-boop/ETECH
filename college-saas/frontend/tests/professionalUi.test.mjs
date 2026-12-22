import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read = file => readFileSync(new URL("../"+file,import.meta.url),"utf8");
const css = read("src/styles/premium-workspace.css");
const palette = {
  canvas:"#f9fafb",card:"#ffffff",border:"#e5e7eb",text:"#1f2937",muted:"#6b7280",
  teal:"#0d9488","teal-text":"#0f766e","teal-deep":"#115e59","teal-soft":"#ccfbf1",
  mint:"#10b981","mint-text":"#052e16",magenta:"#ec4899","magenta-text":"#350a20",
  present:"#16a34a",pending:"#d97706",overdue:"#dc2626"
};
const luminance = hex => {
  const rgb=hex.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4);
  return .2126*rgb[0]+.7152*rgb[1]+.0722*rgb[2];
};
const contrast=(a,b)=> (Math.max(luminance(a),luminance(b))+.05)/(Math.min(luminance(a),luminance(b))+.05);
for (const [key,color] of Object.entries(palette)) assert.ok(css.includes(`--sf-${key}: ${color};`),key);
const pairs = [
  [palette.text,palette.canvas],[palette.muted,palette.canvas],[palette.muted,palette.card],
  [palette["teal-text"],palette.card],[palette["teal-text"],palette["teal-soft"]],
  ["#f0fdfa",palette["teal-deep"]],["#ffffff",palette["teal-text"]],
  ["#ccfbf1",palette["teal-deep"]],["#134e4a",palette["teal-soft"]],
  [palette["mint-text"],palette.mint],[palette["mint-text"],"#34d399"],
  [palette["magenta-text"],palette.magenta],
  ["#166534","#dcfce7"],["#92400e","#fef3c7"],["#b91c1c","#fee2e2"],
  ["#5eead4","#172525"],["#b7cfce","#172525"],
  ["#e0f2fe","#1d4ed8"],["#ffffff","#1d4ed8"],["#a7f3d0","#1d4ed8"]
];
for(const [fg,bg] of pairs) assert.ok(contrast(fg,bg)>=4.5,`AA contrast ${fg}/${bg}: ${contrast(fg,bg)}`);
assert.ok(contrast(palette.muted,palette.card)>=3,"input border contrast");
assert.match(css,/--dash-bg: var\(--sf-canvas\);/);
assert.match(css,/--dash-nav: var\(--sf-teal-deep\);/);
assert.match(css,/border-top:3px solid var\(--role-accent\)/);
assert.match(css,/\.btn-primary \{background:var\(--sf-mint\);border-color:var\(--sf-mint-text\);color:var\(--sf-mint-text\)/);
assert.match(css,/\.sidebar-link\.active \{ background:var\(--premium-nav-active\)/);
assert.match(css,/\.sidebar-link:hover \{ background:var\(--premium-nav-hover\)/);
assert.match(css,/--dash-accent: var\(--role-light\)/);
assert.match(css,/\.badge-success \{background:#dcfce7;color:#166534;.*--sf-present/);
assert.match(css,/\.badge-danger \{background:#fee2e2;color:#b91c1c;.*--sf-overdue/);
assert.match(css,/\.badge-warning \{background:#fef3c7;color:#92400e;.*--sf-pending/);
assert.match(css,/\.badge-info \{background:#dbeafe;color:#1d4ed8;/);
assert.match(css,/\.login-page \.login-card \{background:#fff;color:var\(--sf-text\)/);
assert.match(css,/\.login-page \{[\s\S]*?background:radial-gradient\(ellipse at 15% 0%,#1d4ed8,transparent 65%\),#172554;/);
assert.match(css,/\.notification-badge,\.notification-count,\.unread-badge,\.badge-urgent/);
assert.equal((css.match(/background:var\(--sf-magenta\)/g)||[]).length,1,"magenta reserved for alert badges");
const workspace=read("src/styles/campus-workspace.css");
assert.doesNotMatch(workspace,/\[data-panel="[^"]+"\]\s*\{\s*--dash-accent/,"No older role colors should override the unified palette");
assert.match(read("src/utils/theme.js"),/return "light";/);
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
console.log("Professional UI: Student-First palette, 20 AA contrast pairs, login, semantic status colors and catalogue-driven pricing contracts verified.");
