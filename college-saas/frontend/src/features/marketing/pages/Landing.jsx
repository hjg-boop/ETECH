import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../../services/api";
import WorkspaceIcon from "../../../components/ui/WorkspaceIcon";
import "./marketing.css";

export const PLATFORM_NAME = import.meta.env.VITE_PLATFORM_NAME || "Campus Cloud";
const SALES_EMAIL = import.meta.env.VITE_SALES_EMAIL || "";

const MODULES = [
  ["Admissions & enquiries", "Capture admission enquiries and manage the college's student intake."],
  ["Student information & promotion", "Student profiles, Excel import, roll numbers, sections, academic years and controlled year/semester promotion."],
  ["Academic management", "Manage departments, branches, subjects, sections, teaching assignments and academic-year fee structures."],
  ["Attendance & class operations", "Period-wise student attendance, staff attendance and class-scoped faculty workspaces."],
  ["Exams, results & approvals", "Exam schedules, marks, online exams, result review, published results and hall-ticket workflows."],
  ["Fees, hostel & transport charges", "Cohort-aware fee heads, student balances, service-based hostel/bus fees, collections and printable receipts."],
  ["Timetables & teaching", "Section timetables, faculty schedules, teaching records and academic duties."],
  ["Parent portal & alerts", "Give parents access to linked student information and send configured college updates."],
  ["Library & study resources", "Manage book issues and returns, study materials and assignments."],
  ["Hostel & transport operations", "Manage hostel rooms and complaints, transport records and student bus information."],
  ["Recruitment & employee records", "Manage hiring, employment terms, onboarding, exits and staff roles."],
  ["Payroll & staff workspaces", "Prepare employee payroll records, payslips and role-specific staff workspaces."],
  ["Approvals & campus requests", "Route leave, grievance and operational requests to the right college approvers."],
  ["Reports & student follow-up", "Use reports, the Student Success Radar and Data Health Center to find records needing attention."],
  ["Certificates & ID cards", "Generate college-branded certificates and ID cards with verification support."],
  ["Assets & visitor passes", "Track campus assets and maintenance tasks, and issue reception visitor passes."],
  ["Campus budgets & canteen counter", "Create and approve department budgets, record spend, manage a canteen menu, and track counter orders (Enterprise)."],
  ["RFID device event integration", "Accept secured RFID card events from compatible device adapters; the vendor adapter and hardware setup are required (Enterprise)."],
  ["Inventory and purchase approvals", "Track stock, low-stock thresholds, supplier purchase drafts, approvals and received quantities (Enterprise)."],
  ["Cashbook and event reconciliation", "Record basic income/expense entries and mark transactions reconciled (Enterprise); not a statutory accounting or GST system."],
  ["Campus events and feedback", "Publish events for student registration and collect one response per student for each survey (Enterprise)."],
  ["Student canteen ordering", "Let students order available canteen items and track counter preparation; pay at collection (Enterprise)."],
  ["Class-matched digital course resources", "Publish reading, video and file links to the matching branch, year, semester and section (Enterprise)."],
  ["College website & branding", "Edit college branding and public website content from the admin workspace."],
  ["Role-based, tenant-isolated access", "Give each role the records and workflows it needs, with college data kept separate."],
];

const VALUE = [
  ["Your own branded website", "Your logo, colours, slider, highlights bar, recruiters and accreditations - edited by your admin in minutes, no developer needed."],
  ["Live at your own address", "Your college gets its own portal address, and Enterprise colleges can use their own domain."],
  ["Your data stays yours", "Every college is isolated from every other. If a subscription lapses the portal turns read-only - nothing is deleted."],
  ["Set up in a day", "Create your college, import students from Excel and start taking attendance and fees the same day."],
  ["Reach students before they fall behind", "Turn attendance and published results into a clear, department-scoped follow-up list for admins and HODs."],
  ["Trust your college records", "Find incomplete student and employee data and send the team directly to the correction workflow."],
];

const STEPS = [
  ["Create your college", "Sign up in a minute. Pick your address and you get a free trial with the full Growth plan - no card needed."],
  ["Set up and import", "Add departments and branches, then import all your students from an Excel sheet."],
  ["Go live", "Share the portal with staff and students. Upgrade only when you're ready."],
];

