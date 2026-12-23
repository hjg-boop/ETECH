import TableActions from "../../../components/ui/TableActions";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import "../../../styles/admin-list.css";

const BLANK = { busNumber: "", routeName: "", driverName: "", driverPhone: "", capacity: 40, stops: [] };
const ago = (iso) => { const m = Math.round((Date.now() - new Date(iso)) / 60000); return m < 1 ? "just now" : m < 60 ? `${m} min ago` : new Date(iso).toLocaleString(); };

const AdminTransport = ({ title = "Transport" } = {}) => {
  const [buses, setBuses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [tab, setTab] = useState("all"); // all | live | idle
  const [form, setForm] = useState(null); // bus being added/edited
  const [link, setLink] = useState(null); // {bus, url} shown once
  const [sel, setSel] = useState(null); // bus whose students are being managed
  const [allocs, setAllocs] = useState([]);
  const [term, setTerm] = useState("");
  const [found, setFound] = useState([]);
  const [stop, setStop] = useState("");
  const { showToast } = useToast();
  const fail = (e) => showToast(apiErrorMessage(e), "error");

  const load = useCallback(async () => {
    try { const r = await api.get("/transport/buses"); setBuses(r.data.data); } catch (e) { fail(e); } finally { setLoading(false); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 15000); return () => clearInterval(t); }, [load]);

  const loadAllocs = useCallback(async (bus) => {
    try { const r = await api.get("/transport/allocations", { params: { bus: bus._id } }); setAllocs(r.data.data); } catch (e) { fail(e); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (sel) loadAllocs(sel); }, [sel, loadAllocs]);

  useEffect(() => {
    if (term.trim().length < 2) { setFound([]); return undefined; }
    const t = setTimeout(async () => {
      try { const r = await api.get("/transport/students", { params: { search: term.trim() } }); setFound((r.data.data || []).slice(0, 8)); } catch { setFound([]); }
    }, 300);
    return () => clearTimeout(t);
  }, [term]);

  const save = async (e) => {
    e.preventDefault();
    try {
      if (form._id) await api.put(`/transport/buses/${form._id}`, form); else await api.post("/transport/buses", form);
      setForm(null); load(); showToast("Bus saved", "success");
    } catch (err) { fail(err); }
  };
  const remove = async (b) => {
    if (!window.confirm(`Delete bus ${b.busNumber}? Students allocated to it will be unassigned.`)) return;
    try { await api.delete(`/transport/buses/${b._id}`); if (sel?._id === b._id) setSel(null); load(); } catch (err) { fail(err); }
  };
  const makeLink = async (b) => {
    if (b.hasDriverLink && !window.confirm("Create a new driver link? The old link will stop working.")) return;
    try { const r = await api.post(`/transport/buses/${b._id}/driver-link`); setLink({ bus: b, url: r.data.data.url }); load(); } catch (err) { fail(err); }
  };
  const allocate = async (student) => {
    try { await api.post("/transport/allocate", { student: student._id, bus: sel._id, stop: stop || undefined }); setTerm(""); setFound([]); loadAllocs(sel); load(); showToast("Student assigned", "success"); } catch (err) { fail(err); }
  };
  const unassign = async (a) => { try { await api.delete(`/transport/allocations/${a._id}`); loadAllocs(sel); load(); } catch (err) { fail(err); } };
  const setStopRow = (i, patch) => setForm({ ...form, stops: form.stops.map((s, k) => (k === i ? { ...s, ...patch } : s)) });

  const liveCount = buses.filter((b) => b.live).length;
  const studentTotal = buses.reduce((s, b) => s + (b.studentCount || 0), 0);
  const seats = buses.reduce((s, b) => s + (b.capacity || 0), 0);
  const visible = useMemo(() => buses.filter((b) => {
    if (tab === "live" && !b.live) return false;
    if (tab === "idle" && b.live) return false;
    const t = q.trim().toLowerCase();
    return !t || [b.busNumber, b.routeName, b.driverName, b.driverPhone].some((v) => String(v || "").toLowerCase().includes(t));
  }), [buses, tab, q]);

  return (
    <DashboardLayout title={title}>
      <section className="admin-list">
        <div className="admin-list-heading">
          <div><h2>Transport</h2><p>Manage buses and drivers, assign students, and track buses live.</p></div>
          <button className="btn btn-primary admin-list-export" onClick={() => setForm({ ...BLANK })}>+ Add bus</button>
        </div>

        <div className="admin-list-stats" style={{ gridTemplateColumns: "repeat(4, minmax(0, 1fr))" }}>
          <article className="admin-list-stat total"><span className="admin-list-stat-icon" aria-hidden="true">🚌</span><div><span className="admin-list-stat-label">Buses</span><strong>{buses.length}</strong></div></article>
          <article className="admin-list-stat contacted"><span className="admin-list-stat-icon" aria-hidden="true">●</span><div><span className="admin-list-stat-label">Live now</span><strong>{liveCount}</strong></div></article>
          <article className="admin-list-stat admitted"><span className="admin-list-stat-icon" aria-hidden="true">♟</span><div><span className="admin-list-stat-label">Students assigned</span><strong>{studentTotal}</strong></div></article>
          <article className="admin-list-stat closed"><span className="admin-list-stat-icon" aria-hidden="true">▦</span><div><span className="admin-list-stat-label">Seats available</span><strong>{Math.max(0, seats - studentTotal)}</strong></div></article>
        </div>

        {link && (
          <div className="admin-list-panel" style={{ borderColor: "var(--brass, #1769e0)" }}>
            <strong>Driver link for bus {link.bus.busNumber}</strong>
            <p>Send this link to the driver (WhatsApp). He opens it on his phone and taps <em>Start trip</em>. <strong>It is shown only now</strong> and works like a password - don't post it publicly.</p>
            <input readOnly value={link.url} className="admin-list-input" onFocus={(e) => e.target.select()} />
            <div className="admin-list-actions">
              <button className="btn btn-secondary btn-sm" onClick={() => { navigator.clipboard?.writeText(link.url); showToast("Link copied", "success"); }}>Copy link</button>
              <button className="btn btn-ghost btn-sm" onClick={() => setLink(null)}>Done</button>
            </div>
          </div>
        )}

        {form && (
          <form className="admin-list-panel" onSubmit={save}>
            <h3>{form._id ? "Edit bus" : "Add bus"}</h3>
            <div className="admin-list-formgrid">
              <label>Bus number *<input className="admin-list-input" required value={form.busNumber} onChange={(e) => setForm({ ...form, busNumber: e.target.value })} /></label>
              <label>Route name *<input className="admin-list-input" required value={form.routeName} onChange={(e) => setForm({ ...form, routeName: e.target.value })} placeholder="e.g. Town - College" /></label>
              <label>Driver name<input className="admin-list-input" value={form.driverName || ""} onChange={(e) => setForm({ ...form, driverName: e.target.value })} /></label>
              <label>Driver phone<input className="admin-list-input" type="tel" value={form.driverPhone || ""} onChange={(e) => setForm({ ...form, driverPhone: e.target.value })} /></label>
              <label>Seats<input className="admin-list-input" type="number" min="1" value={form.capacity} onChange={(e) => setForm({ ...form, capacity: Number(e.target.value) })} /></label>
            </div>
            <strong style={{ display: "block", marginTop: 12 }}>Stops (in order)</strong>
            {form.stops.map((s, i) => (
              <div key={i} className="admin-list-stoprow">
                <input className="admin-list-input" style={{ flex: 2 }} placeholder="Stop name" value={s.name} onChange={(e) => setStopRow(i, { name: e.target.value })} />
                <input className="admin-list-input" style={{ flex: 1 }} placeholder="Time (8:15 AM)" value={s.time || ""} onChange={(e) => setStopRow(i, { time: e.target.value })} />
                <button type="button" className="btn btn-ghost btn-sm" onClick={() => setForm({ ...form, stops: form.stops.filter((_, k) => k !== i) })}>Delete</button>
              </div>
            ))}
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setForm({ ...form, stops: [...form.stops, { name: "", time: "" }] })}>+ Add stop</button>
            <div className="admin-list-actions" style={{ marginTop: 14 }}>
              <button className="btn btn-primary" type="submit">Save bus</button>
              <button className="btn btn-secondary" type="button" onClick={() => setForm(null)}>Cancel</button>
            </div>
          </form>
        )}

        <div className="admin-list-toolbar">
          <div className="admin-list-tabs" role="group" aria-label="Filter buses">
            {[["all", "All", buses.length], ["live", "Live", liveCount], ["idle", "Not running", buses.length - liveCount]].map(([k, label, n]) => (
              <button key={k} className={`admin-list-tab${tab === k ? " active" : ""}`} onClick={() => setTab(k)}>{label} <span>{n}</span></button>
            ))}
          </div>
          <label className="admin-list-search"><span aria-hidden="true">⌕</span>
            <input type="search" aria-label="Search buses" placeholder="Search bus, route, driver..." value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
        </div>

        <div className="admin-list-table-wrap">
          {loading ? <div className="loading-state"><span className="spinner" /></div> : (
            <div className="admin-list-table-scroll">
              <table className="admin-list-table">
                <thead><tr><th>Bus</th><th>Route</th><th>Driver</th><th>Students</th><th>Live status</th><th aria-label="Actions" /></tr></thead>
                <tbody>
                  {visible.map((b) => (
                    <tr key={b._id} style={sel?._id === b._id ? { background: "rgba(23,105,224,.07)" } : undefined}>
                      <td><strong>{b.busNumber}</strong></td>
                      <td>{b.routeName}<div className="admin-list-email">{(b.stops || []).length} stops</div></td>
                      <td>{b.driverName || "-"}{b.driverPhone && <div><a className="admin-list-phone" href={`tel:${b.driverPhone}`}>{b.driverPhone}</a></div>}</td>
                      <td>{b.studentCount} / {b.capacity}</td>
                      <td>
                        {b.live ? <span className="admin-list-pill live">● Live</span> : b.tripActive ? <span className="admin-list-pill wait">Waiting for signal</span> : <span className="admin-list-pill off">Not running</span>}
                        {b.location && <div className="admin-list-email"><a href={`https://www.google.com/maps?q=${b.location.lat},${b.location.lng}`} target="_blank" rel="noopener noreferrer">View on map</a> · {ago(b.location.at)}</div>}
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}><TableActions>
                        <button className="btn btn-secondary btn-sm" onClick={() => { setSel(b); setStop(""); }}>Students</button>{" "}
                        <button className="btn btn-secondary btn-sm" onClick={() => makeLink(b)}>Driver link</button>{" "}
                        <button className="btn btn-ghost btn-sm" onClick={() => setForm({ ...b })}>Edit</button>{" "}
                        <button className="btn btn-ghost btn-sm" data-confirmation-handled onClick={() => remove(b)}>Delete</button>
                      </TableActions></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {visible.length === 0 && <div className="empty-state">{buses.length === 0 ? "No buses yet. Click + Add bus to start." : "No buses match your filter."}</div>}
            </div>
          )}
        </div>

        {sel && (
          <div className="admin-list-panel" style={{ marginTop: 18 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <h3 style={{ margin: 0 }}>Students on bus {sel.busNumber} ({allocs.length}/{sel.capacity})</h3>
              <button className="btn btn-ghost btn-sm" onClick={() => setSel(null)}>Close</button>
            </div>
            <div className="admin-list-toolbar" style={{ margin: "12px 0" }}>
              <label className="admin-list-search" style={{ flex: 2 }}><span aria-hidden="true">⌕</span>
                <input type="search" placeholder="Search student by name or roll number" value={term} onChange={(e) => setTerm(e.target.value)} />
              </label>
              <select className="admin-list-input" value={stop} onChange={(e) => setStop(e.target.value)} style={{ maxWidth: 220 }}>
                <option value="">Stop (optional)</option>
                {(sel.stops || []).map((s) => <option key={s.name} value={s.name}>{s.name}</option>)}
              </select>
            </div>
            {found.length > 0 && (
              <div className="admin-list-results">
                {found.map((s) => <button key={s._id} type="button" onClick={() => allocate(s)}>{s.user?.name} <span>· {s.rollNumber}</span></button>)}
              </div>
            )}
            {allocs.length === 0 ? <p style={{ opacity: 0.7 }}>No students assigned yet.</p> : (
              <div className="admin-list-table-scroll">
                <table className="admin-list-table">
                  <thead><tr><th>Student</th><th>Roll no.</th><th>Stop</th><th aria-label="Actions" /></tr></thead>
                  <tbody>{allocs.map((a) => <tr key={a._id}><td>{a.student?.user?.name || "-"}</td><td>{a.student?.rollNumber}</td><td>{a.stop || "-"}</td><td><TableActions><button className="btn btn-ghost btn-sm" onClick={() => unassign(a)}>Remove</button></TableActions></td></tr>)}</tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </section>
    </DashboardLayout>
  );
};

export default AdminTransport;
