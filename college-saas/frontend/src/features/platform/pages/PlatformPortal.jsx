import React, {useEffect,useState} from "react";
import {Link,Navigate,Outlet,useLocation,useNavigate,useOutletContext} from "react-router-dom";
import platformApi from "../../../services/platformApi";
import WorkspaceIcon from "../../../components/ui/WorkspaceIcon";

export const PLATFORM_LINKS = [
  ["/platform/dashboard","Overview","home"],
  ["/platform/dashboard#platform-colleges","Colleges","users"],
  ["/platform/dashboard#platform-support","Support inbox","message"],
  ["/platform/dashboard#platform-leads","Demo requests","calendar"],
  ["/platform/partners","Reseller partners","users"],
  ["/platform/dashboard#platform-activity","Recent actions","history"],
  ["/platform/dashboard#platform-messaging","Messaging providers","message"],
];
const PARTNER_LINKS = [
  ["/platform/partner","My colleges","users"],
  ["/platform/partner#partner-invite","Invite a college","plus"],
];

export default function PlatformPortal(){
  const navigate=useNavigate(), {pathname,hash}=useLocation();
  const [account,setAccount]=useState(null),[error,setError]=useState(""),[mobileOpen,setMobileOpen]=useState(false);
  const signedIn=Boolean(sessionStorage.getItem("platformSignedIn"));
  useEffect(()=>{
    if(!signedIn)return;
    const controller=new AbortController();
    platformApi.get("/platform/me",{signal:controller.signal}).then(({data})=>setAccount(data.data)).catch(err=>{
      if(controller.signal.aborted)return;
      if([401,403].includes(err.response?.status)){sessionStorage.removeItem("platformSignedIn");navigate("/platform",{replace:true});}
      else setError("Could not load your platform account. Refresh the page to retry.");
    });
    return ()=>controller.abort();
  },[signedIn,navigate]);
  useEffect(()=>{setMobileOpen(false);},[pathname,hash]);
  useEffect(()=>{
    if(!mobileOpen)return;
    const close=e=>{if(e.key==="Escape"){setMobileOpen(false);document.getElementById("mobile-menu-btn")?.focus();}};
    window.addEventListener("keydown",close);return ()=>window.removeEventListener("keydown",close);
  },[mobileOpen]);
  useEffect(()=>{
    if(!account||!hash)return;
    const target=()=>document.getElementById(hash.slice(1));
    if(target()){target().scrollIntoView();return;}
    // The nested dashboard is lazy-loaded; wait for its section when navigating from Profile.
    const observer=new MutationObserver(()=>{if(target()){target().scrollIntoView();observer.disconnect();}});
    observer.observe(document.body,{subtree:true,childList:true});
    return ()=>observer.disconnect();
  },[account,pathname,hash]);
  const logout=async()=>{
    try{await platformApi.post("/platform/logout");sessionStorage.removeItem("platformSignedIn");navigate("/platform",{replace:true});}
    catch{setError("Could not sign out. Please try again.");}
  };
  if(!signedIn)return <Navigate to="/platform" replace/>;
  if(!account)return <main className="loading-state" role="status">{error||"Loading platform account…"}</main>;
  if(account.isPartner&&!["/platform/partner","/platform/profile"].includes(pathname))return <Navigate to="/platform/partner" replace/>;
  if(!account.isPartner&&pathname==="/platform/partner")return <Navigate to="/platform/dashboard" replace/>;
  const items=account.isPartner?PARTNER_LINKS:PLATFORM_LINKS;
  const menuLink=([to,label,icon])=>{
    const active=to===pathname+hash;
    return <Link key={to} to={to} className={`sidebar-link${active?" active":""}`} aria-current={active?"page":undefined} onClick={()=>{
      setMobileOpen(false);
      if(to.includes("#"))document.getElementById(to.split("#")[1])?.scrollIntoView();
      else if(to===pathname)window.scrollTo({top:0});
    }}><WorkspaceIcon name={icon}/><span>{label}</span></Link>;
  };
  return <div className="dashboard-shell dashboard-refresh campus-platform" data-panel="platform" data-role="platform">
    {mobileOpen&&<button className="dashboard-drawer-backdrop" aria-label="Close navigation menu" onClick={()=>setMobileOpen(false)}/>}
    <aside id="platform-nav" className={`dashboard-sidebar${mobileOpen?" is-open":""}`} aria-label="Platform navigation">
      <div className="brand"><span className="campus-brand-icon"><WorkspaceIcon name="cap" size={31}/></span><div><div className="brand-name">{import.meta.env.VITE_PLATFORM_NAME||"Campus Cloud"}</div><div className="brand-role">{account.isPartner?"Partner":"SaaS owner"}</div></div></div>
      <nav className="sidebar-pages" aria-label="Platform pages">{items.map(menuLink)}</nav>
      <div className="sidebar-account">
        {menuLink(["/platform/profile","My Profile","person"])}
        <button type="button" className="sidebar-link dashboard-signout" onClick={logout}><WorkspaceIcon name="exit"/>Logout</button>
        <div className="premium-account-card"><span className="workspace-avatar" aria-hidden="true">{account.name?.trim().split(/\s+/).slice(0,2).map(part=>part[0]).join("").toUpperCase()||"?"}</span><div><strong title={account.name}>{account.name}</strong><small>{account.isPartner?"Reseller partner":"Platform administrator"}</small></div></div>
      </div>
    </aside>
    <div className="dashboard-main">
      <header className="dashboard-topbar">
        <button type="button" className="btn btn-ghost btn-sm" id="mobile-menu-btn" aria-label="Open navigation menu" aria-expanded={mobileOpen} aria-controls="platform-nav" onClick={()=>setMobileOpen(v=>!v)}>{mobileOpen?"×":"☰"}</button>
        <div className="workspace-heading"><span className="workspace-role">{account.isPartner?"Partner":"SaaS Owner"} Workspace</span><strong className="dashboard-topbar-title">{pathname==="/platform/profile"?"My Profile":pathname==="/platform/partners"?"Reseller partners":account.isPartner?"My colleges":"Platform console"}</strong></div>
        <span className="dashboard-user-name">{account.name}</span>
      </header>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <Outlet context={account}/>
    </div>
  </div>;
}
export function PlatformProfile(){
  const account=useOutletContext();
  return <main className="dashboard-content"><div className="page-header"><h2>My Profile</h2></div><section className="card card-pad"><h3>{account.name}</h3><dl className="campus-detail-list"><div><dt>Role</dt><dd>{account.isPartner?"Reseller partner":"Platform administrator"}</dd></div></dl><p>Contact the platform owner to update your account details.</p></section></main>;
}
