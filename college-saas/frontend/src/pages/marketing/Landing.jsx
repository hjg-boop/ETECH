import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import api from "../../services/api";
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
  growth: "For growing engineering and degree colleges that want everything.",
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
  useEffect(() => { api.get("/tenants/plans").then((r) => setCatalog(r.data.data)).catch(() => {}); }, []);

  const plans = catalog?.plans || [];
  const has = (p, feats) => feats.every((f) => p.features.includes(f));
  const perStudent = (p) => (p.priceInrMonthly && p.limits.students ? Math.round(p.priceInrMonthly / p.limits.students) : null);
  const salesLink = "/demo?interest=sales";

  return (
    <div className="mk">
      <div className="mk-wrap">
        <nav className="mk-nav">
          <Link to="/" className="mk-brand">{PLATFORM_NAME}</Link>
          <div className="mk-nav-links">
            <Link to="/college-login">Login</Link>
            <a href="#features">Features</a>
            <a href="#pricing">Pricing</a>
            <a href="#faq">FAQ</a>
            <Link to="/demo">Request a demo</Link>
            <Link to="/signup" className="mk-btn mk-btn-primary">Start free trial</Link>
          </div>
        </nav>

        <header className="mk-hero">
          <h1>One portal for your whole college</h1>
          <p>Admissions to attendance, exams, fees and certificates - plus a beautiful public website your admin can edit without a developer. Up and running in a day.</p>
          <Link to="/signup" className="mk-btn mk-btn-primary">Create your college portal</Link>
          <Link to="/try-demo" className="mk-btn" style={{ marginLeft: 8 }}>Try demo college</Link>
          <ul className="mk-trust">
            <li>{catalog ? `${catalog.trialDays}-day` : "Free"} trial with every feature</li>
            <li>No credit card needed</li>
            <li>Your data is never deleted</li>
          </ul>
        </header>

        <section className="mk-section">
          <h2>Why colleges choose us</h2>
          <p className="mk-sub">Everything you need to run the college and look professional online.</p>
          <div className="mk-value">
            {VALUE.map(([t, d]) => <div className="mk-card" key={t}><h3>{t}</h3><p>{d}</p></div>)}
          </div>
        </section>

        <section className="mk-section" id="features">
          <h2>Everything a college runs on</h2>
          <p className="mk-sub">Built for engineering and degree colleges.</p>
          <div className="mk-grid">
            {MODULES.map(([t, d]) => <div className="mk-card" key={t}><h3>{t}</h3><p>{d}</p></div>)}
          </div>
        </section>

        <section className="mk-section">
          <h2>Start in three steps</h2>
          <p className="mk-sub">No installation, no IT team required.</p>
          <div className="mk-steps">
            {STEPS.map(([t, d]) => <div className="mk-step" key={t}><h3>{t}</h3><p>{d}</p></div>)}
          </div>
        </section>

        {plans.length > 0 && (
          <section className="mk-section" id="pricing">
            <h2 style={{ textAlign: "center" }}>Simple pricing that grows with your college</h2>
            <p className="mk-sub" style={{ textAlign: "center" }}>Start free for {catalog.trialDays} days. Pick a plan when you're ready - cancel any time.</p>

            <div className="mk-plans" style={{ marginTop: 26 }}>
              {plans.map((p) => {
                const featured = p.key === "growth";
                const pp = perStudent(p);
                return (
                  <div className={`mk-plan ${featured ? "featured" : ""}`} key={p.key}>
                    {featured && <span className="mk-ribbon">MOST POPULAR</span>}
                    <h3>{p.name}</h3>
                    <p className="mk-for">{PLAN_BLURB[p.key]}</p>
                    <div className="mk-price">
                      {p.priceInrMonthly == null ? "Let's talk" : inr(p.priceInrMonthly)}
                      {p.priceInrMonthly != null && <small> / month</small>}
                    </div>
                    <div className="mk-per">{pp ? `about ${inr(pp)} per student / month at full capacity` : p.priceInrMonthly == null ? "Custom pricing for your institution" : ""}</div>
                    <ul className="mk-list">
                      <li>{p.limits.students == null ? "Unlimited" : `Up to ${p.limits.students.toLocaleString("en-IN")}`} students</li>
                      <li>{p.limits.faculty == null ? "Unlimited" : `Up to ${p.limits.faculty}`} faculty</li>
                      <li>Editable public website</li>
                      <li>Admissions, student records and student promotion</li>
                      <li>Academic years, departments, branches and sections</li>
                      <li>Attendance, marks, timetable, notices and assignments</li>
                      <li>Exams, results, result review and hall tickets</li>
                      <li>Faculty workspaces, teaching assignments and staff payroll</li>
                      <li>Parent portal and approval workflows</li>
                      <li>Student Success Radar for early staff follow-up</li>
                      <li>Data Health checks for contacts and fee accounts</li>
                      {has(p, ["fees", "certificates"]) && <li>Fees, receipts, certificates & ID cards</li>}
                      {has(p, ["onlineExams", "library", "transport", "hostel"]) && <li>Online exams, library, transport & hostel</li>}
                      {has(p, ["parentAlerts"]) && <li>Parent SMS / WhatsApp alerts</li>}
                      {has(p, ["customDomain"]) && <li>Your own domain & priority support</li>}
                    </ul>
                    {p.priceInrMonthly == null
                      ? <a href={salesLink} className="mk-btn mk-btn-sales">Contact sales</a>
                      : <Link to="/signup" className={`mk-btn ${featured ? "mk-btn-primary" : ""}`}>Start free trial</Link>}
                  </div>
                );
              })}
            </div>

            <h3 style={{ margin: "40px 0 12px" }}>Compare plans</h3>
            <div className="mk-table-wrap">
              <table className="mk-table">
                <thead><tr><th>Feature</th>{plans.map((p) => <th key={p.key}>{p.name}</th>)}</tr></thead>
                <tbody>
                  <tr><td>Active students</td>{plans.map((p) => <td key={p.key}>{p.limits.students == null ? "Unlimited" : p.limits.students.toLocaleString("en-IN")}</td>)}</tr>
                  <tr><td>Faculty accounts</td>{plans.map((p) => <td key={p.key}>{p.limits.faculty == null ? "Unlimited" : p.limits.faculty}</td>)}</tr>
                  <tr><td>Attendance, marks, timetable, notices</td>{plans.map((p) => <td key={p.key} className="mk-yes">✓</td>)}</tr>
                  <tr><td>Student Success Radar</td>{plans.map((p) => <td key={p.key} className="mk-yes">✓</td>)}</tr>
                  <tr><td>Data Health Center</td>{plans.map((p) => <td key={p.key} className="mk-yes">✓</td>)}</tr>
                  <tr><td>Parent login, results memo & fee view</td>{plans.map((p) => <td key={p.key} className="mk-yes">✓</td>)}</tr>
                  <tr><td>Editable public website</td>{plans.map((p) => <td key={p.key} className="mk-yes">✓</td>)}</tr>
                  {FEATURE_ROWS.map(([label, feats]) => (
                    <tr key={label}><td>{label}</td>{plans.map((p) => <td key={p.key} className={has(p, feats) ? "mk-yes" : "mk-no"}>{has(p, feats) ? "✓" : "-"}</td>)}</tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mk-sub" style={{ marginTop: 10 }}>Student limits count active students only. Alumni don't count. GST register is not return filing or IRP e-invoicing; provider usage and RFID hardware may have separate charges.</p>
          </section>
        )}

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
