import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";

export default function StudentLeaveReview() {
  const [rows, setRows] = useState([]); const [busy, setBusy] = useState(""); const [loading, setLoading] = useState(true); const { showToast } = useToast();
  const load = () => api.get("/student-life/leaves/review").then((r) => setRows(r.data.data)).catch((e) => showToast(apiErrorMessage(e), "error")).finally(() => setLoading(false));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const decide = async (row, decision) => { setBusy(row.id); try { await api.post(`/student-life/leaves/${row.id}/review`, { decision }); showToast(`Leave ${decision}`, "success"); await load(); } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setBusy(""); } };
  return <DashboardLayout title="Student leave review"><div className="page-header"><div><h2>Student leave requests</h2><p>Parent-confirmed requests are listed here. Approval marks existing class attendance as excused.</p></div></div>
    {loading ? <div className="loading-state"><span className="spinner" /></div> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Student</th><th>Roll</th><th>Branch</th><th>Dates</th><th>Reason</th><th>Review</th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{r.student.user.name}</td><td>{r.student.rollNumber}</td><td>{r.student.branch.code}</td><td>{new Date(r.startDate).toLocaleDateString()} – {new Date(r.endDate).toLocaleDateString()}</td><td>{r.reason}</td><td><button className="btn btn-primary btn-sm" disabled={Boolean(busy)} onClick={() => decide(r, "approved")}>Approve</button> <button className="btn btn-secondary btn-sm" disabled={Boolean(busy)} onClick={() => decide(r, "rejected")}>Reject</button></td></tr>)}{!rows.length && <tr><td colSpan={6} style={{ textAlign: "center", padding: 22 }}>No leave requests awaiting review.</td></tr>}</tbody></table></div>}
  </DashboardLayout>;
}
