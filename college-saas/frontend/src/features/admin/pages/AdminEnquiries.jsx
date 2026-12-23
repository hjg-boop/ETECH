import TableActions from "../../../components/ui/TableActions";
import React, { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const STATUSES = [["new", "New"], ["contacted", "Contacted"], ["admitted", "Admitted"], ["closed", "Closed"]];
const APPLICATION_STATUSES = ["submitted", "under_review", "shortlisted", "selected", "waitlisted", "rejected"];
const fmt = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const AdminEnquiries = ({ title = "Admission Enquiries" } = {}) => {
  const [data, setData] = useState({ items: [], total: 0, counts: {} });
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [applications, setApplications] = useState(false);
  const [showMerit, setShowMerit] = useState(false);
  const [merit, setMerit] = useState([]);
  const [loading, setLoading] = useState(true);
  const [branches, setBranches] = useState([]);
  const [enrollTarget, setEnrollTarget] = useState(null);
  const [enrollForm, setEnrollForm] = useState({ branchId: "", admissionYear: String(new Date().getFullYear()), section: "A" });
  const [enrolling, setEnrolling] = useState(false);
  const { showToast } = useToast();
  const limit = 25;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/enquiries", { params: { status: applications ? undefined : status, applications: applications ? "true" : undefined, q, page, limit } });
      setData(res.data.data);
    } catch (e) {
      showToast(apiErrorMessage(e), "error");
    } finally {
      setLoading(false);
    }
  }, [status, q, page, applications]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);
  useEffect(() => { if (applications) api.get("/branches").then((r) => setBranches(r.data.data || [])).catch((e) => showToast(apiErrorMessage(e), "error")); }, [applications]); // eslint-disable-line react-hooks/exhaustive-deps

  const enrollSelected = async (e) => {
    e.preventDefault(); if (!enrollTarget) return;
    setEnrolling(true);
    try {
      const r = await api.post(`/enquiries/${enrollTarget._id}/enroll`, enrollForm);
      showToast(`${r.data.message}. Password setup email: ${r.data.data.invitationEmail}; parent SMS: ${r.data.data.parentAlert}.`, r.data.data.invitationEmail === "sent" ? "success" : "info");
      setEnrollTarget(null); load();
    } catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setEnrolling(false); }
  };

  const patch = async (id, body) => {
    try {
      await api.patch(`/enquiries/${id}`, body);
      load();
    } catch (e) {
      showToast(apiErrorMessage(e), "error");
    }
  };
  const remove = async (e) => {
    if (!window.confirm(`Delete the enquiry from ${e.name}?`)) return;
    try {
      await api.delete(`/enquiries/${e._id}`);
      load();
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    }
  };
  const exportCsv = async () => {
    try {
      const res = await api.get("/enquiries/export", { responseType: "blob" });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement("a");
      a.href = url;
      a.download = "admission-enquiries.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      showToast(apiErrorMessage(e), "error");
    }
  };
  const toggleMerit = async () => {
    if (!showMerit) {
      try { const response = await api.get("/enquiries/merit-list"); setMerit(response.data.data); }
      catch (e) { showToast(apiErrorMessage(e), "error"); return; }
    }
    setShowMerit((value) => !value);
  };

  const pages = Math.max(1, Math.ceil(data.total / limit));
  const all = Object.values(data.counts).reduce((s, n) => s + n, 0);
  const today = new Date().toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  const firstEntry = data.total === 0 ? 0 : (page - 1) * limit + 1;
  const lastEntry = Math.min(page * limit, data.total);

  return (
    <DashboardLayout title={title}>
      <section className="admin-enquiries">
        <div className="admin-enquiries-heading">
          <div>
            <h2>Admission Enquiries</h2>
            <p>Follow up with prospective students and parents, and track each enquiry.</p>
          </div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button className="btn btn-secondary" onClick={() => { setApplications((value) => !value); setPage(1); }}>{applications ? "Show enquiries" : "Show applications"}</button>
            <button className="btn btn-secondary" onClick={toggleMerit}>{showMerit ? "Hide merit list" : "View merit list"}</button>
            <button className="btn btn-primary admin-enquiries-export" onClick={exportCsv}>
            <span aria-hidden="true">⇩</span> Export CSV
            </button></div>
        </div>

        {showMerit && <section className="card" style={{ padding: 16, marginBottom: 18 }}><h3>Course merit list</h3><p>Ranks are computed by course from the score entered below. Equal scores share the same rank.</p><div style={{ overflowX: "auto" }}><table className="data-table"><thead><tr><th>Rank</th><th>Application</th><th>Name</th><th>Course</th><th>Score</th><th>Decision</th></tr></thead><tbody>{merit.map((row) => <tr key={row._id}><td>{row.meritRank}</td><td>{row.applicationNumber}</td><td>{row.name}</td><td>{row.course}</td><td>{row.entranceScore}</td><td>{row.applicationStatus}</td></tr>)}{!merit.length && <tr><td colSpan={6}>No scored applications yet.</td></tr>}</tbody></table></div></section>}

        <div className="admin-enquiries-toolbar">
          <div className="admin-enquiries-tabs" role="group" aria-label="Filter enquiries by status">
            <button className={`admin-enquiries-tab${status === "" ? " active" : ""}`} onClick={() => { setStatus(""); setPage(1); }}>
              All <span>{all}</span>
            </button>
            {STATUSES.map(([key, label]) => (
              <button
                key={key}
                className={`admin-enquiries-tab${status === key ? " active" : ""}`}
                onClick={() => { setStatus(key); setPage(1); }}
              >
                {label} <span>{data.counts[key] || 0}</span>
              </button>
            ))}
          </div>
          <label className="admin-enquiries-search">
            <span aria-hidden="true">⌕</span>
            <input
              type="search"
              aria-label="Search enquiries by name, phone, or course"
              placeholder="Search name, phone, course..."
              value={q}
              onChange={(e) => { setQ(e.target.value); setPage(1); }}
            />
          </label>
        </div>

        <div className="admin-enquiries-stats">
          <article className="admin-enquiries-stat date">
            <span className="admin-enquiries-stat-icon" aria-hidden="true">▦</span>
            <div><span className="admin-enquiries-stat-label">Date</span><strong>{today}</strong></div>
          </article>
          <article className="admin-enquiries-stat total">
            <span className="admin-enquiries-stat-icon" aria-hidden="true">♟</span>
            <div><span className="admin-enquiries-stat-label">Total Enquiries</span><strong>{all}</strong></div>
          </article>
          <article className="admin-enquiries-stat contacted">
            <span className="admin-enquiries-stat-icon" aria-hidden="true">☎</span>
            <div><span className="admin-enquiries-stat-label">Contacted</span><strong>{data.counts.contacted || 0}</strong></div>
          </article>
          <article className="admin-enquiries-stat admitted">
            <span className="admin-enquiries-stat-icon" aria-hidden="true">✓</span>
            <div><span className="admin-enquiries-stat-label">Admitted</span><strong>{data.counts.admitted || 0}</strong></div>
          </article>
          <article className="admin-enquiries-stat closed">
            <span className="admin-enquiries-stat-icon" aria-hidden="true">×</span>
            <div><span className="admin-enquiries-stat-label">Closed</span><strong>{data.counts.closed || 0}</strong></div>
          </article>
        </div>

        <div className="admin-enquiries-table-wrap">
          {loading ? <div className="loading-state"><span className="spinner" /></div> : (
            <div className="admin-enquiries-table-scroll">
              <table className="admin-enquiries-table">
                <thead>
                  <tr>
                    <th>Date</th><th>Name</th><th>Phone</th><th>Course</th><th>Message</th><th>Status</th>{applications && <><th>Application</th><th>Merit score</th><th>Fee ₹</th><th>Fee status</th><th>Document</th></>}<th>Follow-up</th><th>Notes</th><th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((e) => (
                    <tr key={e._id}>
                      <td className="admin-enquiries-date">{fmt(e.createdAt)}</td>
                      <td>
                        <strong>{e.name}</strong>
                        {e.isParent && <span className="badge badge-info admin-enquiries-parent">Parent</span>}
                        {e.email && <div className="admin-enquiries-email">{e.email}</div>}
                      </td>
                      <td><a className="admin-enquiries-phone" href={`tel:${e.phone}`}>{e.phone}</a></td>
                      <td>{e.course || "-"}</td>
                      <td className="admin-enquiries-message">{e.message || "-"}</td>
                      <td>
                        <select
                          className={`admin-enquiries-status status-${e.status}`}
                          aria-label={`Status for ${e.name}`}
                          value={e.status}
                          onChange={(ev) => patch(e._id, { status: ev.target.value })}
                        >
                          {STATUSES.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
                        </select>
                      </td>
                      {applications && <>
                        <td><select aria-label={`Application decision for ${e.name}`} value={APPLICATION_STATUSES.includes(e.applicationStatus) ? e.applicationStatus : "submitted"} onChange={(ev) => patch(e._id, { applicationStatus: ev.target.value })}>{APPLICATION_STATUSES.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}</select></td>
                        <td><input aria-label={`Merit score for ${e.name}`} type="number" min="0" max="1000" step="0.01" defaultValue={e.entranceScore ?? ""} placeholder="0–1000" onBlur={(ev) => { if (ev.target.value !== "" && Number(ev.target.value) !== Number(e.entranceScore)) patch(e._id, { entranceScore: Number(ev.target.value) }); }} /></td>
                        <td><input aria-label={`Application fee for ${e.name}`} type="number" min="0" max="100000" step="1" defaultValue={e.applicationFeeAmount ?? ""} placeholder="0 = free" disabled={e.applicationFeeStatus === "paid"} onBlur={(ev) => { if (ev.target.value !== "" && Number(ev.target.value) !== Number(e.applicationFeeAmount || 0)) patch(e._id, { applicationFeeAmount: Number(ev.target.value) }); }} /></td>
                        <td>{e.applicationFeeStatus || "not_required"}</td>
                        <td>{e.applicationDocument?.fileUrl ? <a href={e.applicationDocument.fileUrl} target="_blank" rel="noreferrer">View file</a> : "—"}</td>
                      </>}
                      <td>
                        <label style={{ display: "grid", gap: 4, minWidth: 145, fontSize: 11 }}>
                          {e.lastContactAt ? `Contacted ${fmt(e.lastContactAt)}` : "Schedule follow-up"}
                          <input type="date" aria-label={`Follow-up date for ${e.name}`} value={e.followUpAt ? new Date(e.followUpAt).toISOString().slice(0, 10) : ""} onChange={(ev) => patch(e._id, { followUpAt: ev.target.value || null })} />
                        </label>
                      </td>
                      <td>
                        <input
                          className="admin-enquiries-note"
                          aria-label={`Notes for ${e.name}`}
                          defaultValue={e.notes || ""}
                          placeholder="Add a note"
                          maxLength={1000}
                          onBlur={(ev) => { if (ev.target.value !== (e.notes || "")) patch(e._id, { notes: ev.target.value }); }}
                        />
                      </td>
                      <td><TableActions>
                        {applications && e.applicationStatus === "selected" && <button className="btn btn-primary btn-sm" onClick={() => { setEnrollTarget(e); setEnrollForm({ branchId: branches[0]?._id || "", admissionYear: String(new Date().getFullYear()), section: "A" }); }}>Enroll</button>}
                        <button className="admin-enquiries-delete" aria-label={`Delete enquiry from ${e.name}`} title="Delete enquiry" data-confirmation-handled onClick={() => remove(e)}>
                          <span aria-hidden="true">▤</span>
                        </button>
                      </TableActions></td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {data.items.length === 0 && <div className="empty-state">No enquiries found. They appear here when someone fills the form on your homepage.</div>}
              <div className="admin-enquiries-pagination">
                <span>Showing {firstEntry} to {lastEntry} of {data.total} entries</span>
                <div>
                  <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
                  <strong>{page}</strong>
                  <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
                </div>
              </div>
            </div>
          )}
        </div>
        {enrollTarget && <div role="presentation" onMouseDown={(ev) => { if (ev.target === ev.currentTarget) setEnrollTarget(null); }} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(15,23,42,.55)", display: "grid", placeItems: "center", padding: 20 }}>
          <form onSubmit={enrollSelected} className="card" style={{ width: "min(520px,100%)", padding: 22, display: "grid", gap: 12 }}>
            <h3 style={{ margin: 0 }}>Enroll {enrollTarget.name}</h3>
            <p style={{ margin: 0 }}>Creates the student login, roll number and fee account. A password setup link goes to the applicant email; parent SMS depends on your connected provider.</p>
            <label>Program / branch<select required value={enrollForm.branchId} onChange={(e) => setEnrollForm({ ...enrollForm, branchId: e.target.value })}><option value="">Select branch</option>{branches.map((b) => <option key={b._id} value={b._id}>{b.code} · {b.name} ({b.programType || "BTech"})</option>)}</select></label>
            <label>Admission year<input type="number" min="2000" max="2100" required value={enrollForm.admissionYear} onChange={(e) => setEnrollForm({ ...enrollForm, admissionYear: e.target.value })} /></label>
            <label>Section<input required maxLength={8} value={enrollForm.section} onChange={(e) => setEnrollForm({ ...enrollForm, section: e.target.value })} /></label>
            <div style={{ display: "flex", justifyContent: "end", gap: 8 }}><button type="button" className="btn btn-secondary" onClick={() => setEnrollTarget(null)}>Cancel</button><button className="btn btn-primary" disabled={enrolling || !enrollForm.branchId}>{enrolling ? "Enrolling…" : "Confirm enrollment"}</button></div>
          </form>
        </div>}
      </section>
    </DashboardLayout>
  );
};

export default AdminEnquiries;
