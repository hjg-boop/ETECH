import ProgramFilter from "../components/academic/ProgramFilter";
import React, { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Link, matchPath, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import api from "../services/api";
import { SIDEBAR_LINKS, isProfileLink, workspaceLinks, CANTEEN_LINKS } from "../utils/sidebarLinks";
import { SITE } from "../config/siteConfig";
import { useTenant } from "../context/TenantContext";
import InstallPortal from "../components/public/InstallPortal";
import SubscriptionBanner from "../components/billing/SubscriptionBanner";
import VerifyEmailBanner from "../components/auth/VerifyEmailBanner";
import SupportModeBanner from "../components/auth/SupportModeBanner";
import ThemeToggle from "../components/ui/ThemeToggle";
import "../styles/dashboard-refresh.css";
import "../styles/campus-workspace.css";
import "../styles/responsive-layout.css";
import WorkspaceIcon, { navigationIcon } from "../components/ui/WorkspaceIcon";
import { tr } from "../utils/language";
import {studentCanUse,studentServiceForPath} from "../utils/studentEligibility";

// Sidebar entries that belong to a plan feature: hidden when the plan lacks it.
const FEATURE_PATHS = { "/accountant/campus-charges":"campusTools", "/staff/canteen-purchases": "staffCanteenPurchases", "/online-exams": "onlineExams", "/library": "library", "/transport": "transport", "/student/bus": "transport", "/hostel": "hostel", "/admin/campus-tools": "campusTools", "/admin/campus-operations-plus": "campusTools", "/student/campus": "campusTools" };
const gatedBy = (to) => Object.entries(FEATURE_PATHS).find(([frag]) => to.includes(frag))?.[1];

const SetTitle = createContext(null);

function readNav(key) {
  try { return JSON.parse(sessionStorage.getItem(key)) || {}; }
  catch { return {}; }
}

function writeNav(key, value) {
  try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* navigation is still usable without storage */ }
}

export function DashboardPortal() {
  const { user } = useAuth();
  const { tenant } = useTenant();
  const [title, setTitle] = useState("");
  const accountKey = `${tenant?.slug || ""}/${user.role}/${user._id || user.id}`;
  return <SetTitle.Provider value={setTitle}>
    <DashboardShell key={accountKey} title={title} storageKey={`cp_navigation/${accountKey}`}>
      <Outlet />
    </DashboardShell>
  </SetTitle.Provider>;
}

function DashboardLayout({ children, title }) {
  const setTitle = useContext(SetTitle);
  useLayoutEffect(() => {
    if (!setTitle) return;
    setTitle(title);
    return () => setTitle("");
  }, [setTitle, title]);
  return setTitle ? children : <DashboardShell title={title}>{children}</DashboardShell>;
}