const FEATURE_ROWS = [
  ["Admissions, students & student promotion", []],
  ["Academic years, departments, branches & sections", []],
  ["Faculty workspaces and teaching assignments", []],
  ["Attendance, marks, timetable and notices", []],
  ["Exams, results, result review and hall tickets", []],
  ["Parent portal and linked student records", []],
  ["Recruitment, employee records and payroll", []],
  ["Approval workflows and campus requests", []],
  ["Student Success Radar and Data Health Center", []],
  ["Fees, receipts & certificates", ["fees", "certificates"]],
  ["Online exams", ["onlineExams"]],
  ["Parent SMS / WhatsApp alerts", ["parentAlerts"]],
  ["Library", ["library"]],
  ["Transport", ["transport"]],
  ["Hostel", ["hostel"]],
  ["Budget management & canteen counter", ["campusTools"]],
  ["RFID device event endpoint", ["campusTools"]],
  ["Inventory register and purchase orders", ["campusTools"]],
  ["Basic cashbook and reconciliation status", ["campusTools"]],
  ["Campus events and student feedback surveys", ["campusTools"]],
  ["Student canteen orders", ["campusTools"]],
  ["Class-based course resources and auto-graded quizzes", ["campusTools"]],
  ["Basic GST sales register and CSV export", ["campusTools"]],
  ["Your own domain", ["customDomain"]],
  ["Priority support", ["prioritySupport"]],
];

const PLAN_BLURB = {
  starter: "For small colleges and diploma institutes getting started.",
  growth: "For colleges expanding academic, finance and campus services.",
  enterprise: "For large institutions and groups with custom needs.",
};

const FAQ = [
  ["Do I need a credit card to start?", "No. You get a free trial with the full Growth plan. Add payment details only when you decide to continue."],
  ["What happens when the trial or a subscription ends?", "Your portal becomes read-only: staff and students can still log in and view everything, but changes are paused until you renew. Your data is never deleted."],
  ["Can I bring in my existing student data?", "Yes. Students can be imported from an Excel or CSV sheet, with row-by-row feedback on anything that needs fixing."],
  ["Can my admin edit the college website?", "Yes. Logo, colours, slider images, highlights, about text, recruiters, accreditations and contact details are all editable from the admin panel."],
  ["Can we change plans later?", "Yes, upgrade or switch whenever your college grows. Plan limits apply to active students and faculty."],
  ["Is each college's data separate?", "Yes. Every college is isolated: staff and students of one college can never see another college's records."],
];

const inr = (n) => `₹${n.toLocaleString("en-IN")}`;

