import React, { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";

const STATUSES = [["new", "New"], ["contacted", "Contacted"], ["admitted", "Admitted"], ["closed", "Closed"]];
const fmt = (d) => new Date(d).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

const AdminEnquiries = ({ title = "Admission Enquiries" } = {}) => {
  const [data, setData] = useState({ items: [], total: 0, counts: {} });
  const [status, setStatus] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();
  const limit = 25;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/enquiries", { params: { status, q, page, limit } });
      setData(res.data.data);
    } catch (e) {
      showToast(apiErrorMessage(e), "error");
    } finally {
      setLoading(false);
    }
  }, [status, q, page]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const t = setTimeout(load, q ? 300 : 0);
    return () => clearTimeout(t);
  }, [load, q]);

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
          <button className="btn btn-primary admin-enquiries-export" onClick={exportCsv}>
            <span aria-hidden="true">⇩</span> Export CSV
          </button>
        </div>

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
                    <th>Date</th><th>Name</th><th>Phone</th><th>Course</th><th>Message</th><th>Status</th><th>Follow-up</th><th>Notes</th><th aria-label="Actions" />
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((e) => (
                    <tr key={e._id}>
                      <td className="admin-enquiries-date">{fmt(e.createdAt)}</td>
                      <td>
                        <label style={{ display: "grid", gap: 4, minWidth: 145, fontSize: 11 }}>
                          {e.lastContactAt ? `Contacted ${fmt(e.lastContactAt)}` : "Schedule follow-up"}
                          <input type="date" aria-label={`Follow-up date for ${e.name}`} value={e.followUpAt ? new Date(e.followUpAt).toISOString().slice(0, 10) : ""} onChange={(ev) => patch(e._id, { followUpAt: ev.target.value || null })} />
                        </label>
                      </td>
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
                      <td>
                        <button className="admin-enquiries-delete" aria-label={`Delete enquiry from ${e.name}`} title="Delete enquiry" onClick={() => remove(e)}>
                          <span aria-hidden="true">▤</span>
                        </button>
                      </td>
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
      </section>
    </DashboardLayout>
  );
};

export default AdminEnquiries;
