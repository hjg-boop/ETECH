import TableActions from "../../components/TableActions";
import WorkspaceIcon from "../../components/WorkspaceIcon";
import React, { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import platformApi from "../../services/platformApi";

const STATUSES = ["trialing", "active", "past_due", "canceled", "suspended"];
const PLANS = ["starter", "growth", "enterprise"];
const date = (d) => (d ? new Date(d).toLocaleDateString() : "-");
const dateTime = (d) => new Date(d).toLocaleString();

const PILL = {
  trialing: ["#2563eb", "Trial"], active: ["#16a34a", "Active"], past_due: ["#f59e0b", "Payment failed"],
  canceled: ["#6b7280", "Cancelled"], suspended: ["#dc2626", "Suspended"],
};
const Pill = ({ status, access }) => {
  const [color, label] = PILL[status] || ["#6b7280", status];
  return (
    <span>
      <span style={{ background: `${color}22`, color, border: `1px solid ${color}66`, borderRadius: 999, padding: "2px 10px", fontSize: 12, fontWeight: 600 }}>{label}</span>
      {access === "readonly" && <span style={{ marginLeft: 6, fontSize: 11, opacity: 0.7 }}>read-only</span>}
    </span>
  );
};

const PlatformDashboard = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState(null);
  const [rows, setRows] = useState([]);
  const [total, setTotal] = useState(0);
  const [audit, setAudit] = useState([]);
  const [supportTickets, setSupportTickets] = useState([]);
  const [supportFilter, setSupportFilter] = useState("open");
  const [supportSelected, setSupportSelected] = useState(null);
  const [supportReply, setSupportReply] = useState("");
  const [leads, setLeads] = useState([]);
  const [leadFilter, setLeadFilter] = useState("new");
  const [leadSelected, setLeadSelected] = useState(null);
  const [leadDraft, setLeadDraft] = useState({ stage: "new", internalNotes: "", nextFollowUpAt: "" });
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [notice, setNotice] = useState(null); // {type, text}
  const [busyId, setBusyId] = useState("");
  const [payFor, setPayFor] = useState(null); // college we are recording a payment for
  const [limFor, setLimFor] = useState(null); // college whose limits we are editing
  const [lim, setLim] = useState({ students: "", faculty: "", messages: "" });
  const [messagingConfig, setMessagingConfig] = useState(null);
  const [messagingDraft, setMessagingDraft] = useState(null);
  const [messagingSaving, setMessagingSaving] = useState(false);
  const [messagingTest, setMessagingTest] = useState({ channel: "sms", to: "" });
  const [msg91Templates, setMsg91Templates] = useState([]);
  const [pay, setPay] = useState({ plan: "growth", months: 1, amount: "", reference: "" });
  const [activeSection, setActiveSection] = useState("platform-colleges");
  const authed = Boolean(sessionStorage.getItem("platformSignedIn"));

  const onErr = (err) => {
    if (err.response?.status === 401 || err.response?.status === 403) { sessionStorage.removeItem("platformSignedIn"); navigate("/platform"); }
    else setNotice({ type: "error", text: err.response?.data?.message || "Request failed" });
  };

  const load = useCallback(async () => {
    try {
      const [s, t, a, support, leadQueue] = await Promise.all([
        platformApi.get("/platform/stats"),
        platformApi.get("/platform/tenants", { params: { q, status } }),
        platformApi.get("/platform/audit"),
        platformApi.get("/platform/support", { params: { status: supportFilter, limit: 100 } }),
        platformApi.get("/platform/leads", { params: { stage: leadFilter, limit: 100 } }),
      ]);
      setStats(s.data.data); setRows(t.data.data.tenants); setTotal(t.data.data.total); setAudit(a.data.data.items);
      setSupportTickets(support.data.data.items);
      if (supportSelected && !support.data.data.items.some((item) => item.id === supportSelected.id)) setSupportSelected(null);
      setLeads(leadQueue.data.data.items);
      if (leadSelected && !leadQueue.data.data.items.some((item) => item.id === leadSelected.id)) setLeadSelected(null);
    } catch (err) { onErr(err); }
  }, [q, status, supportFilter, leadFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (authed) load(); }, [load, authed]);
  useEffect(() => {
    if (!authed) return;
    platformApi.get("/platform/messaging-config").then((r) => {
      setMessagingConfig(r.data.data);
      setMessagingDraft({ ...r.data.data, twilioAuthToken: "", msg91AuthKey: "", templates: { sms: {}, whatsapp: {}, ...(r.data.data.templates || {}) } });
    }).catch(onErr);
  }, [authed]); // eslint-disable-line react-hooks/exhaustive-deps

  const saveMessaging = async (e) => {
    e.preventDefault(); setMessagingSaving(true); setNotice(null);
    try {
      const r = await platformApi.patch("/platform/messaging-config", messagingDraft);
      setMessagingConfig(r.data.data);
      setMessagingDraft({ ...r.data.data, twilioAuthToken: "", msg91AuthKey: "", templates: { sms: {}, whatsapp: {}, ...(r.data.data.templates || {}) } });
      setNotice({ type: "ok", text: r.data.message });
    } catch (err) { onErr(err); } finally { setMessagingSaving(false); }
  };
  const sendMessagingTest = async (e) => {
    e.preventDefault(); setMessagingSaving(true); setNotice(null);
    try { const r = await platformApi.post("/platform/messaging-test", messagingTest); setNotice({ type: "ok", text: r.data.message }); }
    catch (err) { onErr(err); } finally { setMessagingSaving(false); }
  };
  const loadMsg91Templates = async () => {
    try { const r = await platformApi.get("/platform/messaging-templates/msg91"); setMsg91Templates(r.data.data || []); setNotice({ type: "ok", text: `Loaded ${r.data.data?.length || 0} MSG91 templates.` }); }
    catch (err) { onErr(err); }
  };

  const run = async (t, fn, okText) => {
    setBusyId(t._id); setNotice(null);
    try { const res = await fn(); setNotice({ type: "ok", text: okText || res?.data?.message || "Done" }); await load(); }
    catch (err) { onErr(err); } finally { setBusyId(""); }
  };
  const patch = (t, body, okText) => run(t, () => platformApi.patch(`/platform/tenants/${t._id}`, body), okText);

  // ---- the three "orders" ----
  const suspend = (t) => {
    if (window.confirm(`Suspend ${t.name}?\n\nNobody at this college can log in until you continue it. Data is kept.`)) patch(t, { status: "suspended" }, `${t.name} suspended`);
  };
  const resume = (t) => {
    if (window.confirm(`Continue ${t.name}?\n\nIt will be set to Active and everyone can log in again.`)) patch(t, { status: "active" }, `${t.name} continued (Active)`);
  };
  const remove = (t) => {
    const typed = window.prompt(
      `PERMANENTLY DELETE ${t.name}?\n\nThis erases ALL its students, faculty, fees, results, documents and files. It cannot be undone.\n\nType the address "${t.slug}" to confirm:`
    );
    if (typed === null) return;
    run(t, () => platformApi.delete(`/platform/tenants/${t._id}`, { data: { confirmSlug: typed.trim() } }));
  };

  const openPay = (t) => { setPay({ plan: t.plan, months: 1, amount: "", reference: "" }); setPayFor(t); };
  const submitPay = async (e) => {
    e.preventDefault();
    const t = payFor;
    setBusyId(t._id); setNotice(null);
    try {
      const res = await platformApi.post(`/platform/tenants/${t._id}/payments`, { ...pay, months: Number(pay.months) });
      setNotice({ type: "ok", text: res.data.message });
      setPayFor(null);
      await load();
    } catch (err) { onErr(err); } finally { setBusyId(""); }
  };

  const openAsAdmin = async (t) => {
    if (!window.confirm(`Open ${t.name} as its admin for 30 minutes?\n\nThis is logged. Passwords, billing, messaging and data export stay disabled in support mode.`)) return;
    setBusyId(t._id); setNotice(null);
    try {
      const res = await platformApi.post(`/platform/tenants/${t._id}/impersonate`);
      window.open(res.data.data.url, "_blank", "noopener");
      setNotice({ type: "ok", text: res.data.message });
      load();
    } catch (err) { onErr(err); } finally { setBusyId(""); }
  };
  const openLimits = (t) => { const o = t.limitOverrides || {}; setLim({ students: o.students ?? "", faculty: o.faculty ?? "", messages: o.messages ?? "" }); setLimFor(t); };
  const openSupportTicket = async (ticket) => {
    try { const res = await platformApi.get(`/platform/support/${ticket.id}`); setSupportSelected(res.data.data); }
    catch (err) { onErr(err); }
  };
  const sendSupportReply = async (event) => {
    event.preventDefault(); if (!supportSelected || !supportReply.trim()) return;
    try {
      await platformApi.post(`/platform/support/${supportSelected.id}/messages`, { body: supportReply });
      setSupportReply(""); await openSupportTicket(supportSelected); await load();
      setNotice({ type: "ok", text: "Reply sent to the college admin" });
    } catch (err) { onErr(err); }
  };
  const setSupportState = async (action) => {
    if (!supportSelected) return;
    try {
      await platformApi.patch(`/platform/support/${supportSelected.id}`, { action });
      await load(); await openSupportTicket(supportSelected);
      setNotice({ type: "ok", text: `Support request ${action === "resolve" ? "resolved" : "reopened"}` });
    } catch (err) { onErr(err); }
  };
  const selectLead = (lead) => {
    setLeadSelected(lead);
    setLeadDraft({ stage: lead.stage, internalNotes: lead.internalNotes || "", nextFollowUpAt: lead.nextFollowUpAt ? new Date(lead.nextFollowUpAt).toISOString().slice(0, 16) : "" });
  };
  const saveLead = async (event) => {
    event.preventDefault(); if (!leadSelected) return;
    try {
      const body = { ...leadDraft, nextFollowUpAt: leadDraft.nextFollowUpAt ? new Date(leadDraft.nextFollowUpAt).toISOString() : null };
      const response = await platformApi.patch(`/platform/leads/${leadSelected.id}`, body);
      selectLead(response.data.data); await load(); setNotice({ type: "ok", text: "Demo request updated" });
    } catch (err) { onErr(err); }
  };
  const submitLimits = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(["students", "faculty", "messages"].map((k) => [k, lim[k] === "" ? null : Number(lim[k])]));
    await patch(limFor, { limitOverrides: body }, `${limFor.name}: limits updated`);
    setLimFor(null);
  };

  if (!authed) return <Navigate to="/platform" replace />;

  const attention = rows.filter((t) => ["past_due", "suspended"].includes(t.status) || t.accessLevel === "readonly").length;

  return (
    <div className="dashboard-shell dashboard-refresh campus-platform" data-panel="platform" data-role="platform">
      <aside className="dashboard-sidebar" aria-label="Platform navigation">
        <div className="brand"><span className="campus-brand-icon"><WorkspaceIcon name="cap" size={31} /></span>
          <div><div className="brand-name">{import.meta.env.VITE_PLATFORM_NAME || "Campus Cloud"}</div><div className="brand-role">SaaS owner</div></div>
        </div>
        <nav><a className={`sidebar-link${activeSection === "platform-colleges" ? " active" : ""}`} aria-current={activeSection === "platform-colleges" ? "page" : undefined} onClick={() => setActiveSection("platform-colleges")} href="#platform-colleges"><WorkspaceIcon name="users" /> Colleges</a>
          <a className={`sidebar-link${activeSection === "platform-leads" ? " active" : ""}`} aria-current={activeSection === "platform-leads" ? "page" : undefined} onClick={() => setActiveSection("platform-leads")} href="#platform-leads"><WorkspaceIcon name="calendar" /> Demo requests</a>
          <a className={`sidebar-link${activeSection === "platform-support" ? " active" : ""}`} aria-current={activeSection === "platform-support" ? "page" : undefined} onClick={() => setActiveSection("platform-support")} href="#platform-support"><WorkspaceIcon name="message" /> Support inbox</a>
          <a className={`sidebar-link${activeSection === "platform-messaging" ? " active" : ""}`} aria-current={activeSection === "platform-messaging" ? "page" : undefined} onClick={() => setActiveSection("platform-messaging")} href="#platform-messaging"><WorkspaceIcon name="message" /> Messaging providers</a>
          <a className={`sidebar-link${activeSection === "platform-activity" ? " active" : ""}`} aria-current={activeSection === "platform-activity" ? "page" : undefined} onClick={() => setActiveSection("platform-activity")} href="#platform-activity"><WorkspaceIcon name="history" /> Recent actions</a></nav>
      </aside>
      <div className="dashboard-main">
      <header className="dashboard-topbar">
        <div className="workspace-heading"><span className="workspace-role">SaaS Owner Workspace</span><strong className="dashboard-topbar-title">Platform console</strong></div>
        <div className="header-actions"><button className="btn btn-secondary btn-sm" onClick={()=>navigate("/platform/partners")}>Reseller partners</button><button className="btn btn-secondary btn-sm" onClick={async () => { await platformApi.post("/platform/logout"); sessionStorage.removeItem("platformSignedIn"); navigate("/platform"); }}>Sign out</button></div>
      </header>
      <main className="dashboard-content">

      {notice && (
        <div role="status" style={{ margin: "14px 0", padding: "10px 14px", borderRadius: 10, fontSize: 14,
          background: notice.type === "ok" ? "rgba(22,163,74,.12)" : "rgba(220,38,38,.10)", border: `1px solid ${notice.type === "ok" ? "rgba(22,163,74,.4)" : "rgba(220,38,38,.35)"}` }}>
          {notice.text}
        </div>
      )}

      {stats && (
        <div className="grid-cards" style={{ margin: "16px 0 20px" }}>
          <div className="stat-card"><div>Colleges</div><strong>{stats.total}</strong></div>
          <div className="stat-card"><div>New this week</div><strong>{stats.newThisWeek}</strong></div>
          <div className="stat-card"><div>New this month</div><strong>{stats.newThisMonth}</strong></div>
          <div className="stat-card"><div>Active</div><strong>{stats.byStatus.active || 0}</strong></div>
          <div className="stat-card"><div>On trial</div><strong>{stats.byStatus.trialing || 0}</strong></div>
          <div className="stat-card"><div>Suspended</div><strong>{stats.byStatus.suspended || 0}</strong></div>
          <div className="stat-card"><div>Need attention</div><strong>{attention}</strong></div>
          <div className="stat-card"><div>MRR (list price)</div><strong>₹{stats.mrrInr.toLocaleString("en-IN")}</strong></div>
        </div>
      )}

      {limFor && (
        <form onSubmit={submitLimits} className="card" style={{ padding: 18, marginBottom: 16, border: "2px solid #2563eb" }}>
          <h3 style={{ marginTop: 0 }}>Custom limits - {limFor.name}</h3>
          <p style={{ margin: "0 0 12px", fontSize: 14, opacity: 0.8 }}>Leave a box empty to use the plan's normal limit. Use this for special deals or to grant extra room.</p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            {[["students", "Active students"], ["faculty", "Faculty"], ["messages", "SMS/WhatsApp per month"]].map(([k, label]) => (
              <label key={k}>{label}<br /><input type="number" min="0" value={lim[k]} onChange={(e) => setLim({ ...lim, [k]: e.target.value })} style={{ width: 160 }} placeholder="plan default" /></label>
            ))}
          </div>
          <div style={{ marginTop: 14, display: "flex", gap: 8 }}><button className="btn btn-primary" type="submit">Save limits</button><button className="btn btn-secondary" type="button" onClick={() => setLimFor(null)}>Cancel</button></div>
        </form>
      )}

      {payFor && (
        <form onSubmit={submitPay} className="card" style={{ padding: 18, marginBottom: 16, border: "2px solid #16a34a" }}>
          <h3 style={{ marginTop: 0 }}>Record payment received - {payFor.name}</h3>
          <p style={{ margin: "0 0 12px", fontSize: 14, opacity: 0.8 }}>
            Use this when money arrived outside Razorpay (bank transfer, UPI, cash, cheque). The college becomes <strong>Active</strong> on the plan below,
            paid until the date this creates{payFor.status === "active" ? " (added on top of what it has already paid for)" : ""}. When that date passes (plus a 7-day grace) it turns read-only automatically.
            {payFor.status === "suspended" && " This college is suspended - recording a payment will reactivate it."}
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <label>Plan<br /><select value={pay.plan} onChange={(e) => setPay({ ...pay, plan: e.target.value })}>{PLANS.map((p) => <option key={p}>{p}</option>)}</select></label>
            <label>Paid for<br /><select value={pay.months} onChange={(e) => setPay({ ...pay, months: e.target.value })}>
              {[1, 3, 6, 12].map((m) => <option key={m} value={m}>{m} month{m > 1 ? "s" : ""}</option>)}</select></label>
            <label>Amount received (₹, optional)<br /><input type="number" min="0" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} style={{ width: 150 }} /></label>
            <label style={{ flex: 1, minWidth: 200 }}>Reference (UTR / cheque no., optional)<br /><input value={pay.reference} maxLength={200} onChange={(e) => setPay({ ...pay, reference: e.target.value })} style={{ width: "100%" }} /></label>
          </div>
          <div style={{ marginTop: 14, display: "flex", gap: 8 }}>
            <button className="btn btn-primary" type="submit" disabled={busyId === payFor._id}>{busyId === payFor._id ? "Saving..." : "Mark as paid and activate"}</button>
            <button className="btn btn-secondary" type="button" onClick={() => setPayFor(null)}>Cancel</button>
          </div>
        </form>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
        <input placeholder="Search name, slug or owner email" value={q} onChange={(e) => setQ(e.target.value)} style={{ flex: 1, minWidth: 220 }} />
        <select value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {STATUSES.map((s) => <option key={s} value={s}>{PILL[s][1]}</option>)}
        </select>
      </div>

      <div id="platform-colleges" className="table-wrap">
        <table className="data-table">
          <thead><tr><th>College</th><th>Owner</th><th>Joined</th><th>Plan</th><th>Status</th><th>Trial / paid until</th><th>Students</th><th>Faculty</th><th>Actions</th></tr></thead>
          <tbody>
            {rows.map((t) => (
              <tr key={t._id} style={t.status === "suspended" ? { opacity: 0.8 } : undefined}>
                <td><strong>{t.name}</strong><div style={{ fontSize: 12, opacity: 0.7 }}>{t.slug}</div></td>
                <td>{t.ownerEmail}</td>
                <td>{date(t.createdAt)}</td>
                <td>
                  <select value={t.plan} disabled={busyId === t._id} onChange={(e) => patch(t, { plan: e.target.value }, `${t.name} moved to ${e.target.value}`)}>
                    {PLANS.map((p) => <option key={p}>{p}</option>)}
                  </select>
                </td>
                <td><Pill status={t.status} access={t.accessLevel} /></td>
                <td>{t.status === "trialing" ? date(t.trialEndsAt) : t.currentPeriodEnd ? date(t.currentPeriodEnd) : "-"}</td>
                <td>{t.usage.students}</td>
                <td>{t.usage.faculty}</td>
                <td style={{ whiteSpace: "nowrap" }}><TableActions>
                  <button className="btn btn-sm" style={{ background: "#16a34a", color: "#fff" }} disabled={busyId === t._id} onClick={() => openPay(t)}>Record payment</button>{" "}
                  <button className="btn btn-secondary btn-sm" disabled={busyId === t._id} onClick={() => openLimits(t)}>Limits</button>{" "}
                  {t.status !== "suspended" && <><button className="btn btn-secondary btn-sm" disabled={busyId === t._id} onClick={() => openAsAdmin(t)}>Open as admin</button>{" "}</>}
                  {t.status === "suspended" ? (
                    <>
                      <button className="btn btn-primary btn-sm" disabled={busyId === t._id} onClick={() => resume(t)}>Continue</button>{" "}
                      <button className="btn btn-sm" style={{ background: "#dc2626", color: "#fff" }} disabled={busyId === t._id} data-confirmation-handled onClick={() => remove(t)}>Delete</button>
                    </>
                  ) : (
                    <>
                      <button className="btn btn-secondary btn-sm" disabled={busyId === t._id} onClick={() => suspend(t)}>Suspend</button>{" "}
                      {t.status === "trialing" && <button className="btn btn-ghost btn-sm" disabled={busyId === t._id} onClick={() => patch(t, { extendTrialDays: 14 }, `${t.name}: trial extended by 14 days`)}>+14d trial</button>}
                    </>
                  )}
                </TableActions></td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && <div className="empty-state">No colleges found.</div>}
      </div>
      <p style={{ fontSize: 13, opacity: 0.7 }}>{total} total · To delete a college, suspend it first. Deleting is permanent.</p>

      <h3 id="platform-activity" style={{ marginTop: 28 }}>Recent actions</h3>
      <div className="table-wrap" style={{ overflowX: "auto" }}>
        <table className="data-table">
          <thead><tr><th>When</th><th>By</th><th>College</th><th>Action</th><th>Details</th></tr></thead>
          <tbody>
            {audit.map((a) => (
              <tr key={a._id}><td>{dateTime(a.createdAt)}</td><td>{a.admin}</td><td>{a.tenantName} <span style={{ opacity: 0.6 }}>({a.tenantSlug})</span></td><td>{a.action}</td>
                <td style={{ fontSize: 13 }}>
                  {a.action === "payment:recorded" && a.detail
                    ? `${a.detail.plan}, ${a.detail.months} mo${a.detail.amount != null ? `, ₹${Number(a.detail.amount).toLocaleString("en-IN")}` : ""}${a.detail.reference ? `, ref ${a.detail.reference}` : ""}, until ${date(a.detail.periodEnd)}`
                    : a.action === "support:impersonate" && a.detail ? `as ${a.detail.as}, ${a.detail.minutes} min`
                    : a.detail?.from ? `was ${typeof a.detail.from === "object" ? a.detail.from.status : a.detail.from}` : ""}
                </td></tr>
            ))}
          </tbody>
        </table>
        {audit.length === 0 && <div className="empty-state">No actions yet.</div>}
      </div>

      <section id="platform-leads" style={{ marginTop: 30 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div><h3 style={{ marginBottom: 4 }}>College onboarding &amp; demo requests</h3><p style={{ marginTop: 0, opacity: .72 }}>Track enquiries from first contact through demo, trial and conversion.</p></div>
          <select aria-label="Filter demo requests" value={leadFilter} onChange={(e) => setLeadFilter(e.target.value)}>
            <option value="new">New</option><option value="contacted">Contacted</option><option value="demo_scheduled">Demo scheduled</option><option value="trial_started">Trial started</option><option value="converted">Converted</option><option value="closed">Closed</option><option value="">All requests</option>
          </select>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(260px, .8fr) minmax(340px, 1.4fr)", gap: 14, alignItems: "start" }}>
          <div className="table-wrap" style={{ maxHeight: 480, overflow: "auto" }}>
            {leads.length ? leads.map((lead) => <button key={lead.id} className="card" onClick={() => selectLead(lead)} style={{ display: "block", width: "100%", textAlign: "left", padding: 14, marginBottom: 8, border: leadSelected?.id === lead.id ? "2px solid #0d8b7e" : undefined, cursor: "pointer" }}>
              <strong>{lead.collegeName}</strong><div style={{ fontSize: 13, marginTop: 5 }}>{lead.contactName} · {lead.email}</div><small>{lead.interest} · received {new Date(lead.createdAt).toLocaleDateString()}</small>
            </button>) : <div className="empty-state">No requests in this stage.</div>}
          </div>
          <div className="card" style={{ padding: 18, minHeight: 230 }}>
            {!leadSelected ? <><h4 style={{ marginTop: 0 }}>Request details</h4><p>Select an enquiry to manage follow-up.</p></> : <>
              <h4 style={{ marginTop: 0 }}>{leadSelected.collegeName}</h4>
              <p><strong>{leadSelected.contactName}</strong><br /><a href={`mailto:${leadSelected.email}`}>{leadSelected.email}</a>{leadSelected.phone && <><br /><a href={`tel:${leadSelected.phone}`}>{leadSelected.phone}</a></>}</p>
              {leadSelected.message && <blockquote style={{ margin: "12px 0", padding: 12, borderLeft: "3px solid #0d8b7e", background: "rgba(128,128,128,.08)" }}>{leadSelected.message}</blockquote>}
              <form onSubmit={saveLead} style={{ display: "grid", gap: 10 }}>
                <label>Pipeline stage<select value={leadDraft.stage} onChange={(e) => setLeadDraft({ ...leadDraft, stage: e.target.value })}><option value="new">New</option><option value="contacted">Contacted</option><option value="demo_scheduled">Demo scheduled</option><option value="trial_started">Trial started</option><option value="converted">Converted</option><option value="closed">Closed</option></select></label>
                <label>Next follow-up<input type="datetime-local" value={leadDraft.nextFollowUpAt} onChange={(e) => setLeadDraft({ ...leadDraft, nextFollowUpAt: e.target.value })} /></label>
                <label>Private internal notes<textarea rows={3} maxLength={2000} value={leadDraft.internalNotes} onChange={(e) => setLeadDraft({ ...leadDraft, internalNotes: e.target.value })} /></label>
                <button className="btn btn-primary">Save follow-up</button>
              </form>
            </>}
          </div>
        </div>
      </section>

      <section id="platform-support" style={{ marginTop: 30 }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
          <div><h3 style={{ marginBottom: 4 }}>College support inbox</h3><p style={{ marginTop: 0, opacity: .72 }}>Only the request and messages shared by the college appear here.</p></div>
          <select aria-label="Filter support requests" value={supportFilter} onChange={(e) => setSupportFilter(e.target.value)}>
            <option value="open">Waiting for support</option><option value="waiting_college">Waiting for college</option><option value="resolved">Resolved</option>
          </select>
        </div>
        <div style={{ display: "grid", gridTemplateColumns: "minmax(260px, .8fr) minmax(340px, 1.4fr)", gap: 14, alignItems: "start" }}>
          <div className="table-wrap" style={{ maxHeight: 510, overflow: "auto" }}>
            {supportTickets.length ? supportTickets.map((ticket) => <button key={ticket.id} className="card" onClick={() => openSupportTicket(ticket)} style={{ display: "block", width: "100%", textAlign: "left", padding: 14, marginBottom: 8, border: supportSelected?.id === ticket.id ? "2px solid #0d8b7e" : undefined, cursor: "pointer" }}>
              <strong>{ticket.subject}</strong><div style={{ fontSize: 13, marginTop: 5 }}>{ticket.tenant.name} · {ticket.tenant.slug}</div>
              <small>{ticket.category} · {ticket.requester.name} · {new Date(ticket.updatedAt).toLocaleString()}</small>
            </button>) : <div className="empty-state">No requests in this queue.</div>}
          </div>
          <div className="card" style={{ padding: 18, minHeight: 230 }}>
            {!supportSelected ? <><h4 style={{ marginTop: 0 }}>Request conversation</h4><p>Select a college request to review and respond.</p></> : <>
              <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
                <div><strong>{supportSelected.subject}</strong><div style={{ fontSize: 13, marginTop: 4 }}>{supportSelected.tenant.name} · {supportSelected.tenant.slug} · {supportSelected.requester.name}</div></div>
                {supportSelected.status === "resolved" ? <button className="btn btn-secondary btn-sm" onClick={() => setSupportState("reopen")}>Reopen</button> : <button className="btn btn-secondary btn-sm" onClick={() => setSupportState("resolve")}>Resolve</button>}
              </div>
              <div style={{ display: "grid", gap: 10, margin: "16px 0", maxHeight: 360, overflowY: "auto" }}>
                {supportSelected.messages.map((item) => <article key={item.id} style={{ padding: 12, borderRadius: 10, background: item.authorType === "platform" ? "rgba(13,139,126,.10)" : "rgba(128,128,128,.08)" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}><strong>{item.authorType === "platform" ? "Campus Cloud Support" : item.authorName}</strong><small>{new Date(item.createdAt).toLocaleString()}</small></div>
                  <p style={{ whiteSpace: "pre-wrap", marginBottom: 0 }}>{item.body}</p>
                </article>)}
              </div>
              {supportSelected.status !== "resolved" && <form onSubmit={sendSupportReply} style={{ display: "grid", gap: 8 }}><textarea aria-label="Support reply" required minLength={2} maxLength={4000} rows={3} value={supportReply} onChange={(e) => setSupportReply(e.target.value)} /><button className="btn btn-primary" disabled={!supportReply.trim()}>Send reply</button></form>}
            </>}
          </div>
        </div>
      </section>

      <section id="platform-messaging" className="card" style={{ marginTop: 30, padding: 20 }}>
        <h3 style={{ marginTop: 0 }}>Messaging provider setup</h3>
        <p>Configure the shared SMS and WhatsApp provider. Secrets are encrypted at rest and are never shown again after saving.</p>
        {messagingDraft && <form onSubmit={saveMessaging} style={{ display: "grid", gap: 14 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(240px,1fr))", gap: 14 }}>
            <label>SMS provider<select value={messagingDraft.smsProvider} onChange={(e) => setMessagingDraft({ ...messagingDraft, smsProvider: e.target.value })}><option value="console">Disabled</option><option value="twilio">Twilio SMS</option><option value="msg91">MSG91 (India SMS)</option></select></label>
            <label>WhatsApp provider<select value={messagingDraft.whatsappProvider} onChange={(e) => setMessagingDraft({ ...messagingDraft, whatsappProvider: e.target.value })}><option value="console">Disabled</option><option value="twilio">Twilio WhatsApp</option></select></label>
          </div>
          <div className="card" style={{ padding: 14 }}><strong>Twilio credentials</strong><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12, marginTop: 10 }}>
            <label>Account SID<input value={messagingDraft.twilioAccountSid || ""} onChange={(e) => setMessagingDraft({ ...messagingDraft, twilioAccountSid: e.target.value })} placeholder="AC…" /></label>
            <label>Auth token {messagingConfig?.twilioAuthTokenSet && <small>Saved {messagingConfig.twilioAuthTokenHint}</small>}<input type="password" autoComplete="new-password" value={messagingDraft.twilioAuthToken || ""} onChange={(e) => setMessagingDraft({ ...messagingDraft, twilioAuthToken: e.target.value })} placeholder="Leave blank to keep saved token" /></label>
            <label>SMS sender<input value={messagingDraft.twilioSmsFrom || ""} onChange={(e) => setMessagingDraft({ ...messagingDraft, twilioSmsFrom: e.target.value })} placeholder="+1…" /></label>
            <label>WhatsApp sender<input value={messagingDraft.twilioWhatsappFrom || ""} onChange={(e) => setMessagingDraft({ ...messagingDraft, twilioWhatsappFrom: e.target.value })} placeholder="whatsapp:+1…" /></label>
          </div></div>
          <div className="card" style={{ padding: 14 }}><strong>MSG91 credentials</strong><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(220px,1fr))", gap: 12, marginTop: 10 }}>
            <label>Auth key {messagingConfig?.msg91AuthKeySet && <small>Saved {messagingConfig.msg91AuthKeyHint}</small>}<input type="password" autoComplete="new-password" value={messagingDraft.msg91AuthKey || ""} onChange={(e) => setMessagingDraft({ ...messagingDraft, msg91AuthKey: e.target.value })} placeholder="Leave blank to keep saved key" /></label>
            <label>DLT sender ID<input value={messagingDraft.msg91Sender || ""} onChange={(e) => setMessagingDraft({ ...messagingDraft, msg91Sender: e.target.value })} placeholder="Approved sender ID" /></label>
          </div>
          <button type="button" className="btn btn-secondary btn-sm" onClick={loadMsg91Templates}>Load MSG91 DLT/Flow templates</button>
          {msg91Templates.length > 0 && <div style={{ overflowX: "auto" }}><table><thead><tr><th>Template</th><th>ID</th></tr></thead><tbody>{msg91Templates.map((t) => <tr key={t.id}><td>{t.name}</td><td>{t.id}</td></tr>)}</tbody></table></div>}</div>
          <div className="card" style={{ padding: 14 }}><strong>Approved template IDs</strong><p>Enter an approved template ID for each event/channel. Test message uses the test template; real alerts need their own matching template.</p>
            {["sms", "whatsapp"].map((channel) => <div key={channel} style={{ margin: "12px 0" }}><strong>{channel.toUpperCase()}</strong><div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(210px,1fr))", gap: 10, marginTop: 8 }}>{[["test","Test"],["attendance-absence","Daily absence alert"],["attendance-correction","Attendance correction"],["fee-reminder","Fee reminder"],["mid-results-published","Results published"],["canteen-order-ready","Canteen order ready"],["canteen-low-balance","Canteen low balance"],["canteen-topup-received","Canteen top-up"],["canteen-limit-reached","Canteen limit reached"]].map(([event,label]) => <label key={event}>{label}<input value={messagingDraft.templates?.[channel]?.[event] || ""} onChange={(e) => setMessagingDraft({ ...messagingDraft, templates: { ...messagingDraft.templates, [channel]: { ...messagingDraft.templates?.[channel], [event]: e.target.value } } })} /></label>)}</div></div>)}
          </div>
          <div><button className="btn btn-primary" disabled={messagingSaving}>{messagingSaving ? "Saving…" : "Save provider settings"}</button><small style={{ marginLeft: 12 }}>Status callback URL: {messagingConfig?.publicApiUrl ? `${messagingConfig.publicApiUrl}/api/messaging/provider-status/twilio` : "Set PUBLIC_API_URL on the API server to enable Twilio delivery callbacks."}</small></div>
        </form>}
        <form onSubmit={sendMessagingTest} className="card" style={{ marginTop: 18, padding: 14, display: "grid", gridTemplateColumns: "minmax(150px, .5fr) minmax(220px,1fr) auto", gap: 12, alignItems: "end" }}>
          <label>Test channel<select value={messagingTest.channel} onChange={(e) => setMessagingTest({ ...messagingTest, channel: e.target.value })}><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option></select></label>
          <label>Recipient phone<input required value={messagingTest.to} onChange={(e) => setMessagingTest({ ...messagingTest, to: e.target.value })} placeholder="+91…" /></label>
          <button className="btn btn-primary" disabled={messagingSaving}>Send test message</button>
        </form>
        <small>Twilio delivery callbacks require a public HTTPS API URL. MSG91 delivery status is refreshed from its reporting API. Provider acceptance does not guarantee delivery; DLT registration, approved templates, opt-in and sender setup are required.</small>
      </section>
      </main>
      </div>
    </div>
  );
};

export default PlatformDashboard;