function DashboardShell({ children, title, storageKey = "cp_navigation/fallback" }) {
  const { user, profile, logout } = useAuth();
  const { hasFeature } = useTenant();
  const [grants, setGrants] = useState([]);
  const workspaceAccount = ["staff","faculty","hod","accountant"].includes(user?.role);
  useEffect(() => {
    if (!workspaceAccount) return;
    const controller = new AbortController();
    api.get("/staff-access/mine",{signal:controller.signal}).then(({data}) => {
      if (!controller.signal.aborted) setGrants(Array.isArray(data.data) ? data.data : []);
    }).catch(() => { if (!controller.signal.aborted) setGrants([]); });
    return () => controller.abort();
  }, [workspaceAccount, user?.id, user?._id]);
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [language, setLanguage] = useState(() => localStorage.getItem("cp_language") === "te" ? "te" : "en");
  const [closed, setClosed] = useState(() => readNav(storageKey).closed || {});
  const sidebar = useRef(null);
  const scrollTop = useRef(readNav(storageKey).scrollTop || 0);

  useLayoutEffect(() => {
    if (sidebar.current) sidebar.current.scrollTop = scrollTop.current;
  }, [storageKey]);

  useEffect(() => { setMobileOpen(false); }, [pathname]);
  useEffect(() => {
    if (!mobileOpen) return;
    const escape = (event) => {
      if (event.key === "Escape") {
        setMobileOpen(false);
        document.getElementById("mobile-menu-btn")?.focus();
      }
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [mobileOpen]);

  useEffect(() => { document.documentElement.lang = language; }, [language]);
  if (!user) return null;
  const panelFor = (role, path) => {
    const workspacePanels = [
      ["/staff/principal", "principal"], ["/staff/vice-principal", "principal"],
      ["/staff/growth/crm","admission"], ["/staff/growth/development","placement"], ["/staff/growth/exam","exam"],
      ["/staff/admissions", "admission"], ["/staff/examination", "exam"],
      ["/staff/library", "librarian"], ["/staff/hostel", "warden"],
      ["/staff/transport", "transport"], ["/staff/placement", "placement"],
      ["/staff/hr", "hr"], ["/staff/payroll-filings", "hr"],
      ["/staff/website", "website"], ["/staff/reception", "admission"],
      ["/staff/canteen", "accountant"],
    ];
    const workspace = workspacePanels.find(([prefix]) => path === prefix || path.startsWith(`${prefix}/`));
    if (workspace) return workspace[1];
    return ({ admin: "college-admin", hod: "hod", faculty: "faculty", student: "student", parent: "parent", accountant: "accountant", examination_cell: "exam", admission_officer: "admission", librarian: "librarian", hostel_warden: "warden", transport_manager: "transport", placement_officer: "placement", hr_manager: "hr", payroll: "hr", website_manager: "website" })[role] || "college-admin";
  };
  const panel = panelFor(user.role, pathname);
  const canteenWorkspace = pathname === "/staff/canteen";
  const roleName = canteenWorkspace ? tr("Canteen Staff", language) : tr(({ admin: "College Admin", hod: "HOD", staff: "Staff" })[user.role] || user.role.replaceAll("_", " "), language);
  const toggleLanguage = () => { const next=language==="en"?"te":"en"; localStorage.setItem("cp_language",next); setLanguage(next); document.documentElement.lang = next; window.dispatchEvent(new Event("campus-language")); };
  const roleLinks = (SIDEBAR_LINKS[user.role] || []).filter((l) => (!gatedBy(l.to) || hasFeature(gatedBy(l.to))) && (l.to !== "/staff/canteen-purchases" || hasFeature("campusTools")) && (user.role !== "student" || studentCanUse(profile,studentServiceForPath(l.to))));
  const profileLink = roleLinks.find(isProfileLink);
  const grantedLinks = [...workspaceLinks(grants,hasFeature), ...[
    ["admission_officer","crm","Admissions CRM"],["placement_officer","development","Student development"],["examination_cell","exam","Exam allocation"]
  ].filter(([grant])=>grants.includes(grant)).map(([grant,path,label])=>({grant,to:"/staff/growth/"+path,label,end:true}))];
  const primaryLinks = roleLinks.filter(link=>!isProfileLink(link));
  // Assigned operational workspaces sit just below a non-teaching staff dashboard.
  // Teaching/finance roles retain their own daily work first.
  const links = canteenWorkspace && grantedLinks.some(link=>link.grant==="canteen_staff")
    ? [...CANTEEN_LINKS, {label:"My Workspaces",to:"/staff",end:true}, ...grantedLinks.filter(link=>link.grant!=="canteen_staff")]
    : user.role==="staff" ? [primaryLinks[0],...grantedLinks,...primaryLinks.slice(1)]
    : [...primaryLinks,...grantedLinks];
  const groups = new Map();
  for (const link of links) {
    const key = link.group || "";
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(link);
  }

  function toggle(group) {
    const next = { ...closed, [group]: !closed[group] };
    setClosed(next);
    writeNav(storageKey, { closed: next, scrollTop: scrollTop.current });
  }

  const mobileLinks = {
    student: [
      { to: "/student", label: "Home", icon: "home", end: true },
      { to: "/student/timetable", label: "Classes", icon: "calendar" },
      { to: "/student/results", label: "Results", icon: "chart" },
      { to: "/approvals", label: "Requests", icon: "file" },
      { to: "/student/promotion-history", label: "History", icon: "history" },
      { to: "/student/profile", label: "Profile", icon: "person" },
    ],
    admin: [
      { to: "/admin", label: "Home", icon: "home", end: true },
      { to: "/admin/students", label: "Students", icon: "users" },
      { to: "/admin/faculty", label: "Faculty", icon: "users" },
      { to: "/approvals", label: "Approvals", icon: "file" },
      { to: "/admin/reports", label: "Reports", icon: "chart" },
    ],
    faculty: [
      { to: "/faculty", label: "Home", icon: "home", end: true },
      { to: "/faculty/classes", label: "Classes", icon: "calendar" },
      { to: "/faculty/attendance", label: "Attendance", icon: "calendar" },
      { to: "/faculty/marks", label: "Marks", icon: "file" },
    ],
    hod: [
      { to: "/hod", label: "Home", icon: "home", end: true },
      { to: "/hod/students", label: "Students", icon: "users" },
      { to: "/hod/attendance", label: "Attendance", icon: "calendar" },
      { to: "/hod/faculty", label: "Faculty", icon: "users" },
    ],
  }[user.role] || [];

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="dashboard-shell dashboard-refresh" data-role={user.role} data-panel={panel} style={{ "--college-primary": SITE.primaryColor || "#1e3a8a", "--college-accent": SITE.accentColor || SITE.primaryColor || "#1e3a8a" }}>
      <a className="dashboard-skip" href="#dashboard-content" onClick={(event) => {
        event.preventDefault();
        document.getElementById("dashboard-content")?.focus();
      }}>Skip to main content</a>
      {mobileOpen && (
        <button
          className="dashboard-drawer-backdrop"
          aria-label="Close navigation menu"
          onClick={() => setMobileOpen(false)}
        />
      )}
      <aside id="dashboard-nav" aria-label="Portal navigation"
        className={`dashboard-sidebar${mobileOpen ? " is-open" : ""}`}
      >
        <div className="brand">
          <span className="campus-brand-icon">{SITE.logoUrl ? <img src={SITE.logoUrl} alt="" /> : <WorkspaceIcon name="cap" size={31} />}</span>
          <div><div className="brand-name">{import.meta.env.VITE_PLATFORM_NAME || "Campus Cloud"}</div>
          <div className="brand-role">{SITE.shortName}</div></div>
        </div>
        <nav className="sidebar-pages" aria-label="Portal pages" ref={sidebar} onScroll={event=>{
          scrollTop.current=event.currentTarget.scrollTop;
          writeNav(storageKey,{closed,scrollTop:scrollTop.current});
        }}>
          {[...groups.entries()].map(([group, entries], index) => {
            const active = entries.some(({ to, end }) => matchPath({ path: to, end: Boolean(end) }, pathname));
            const id = `dashboard-group-${index}`;
            return <div key={group}>
              {group && <h2 className="sidebar-group-label">
                <button type="button" aria-expanded={!closed[group]} aria-controls={id}
                  className={active && closed[group] ? "sidebar-group-toggle has-active" : "sidebar-group-toggle"}
                  onClick={() => toggle(group)}>
                  {tr(group, language)}<span aria-hidden="true">{closed[group] ? "+" : "−"}</span>
                  {active && closed[group] && <span className="sr-only"> (contains current page)</span>}
                </button>
              </h2>}
              <div id={id} hidden={Boolean(closed[group])}>
                {entries.map((link) => {
                  const content=<><WorkspaceIcon name={navigationIcon(link.label)}/><span>{tr(link.label, language)}</span></>;
                  if(canteenWorkspace&&link.to.includes("?")){
                    const active=(new URLSearchParams(search).get("tab")||"board")===new URLSearchParams(link.to.split("?")[1]).get("tab");
                    return <Link key={link.to} to={link.to} onClick={()=>setMobileOpen(false)} aria-current={active?"page":undefined} className={`sidebar-link${active?" active":""}`}>{content}</Link>;
                  }
                  return <NavLink key={link.to} to={link.to} end={link.end} onClick={()=>setMobileOpen(false)} className={({isActive})=>`sidebar-link${isActive?" active":""}`}>{content}</NavLink>;
                })}
              </div>
            </div>;
          })}
        </nav>
        <div className="sidebar-account">
          {profileLink && <NavLink end to={profileLink.to} onClick={()=>setMobileOpen(false)} className={({isActive})=>`sidebar-link${isActive?" active":""}`}>
            <WorkspaceIcon name="person"/><span>{tr(profileLink.label,language)}</span>
          </NavLink>}
          <button type="button" className="sidebar-link dashboard-signout" onClick={handleLogout}>
            <WorkspaceIcon name="exit" /> {tr("Logout", language)}
          </button>
          <div className="premium-account-card">
            <span className="workspace-avatar" aria-hidden="true">{user.name?.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "?"}</span>
            <div><strong title={user.name}>{user.name}</strong><small title={roleName}>{roleName}</small></div>
          </div>
        </div>
      </aside>

      <div className="dashboard-main">
        <div className="dashboard-topbar">
          <button
            className="btn btn-ghost btn-sm"
            aria-label={mobileOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileOpen}
            aria-controls="dashboard-nav"
            id="mobile-menu-btn"
            onClick={() => setMobileOpen((v) => !v)}
          >
            <span aria-hidden="true">{mobileOpen ? "×" : "☰"}</span>
          </button>
          <div className="workspace-heading">
            <span className="workspace-role">{roleName} Workspace</span>
            <strong className="dashboard-topbar-title">{tr(title || "Overview", language)}</strong>
            <strong className="workspace-mobile-brand">{SITE.shortName || import.meta.env.VITE_PLATFORM_NAME || "Campus Cloud"}</strong>
          </div>
          <div className="dashboard-user-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={toggleLanguage} aria-label={language === "en" ? "Switch to Telugu" : "Switch to English"}>{language === "en" ? "తెలుగు" : "English"}</button>
            {["parent", "student"].includes(user.role) && <InstallPortal />}
            <ThemeToggle />
            {user.role === "student" && <Link to="/student/notices" className="workspace-icon-button workspace-notices" aria-label="Notices"><WorkspaceIcon name="bell" /></Link>}
            <span className="workspace-avatar" aria-hidden="true">{user.name?.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>
            <span className="dashboard-user-name">{user.name}</span>
            <button type="button" className="workspace-icon-button" onClick={handleLogout} aria-label="Logout" title="Logout"><WorkspaceIcon name="exit" /></button>
          </div>
        </div>
        <main id="dashboard-content" className="dashboard-content" tabIndex={-1}>
          <SupportModeBanner />
          <VerifyEmailBanner />
          <SubscriptionBanner />
          {["admin","hod","faculty","accountant"].includes(user.role) && /\/(students|subjects|sections|departments|timetable|exams|fee-records|fees|reports|academic-progress)(\/|$)/.test(location.pathname) && <ProgramFilter />}
          {children}
        </main>
      </div>
      {mobileLinks.length > 0 && (
        <nav className="mobile-bottom-nav" aria-label="Main navigation">
          {mobileLinks.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) => `mobile-bottom-link${isActive ? " active" : ""}`}
            >
              <span className="mobile-bottom-icon" aria-hidden="true"><WorkspaceIcon name={link.icon} /></span>
              <span>{tr(link.label, language)}</span>
            </NavLink>
          ))}
          {user.role !== "student" && <button className="mobile-bottom-link" onClick={() => setMobileOpen(true)} aria-label="Open more navigation options">
            <span className="mobile-bottom-icon" aria-hidden="true"><WorkspaceIcon name="more" /></span>
            <span>More</span>
          </button>}
        </nav>
      )}
    </div>
  );
};

export default DashboardLayout;
