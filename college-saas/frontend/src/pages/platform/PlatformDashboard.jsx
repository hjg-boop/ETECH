import WorkspaceIcon from "../../components/WorkspaceIcon";
import React, { useCallback, useEffect, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import platformApi from "../../services/platformApi";

const STATUSES = ["trialing", "active", "past_due", "canceled", "suspended"];
const PLANS = ["starter", "growth", "enterprise"];
const date = (d) => (d ? new Date(d).toLocaleDateString() : "-");
const dateTime = (d) => new Date(d).toLocaleString();

const PILL = {
  trialing: ["#2563eb", "Trial"], active: ["#16a34a", "Active"], past_due: ["#d97706", "Payment failed"],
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
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [notice, setNotice] = useState(null); // {type, text}
  const [busyId, setBusyId] = useState("");
  const [payFor, setPayFor] = useState(null); // college we are recording a payment for
  const [limFor, setLimFor] = useState(null); // college whose limits we are editing
  const [lim, setLim] = useState({ students: "", faculty: "", messages: "" });
  const [pay, setPay] = useState({ plan: "growth", months: 1, amount: "", reference: "" });
  const authed = Boolean(localStorage.getItem("cp_platform_token"));

  const onErr = (err) => {
    if (err.response?.status === 401 || err.response?.status === 403) { localStorage.removeItem("cp_platform_token"); navigate("/platform"); }
    else setNotice({ type: "error", text: err.response?.data?.message || "Request failed" });
  };

  const load = useCallback(async () => {
    try {
      const [s, t, a] = await Promise.all([
        platformApi.get("/platform/stats"),
        platformApi.get("/platform/tenants", { params: { q, status } }),
        platformApi.get("/platform/audit"),
      ]);
      setStats(s.data.data); setRows(t.data.data.tenants); setTotal(t.data.data.total); setAudit(a.data.data.items);
    } catch (err) { onErr(err); }
  }, [q, status]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (authed) load(); }, [load, authed]);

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
  const submitLimits = async (e) => {
    e.preventDefault();
    const body = Object.fromEntries(["students", "faculty", "messages"].map((k) => [k, lim[k] === "" ? null : Number(lim[k])]));
    await patch(limFor, { limitOverrides: body }, `${limFor.name}: limits updated`);
    setLimFor(null);
  };

  if (!authed) return <Navigate to="/platform" replace />;

  const attention = rows.filter((t) => ["past_due", "suspended"].includes(t.status) || t.accessLevel === "readonly").length;

  return (
    <div className="dashboard-shell dashboard-refresh campus-platform">
      <aside className="dashboard-sidebar" aria-label="Platform navigation">
        <div className="brand"><span className="campus-brand-icon"><WorkspaceIcon name="cap" size={31} /></span>
          <div><div className="brand-name">{import.meta.env.VITE_PLATFORM_NAME || "Campus Cloud"}</div><div className="brand-role">SaaS owner</div></div>
        </div>
        <nav><a className="sidebar-link" href="#platform-colleges"><WorkspaceIcon name="users" /> Colleges</a>
          <a className="sidebar-link" href="#platform-activity"><WorkspaceIcon name="history" /> Recent actions</a></nav>
      </aside>
      <div className="dashboard-main">
      <header className="dashboard-topbar">
        <div className="workspace-heading"><span className="workspace-role">SaaS Owner Workspace</span><strong className="dashboard-topbar-title">Platform console</strong></div>
        <button className="btn btn-secondary btn-sm" onClick={() => { localStorage.removeItem("cp_platform_token"); navigate("/platform"); }}>Sign out</button>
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
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="btn btn-sm" style={{ background: "#16a34a", color: "#fff" }} disabled={busyId === t._id} onClick={() => openPay(t)}>Record payment</button>{" "}
                  <button className="btn btn-secondary btn-sm" disabled={busyId === t._id} onClick={() => openLimits(t)}>Limits</button>{" "}
                  {t.status !== "suspended" && <><button className="btn btn-secondary btn-sm" disabled={busyId === t._id} onClick={() => openAsAdmin(t)}>Open as admin</button>{" "}</>}
                  {t.status === "suspended" ? (
                    <>
                      <button className="btn btn-primary btn-sm" disabled={busyId === t._id} onClick={() => resume(t)}>Continue</button>{" "}
                      <button className="btn btn-sm" style={{ background: "#dc2626", color: "#fff" }} disabled={busyId === t._id} onClick={() => remove(t)}>Delete</button>
                    </>
                  ) : (
                    <>
                      <button className="btn btn-secondary btn-sm" disabled={busyId === t._id} onClick={() => suspend(t)}>Suspend</button>{" "}
                      {t.status === "trialing" && <button className="btn btn-ghost btn-sm" disabled={busyId === t._id} onClick={() => patch(t, { extendTrialDays: 14 }, `${t.name}: trial extended by 14 days`)}>+14d trial</button>}
                    </>
                  )}
                </td>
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
      </main>
      </div>
    </div>
  );
};

export default PlatformDashboard;