const Landing = () => {
  const [catalog, setCatalog] = useState(null);
  const [pricingError, setPricingError] = useState(false);
  const [pricingAttempt, retryPricing] = useState(0);
  const [menuOpen,setMenuOpen] = useState(false);
  useEffect(() => {
    const controller=new AbortController();
    setPricingError(false);
    api.get("/tenants/plans",{signal:controller.signal}).then(r=>setCatalog(r.data.data)).catch(()=>{if(!controller.signal.aborted)setPricingError(true);});
    return ()=>controller.abort();
  }, [pricingAttempt]);
  // Public marketing can render before the API wakes. Refresh the catalogue,
  // not the page, when the health gate reconnects.
  useEffect(() => {
    const recover = () => { if (!catalog) retryPricing(v => v + 1); };
    window.addEventListener("campus-api-recovered", recover);
    return () => window.removeEventListener("campus-api-recovered", recover);
  }, [catalog]);
  useEffect(()=>{
    if(!menuOpen)return;
    const close=e=>{if(e.key==="Escape"){setMenuOpen(false);document.getElementById("mk-menu-toggle")?.focus();}};
    window.addEventListener("keydown",close);return ()=>window.removeEventListener("keydown",close);
  },[menuOpen]);

  const plans = catalog?.plans || [];
  const has = (p, feats) => feats.every((f) => p.features.includes(f));
  const perStudent = (p) => (p.priceInrMonthly && p.limits.students ? Math.round(p.priceInrMonthly / p.limits.students) : null);
  const salesLink = "/demo?interest=sales";

  return (
    <div className="mk mk-landing">
      <div className="mk-wrap">
        <nav className="mk-nav mk-landing-nav" aria-label="Main navigation">
          <Link to="/" className="mk-brand"><span className="mk-brand-icon"><WorkspaceIcon name="cap" size={24}/></span>{PLATFORM_NAME}</Link>
          <div className="mk-mobile-nav-actions">
            <a className="mk-mobile-pricing" href="#pricing" onClick={()=>setMenuOpen(false)}>Pricing</a>
            <button type="button" id="mk-menu-toggle" className="mk-menu-toggle" aria-label={menuOpen?"Close menu":"Open menu"} aria-expanded={menuOpen} aria-controls="mk-nav-links" onClick={()=>setMenuOpen(v=>!v)}><span aria-hidden="true">{menuOpen?"×":"☰"}</span></button>
          </div>
          <div id="mk-nav-links" className={`mk-nav-links${menuOpen?" is-open":""}`} onClick={e=>{if(e.target.closest("a"))setMenuOpen(false);}}>
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            <Link to="/demo">Request a demo</Link>
            <Link to="/college-login">Login</Link>
            <Link to="/signup" className="mk-btn mk-btn-primary">Start free trial</Link>
          </div>
        </nav>

        <header className="mk-hero mk-landing-hero">
          <div className="mk-hero-copy">
            <h1>One portal for your <span>whole college.</span></h1>
            <p>Manage students, academics, attendance, fees, campus services and your college website in one secure platform.</p>
            <div className="mk-hero-actions"><Link to="/signup" className="mk-btn mk-btn-primary">Create your college portal</Link><Link to="/try-demo" className="mk-btn">Explore demo college <WorkspaceIcon name="next" size={17}/></Link></div>
            <ul className="mk-trust">
              <li>{catalog ? `${catalog.trialDays}-day` : "Free"} trial</li>
              <li>No credit card needed</li>
              <li>College-specific access</li>
            </ul>
          </div>
          <div className="mk-hero-preview">
            <div className="mk-preview-head"><div className="mk-brand-icon"><WorkspaceIcon name="cap" size={24}/></div><div><strong>College workspace</strong><small>One connected campus</small></div></div>
            <div className="mk-preview-grid">
              {[["users","Students","Profiles & admissions"],["calendar","Academics","Timetable & attendance"],["wallet","Finance","Fees & receipts"],["chart","Results","Exams & reports"],["book","Campus","Library & services"],["person","Parents","Progress & alerts"]].map(([icon,title,desc])=><div className="mk-preview-card" key={title}><WorkspaceIcon name={icon} size={23}/><strong>{title}</strong><small>{desc}</small></div>)}
            </div>
            <Link className="mk-preview-link" to="/try-demo">Try the interactive demo <WorkspaceIcon name="next" size={17}/></Link>
          </div>
        </header>

        <section className="mk-section">
          <h2>Why colleges choose us</h2>
          <p className="mk-sub">Everything you need to run the college and look professional online.</p>
          <div className="mk-value">
            {VALUE.map(([t, d]) => <div className="mk-card" key={t}><h3>{t}</h3><p>{d}</p></div>)}
          </div>
        </section>

        <section className="mk-section">
          <h2>Start in three steps</h2>
          <p className="mk-sub">No installation, no IT team required.</p>
          <div className="mk-steps">
            {STEPS.map(([t, d]) => <div className="mk-step" key={t}><h3>{t}</h3><p>{d}</p></div>)}
          </div>
        </section>

        <section className="mk-section mk-pricing" id="pricing">
          <div className="mk-section-heading mk-pricing-heading">
            <div>
              <h2>Choose the right plan for your college</h2>
              <p className="mk-sub">Compare capacity and features. Choose a plan that fits your institution.</p>
            </div>
            {catalog && <div className="mk-pricing-trial"><WorkspaceIcon name="calendar" size={22}/><div><strong>{catalog.trialDays}-day free trial</strong><span>No credit card required</span></div></div>}
          </div>
          {pricingError ? <div className="mk-card" role="alert"><p>Pricing is temporarily unavailable. Please try again.</p><button type="button" className="mk-btn" onClick={()=>retryPricing(v=>v+1)}>Retry pricing</button></div> : !catalog ? <div className="mk-card" role="status">Loading plans…</div> : <>
          <div className="mk-plans">
            {plans.map((p) => {
              const featured = p.key === "growth";
              const pp = perStudent(p);
              return <article className={`mk-plan ${featured ? "featured" : ""}`} key={p.key}>
                <div className="mk-plan-heading"><span className="mk-plan-icon"><WorkspaceIcon name={p.key === "enterprise" ? "cap" : featured ? "chart" : "book"} size={22}/></span>{featured && <span className="mk-plan-recommended">Recommended</span>}</div>
                <h3>{p.name}</h3>
                <p className="mk-for">{PLAN_BLURB[p.key]}</p>
                <div className="mk-price">{p.priceInrMonthly == null ? "Custom pricing" : inr(p.priceInrMonthly)}{p.priceInrMonthly != null && <small> / month</small>}</div>
                <p className="mk-per">{pp ? `About ${inr(pp)} per student/month at full capacity` : p.priceInrMonthly == null ? "Talk to us about your institution" : ""}</p>
                <div className="mk-plan-limits">
                  <div><WorkspaceIcon name="users" size={19}/><strong>{p.limits.students == null ? "Unlimited" : p.limits.students.toLocaleString("en-IN")}</strong><span>Students</span></div>
                  <div><WorkspaceIcon name="person" size={19}/><strong>{p.limits.faculty == null ? "Unlimited" : p.limits.faculty.toLocaleString("en-IN")}</strong><span>Faculty</span></div>
                </div>
                {p.priceInrMonthly == null
                  ? <Link to={salesLink} className="mk-btn mk-btn-sales">Contact sales</Link>
                  : <Link to="/signup" className={`mk-btn ${featured ? "mk-btn-primary" : ""}`}>Start free trial</Link>}
                <h4 className="mk-plan-includes">Plan highlights</h4>
                <ul className="mk-list mk-plan-summary">
                  <li>College website & academic management</li>
                  <li>Attendance, results & parent portal</li>
                  {has(p,["fees","certificates"]) && <li>Fee records, receipts & certificates</li>}
                  {has(p,["onlineExams","library","transport","hostel"]) && <li>Online exams & campus services</li>}
                  {has(p,["parentAlerts"]) && <li>Parent SMS / WhatsApp alerts</li>}
                  {has(p,["campusTools"]) && <li>Campus operations & RFID integration</li>}
                  {has(p,["customDomain"]) && <li>Your own domain</li>}
                  {has(p,["prioritySupport"]) && <li>Priority support</li>}
                </ul>
                <details className="mk-plan-details"><summary>All included features</summary><ul className="mk-list">
                  <li>Editable public website</li>
                  <li>Admissions, student records and student promotion</li>
                  <li>Academic years, departments, branches and sections</li>
                  <li>Attendance, marks, timetable, notices and assignments</li>
                  <li>Exams, results, result review and hall tickets</li>
                  <li>Faculty workspaces, teaching assignments and staff payroll</li>
                  <li>Parent portal and approval workflows</li>
                  <li>Student Success Radar for early staff follow-up</li>
                  <li>Data Health checks for contacts and fee accounts</li>
                  {FEATURE_ROWS.filter(([,features])=>features.length&&has(p,features)).map(([label])=><li key={label}>{label}</li>)}
                </ul></details>
              </article>;
            })}
          </div>
          <details className="mk-compare">
            <summary><span className="mk-compare-title">Compare all plan features</span><span>{plans.length} plans</span></summary>
            <div className="mk-table-wrap">
              <table className="mk-table">
                <thead><tr><th scope="col">Feature</th>{plans.map(p=><th key={p.key} scope="col" className={p.key === "growth" ? "mk-compare-featured" : undefined}>{p.name}</th>)}</tr></thead>
                <tbody>
                  {[
                    ["Active students",p=>p.limits.students == null ? "Unlimited" : p.limits.students.toLocaleString("en-IN")],
                    ["Faculty accounts",p=>p.limits.faculty == null ? "Unlimited" : p.limits.faculty],
                    ["Parent login, results memo & fee view",()=>true],
                    ["Editable public website",()=>true],
                    ...FEATURE_ROWS.map(([label,features])=>[label,p=>has(p,features)])
                  ].map(([label,value])=><tr key={label}><th scope="row">{label}</th>{plans.map(p=>{const v=value(p);return <td key={p.key} data-plan={p.name} className={[v===true?"mk-yes":v===false?"mk-no":"",p.key==="growth"?"mk-compare-featured":""].filter(Boolean).join(" ")}>{v===true?"Included":v===false?"Not included":v}</td>})}</tr>)}
                </tbody>
              </table>
            </div>
          </details>
          <p className="mk-pricing-note">Student limits count active students only. Alumni don't count. GST register is not return filing or IRP e-invoicing; provider usage and RFID hardware may have separate charges.</p>
          </>}
        </section>

        <section className="mk-section" id="features">
          <h2>Everything a college runs on</h2>
          <p className="mk-sub">Built for engineering and degree colleges.</p>
          <div className="mk-feature-groups">
            {[
              ["Academic management",[0,1,2,3,4,6]],
              ["Fees & parent services",[5,7,13,14]],
              ["Campus services",[8,9,15,16,17,18,19,20,21,22]],
              ["Staff & college operations",[10,11,12,23,24]]
            ].map(([title,indices],index)=><details className="mk-feature-group" key={title} open={index===0}>
              <summary>{title}<span>{indices.length} modules</span></summary>
              <div className="mk-grid">{indices.map(i=>{const [t,d]=MODULES[i];return <div className="mk-card" key={t}><h3>{t}</h3><p>{d}</p></div>})}</div>
            </details>)}
          </div>
        </section>

        <section className="mk-section mk-faq" id="faq">
          <h2>Questions colleges ask</h2>
          <p className="mk-sub">Anything else? We're happy to help{SALES_EMAIL ? <> at <a href={`mailto:${SALES_EMAIL}`}>{SALES_EMAIL}</a></> : ""}.</p>
          {FAQ.map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </section>

        <section className="mk-cta">
          <h2>Ready to move your college online?</h2>
          <p className="mk-sub" style={{ marginBottom: 18 }}>Create your portal in a minute and try every feature free.</p>
          <Link to="/signup" className="mk-btn mk-btn-primary">Start your free trial</Link>
        </section>

        <footer className="mk-foot">© {new Date().getFullYear()} {PLATFORM_NAME} · <Link to="/terms">Terms</Link> · <Link to="/privacy">Privacy</Link></footer>
      </div>
    </div>
  );
};

export default Landing;
