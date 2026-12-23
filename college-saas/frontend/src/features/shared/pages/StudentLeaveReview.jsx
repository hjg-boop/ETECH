import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import TableActions from "../../../components/ui/TableActions";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

export default function StudentLeaveReview() {
  useUiLocale();
  const [rows, setRows] = useState([]); const [busy, setBusy] = useState(""); const [loading, setLoading] = useState(true); const { showToast } = useToast();
  const load = () => api.get("/student-life/leaves/review").then((r) => setRows(r.data.data)).catch((e) => showToast(apiErrorMessage(e), "error")).finally(() => setLoading(false));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const decide = async (row, decision) => { setBusy(row.id); try { await api.post(`/student-life/leaves/${row.id}/review`, { decision }); showToast(`Leave ${decision}`, "success"); await load(); } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setBusy(""); } };
  return <DashboardLayout title={uiTranslate("Student leave review")}><div className="page-header"><div><h2><UiText>Student leave requests</UiText></h2><p><UiText>Parent-confirmed requests are listed here. Approval marks existing class attendance as excused.</UiText></p></div></div>
    {loading ? <div className="loading-state"><span className="spinner" /></div> : <div className="table-wrap"><table className="data-table"><thead><tr><th><UiText>Student</UiText></th><th><UiText>Roll</UiText></th><th><UiText>Branch</UiText></th><th><UiText>Dates</UiText></th><th><UiText>Reason</UiText></th><th><UiText>Review</UiText></th></tr></thead><tbody>{rows.map((r) => <tr key={r.id}><td>{r.student.user.name}</td><td>{r.student.rollNumber}</td><td>{r.student.branch.code}</td><td>{new Date(r.startDate).toLocaleDateString()} – {new Date(r.endDate).toLocaleDateString()}</td><td>{r.reason}</td><td><TableActions><button className="btn btn-primary btn-sm" disabled={Boolean(busy)} onClick={() => decide(r, "approved")}><UiText>Approve</UiText></button> <button className="btn btn-secondary btn-sm" disabled={Boolean(busy)} onClick={() => decide(r, "rejected")}><UiText>Reject</UiText></button></TableActions></td></tr>)}{!rows.length && <tr><td colSpan={6} style={{ textAlign: "center", padding: 22 }}><UiText>No leave requests awaiting review.</UiText></td></tr>}</tbody></table></div>}
  </DashboardLayout>;
}
