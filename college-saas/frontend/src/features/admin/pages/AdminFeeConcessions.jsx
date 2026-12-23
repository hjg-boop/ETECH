import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import TableActions from "../../../components/ui/TableActions";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const money = (v) => `₹${Number(v || 0).toLocaleString("en-IN")}`;

export default function AdminFeeConcessions() {
  useUiLocale();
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
  return <DashboardLayout title={uiTranslate("Fee concession approvals")}>
    <div className="page-header"><div><h2><UiText>Fee concession approvals</UiText></h2><p><UiText>Only approval changes the student’s unpaid fee balance. Each decision is recorded in the audit log.</UiText></p></div></div>
    {loading ? <div className="loading-state"><span className="spinner" /></div> : <div className="table-wrap"><table className="data-table"><thead><tr><th><UiText>Student</UiText></th><th><UiText>Roll no.</UiText></th><th><UiText>Branch / year</UiText></th><th><UiText>Academic year</UiText></th><th><UiText>Amount</UiText></th><th><UiText>Reason</UiText></th><th><UiText>Requested</UiText></th><th><UiText>Decision</UiText></th></tr></thead><tbody>
      {rows.map((r) => <tr key={r._id}><td>{r.student.name}</td><td>{r.student.rollNumber}</td><td>{r.student.branch}</td><td>{r.student.academicYear}</td><td>{money(r.amount)}</td><td>{r.reason}</td><td>{new Date(r.createdAt).toLocaleDateString()}</td><td style={{ whiteSpace: "nowrap" }}><TableActions><button className="btn btn-primary btn-sm" disabled={Boolean(busyId)} onClick={() => review(r, "approved")}><UiText>Approve</UiText></button> <button className="btn btn-secondary btn-sm" disabled={Boolean(busyId)} onClick={() => review(r, "rejected")}><UiText>Reject</UiText></button></TableActions></td></tr>)}
      {!rows.length && <tr><td colSpan={8} style={{ textAlign: "center", padding: 24 }}><UiText>No pending concession requests.</UiText></td></tr>}
    </tbody></table></div>}
  </DashboardLayout>;
}
