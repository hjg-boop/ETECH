async function measureLayout(page,width,height) {
 await page.setViewportSize({width,height});
 await page.waitForTimeout(45);
 return page.evaluate(()=>{
  const visible=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return r.width>1&&r.height>1&&s.visibility!=="hidden"&&s.display!=="none"};
  const root=document.querySelector(".dashboard-content")||document.querySelector(".mk")||document.querySelector("main")||document.body;
  const confined=e=>{for(let p=e.parentElement;p&&p!==root;p=p.parentElement){const s=getComputedStyle(p);if(["auto","scroll","hidden","clip"].includes(s.overflowX))return true;}return false;};
  const name=e=>({tag:e.tagName,cls:String(e.className?.baseVal??e.className??"").slice(0,100),text:(e.innerText||e.getAttribute("aria-label")||"").trim().slice(0,75)});
  const bounds=[...root.querySelectorAll("section,article,form,fieldset,div,table,input,select,textarea,button,a")].filter(e=>visible(e)&&!confined(e)&&!e.closest(".dashboard-sidebar,.mobile-bottom-nav,.dashboard-drawer-backdrop")).map(e=>({e,r:e.getBoundingClientRect()})).filter(({r})=>r.right>innerWidth+2&&r.width>4);
  const buttons=[...root.querySelectorAll("button.btn,a.btn,button.mk-btn,a.mk-btn")].filter(visible);
  const small=innerWidth<=900?buttons.filter(e=>e.getBoundingClientRect().height<43.5).map(name):[];
  const checks=[...root.querySelectorAll("input[type=checkbox],input[type=radio]")].filter(visible).filter(e=>{const r=e.getBoundingClientRect();return r.height>26||r.width>30;}).map(name);
  return {width:innerWidth,overflow:Math.max(0,document.documentElement.scrollWidth-innerWidth),contentOverflow:Math.max(0,root.scrollWidth-root.clientWidth),outside:bounds.slice(0,8).map(({e,r})=>({...name(e),right:Math.round(r.right)})),small:small.slice(0,8),checks:checks.slice(0,8)};
 });
}
module.exports={measureLayout};
