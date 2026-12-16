import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";

const money = (v) => `₹${Number(v || 0).toLocaleString("en-IN")}`;

export default function AdminFeeConcessions() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const { showToast } = useToast();
  const load = () => api.get("/fees/concessions").then((r) => setRows(r.data.data)).catch((e) => showToast(apiErrorMessage(e), "error")).finally(() => setLoading(false));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const review = async (row, decision) => {
    const reviewNote = window.prompt(decision === "approved" ? "Approval note (optional):" : "Reason for rejection:", "");
    if (reviewNote === null) return;
    setBusyId(row._id);
    try { await api.post(`/fees/concessions/${row._id}/review`, { decision, reviewNote }); showToast(decision === "approved" ? "Concession approved and applied" : "Request rejected", "success"); await load(); }
    catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setBusyId(""); }
  };
  return <DashboardLayout title="Fee concession approvals">
    <div className="page-header"><div><h2>Fee concession approvals</h2><p>Only approval changes the student’s unpaid fee balance. Each decision is recorded in the audit log.</p></div></div>
    {loading ? <div className="loading-state"><span className="spinner" /></div> : <div className="table-wrap"><table className="data-table"><thead><tr><th>Student</th><th>Roll no.</th><th>Branch / year</th><th>Academic year</th><th>Amount</th><th>Reason</th><th>Requested</th><th>Decision</th></tr></thead><tbody>
      {rows.map((r) => <tr key={r._id}><td>{r.student.name}</td><td>{r.student.rollNumber}</td><td>{r.student.branch}</td><td>{r.student.academicYear}</td><td>{money(r.amount)}</td><td>{r.reason}</td><td>{new Date(r.createdAt).toLocaleDateString()}</td><td style={{ whiteSpace: "nowrap" }}><button className="btn btn-primary btn-sm" disabled={Boolean(busyId)} onClick={() => review(r, "approved")}>Approve</button> <button className="btn btn-secondary btn-sm" disabled={Boolean(busyId)} onClick={() => review(r, "rejected")}>Reject</button></td></tr>)}
      {!rows.length && <tr><td colSpan={8} style={{ textAlign: "center", padding: 24 }}>No pending concession requests.</td></tr>}
    </tbody></table></div>}
  </DashboardLayout>;
}
