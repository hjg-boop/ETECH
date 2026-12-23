import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import TableActions from "../../../components/ui/TableActions";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import { useAuth } from "../../../context/AuthContext";
import "../../../styles/fee-management.css";

const money = (n) => `\u20B9${Number(n || 0).toLocaleString("en-IN")}`;

// Student fee records: one row per student with their own balance. Shared by
// Accountant (/accountant/students) and Admin (/admin/fees).
const AccountantStudents = () => {
  useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const base = user.role === "admin" ? "/admin/fees" : "/accountant/students";
  const [rows, setRows] = useState([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  useEffect(() => {
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await api.get("/fees/students", { params: { search: search || undefined, page } });
        setRows(res.data.data.rows);
        setPages(res.data.data.pages || 1);
      } catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setLoading(false); }
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, page]);

  return (
    <DashboardLayout title={translate("Student Fee Records")}>
      <div className="page-header"><div><h2>{<LocalizedText>Student Fee Records</LocalizedText>}</h2><p><LocalizedText>Open a student to manage hostel/transport, add other fees, or collect a payment.</LocalizedText></p></div></div>
      <div className="toolbar"><input placeholder={translate("Search name or roll number...")} value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>

      {loading ? <div className="loading-state"><span className="spinner" /></div> : (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th><LocalizedText>Roll No.</LocalizedText></th><th>{<LocalizedText>Name</LocalizedText>}</th><th><LocalizedText>Branch</LocalizedText></th><th><LocalizedText>Hostel</LocalizedText></th><th><LocalizedText>Transport</LocalizedText></th><th><LocalizedText>Total</LocalizedText></th><th>{<LocalizedText>Paid</LocalizedText>}</th><th>{<LocalizedText>Balance</LocalizedText>}</th><th></th></tr></thead>
            <tbody>
              {rows.map(({ student, account }) => (
                <tr key={student._id}>
                  <td>{student.rollNumber}</td>
                  <td>{student.user?.name}</td>
                  <td>{student.branch?.code}</td>
                  <td>{account ? (account.hostelOpted ? uiTranslate("Yes") : uiTranslate("No")) : "-"}</td>
                  <td>{account ? (account.transportOpted ? uiTranslate("Yes") : uiTranslate("No")) : "-"}</td>
                  <td>{account ? money(account.totalAmount) : "-"}</td>
                  <td>{account ? money(account.paidAmount) : "-"}</td>
                  <td>{account ? <div className={`fee-balance-cell ${account.balance > 0 ? "is-due" : "is-clear"}`}>
                    <strong>{money(account.balance)}</strong>
                    <span><LocalizedText>{account.balance > 0 ? uiTranslate("Fee due") : uiTranslate("Nothing due")}</LocalizedText></span>
                  </div> : <span className="fee-balance-empty"><LocalizedText>No account yet</LocalizedText></span>}</td>
                  <td><TableActions><button className="btn btn-secondary btn-sm" onClick={() => navigate(`${base}/${student._id}`)}><LocalizedText>Manage</LocalizedText></button></TableActions></td>
                </tr>
              ))}
              {rows.length === 0 && <tr><td colSpan={9} style={{ textAlign: "center", padding: 20 }}><LocalizedText>No students found.</LocalizedText></td></tr>}
            </tbody>
          </table>
        </div>
      )}

      <div style={{ display: "flex", justifyContent: "center", gap: 10, marginTop: 16 }}>
        <button className="btn btn-secondary btn-sm" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><LocalizedText>Previous</LocalizedText></button>
        <span style={{ alignSelf: "center", fontSize: 13 }}><LocalizedText>Page</LocalizedText>{" "}{page}{" "}<LocalizedText>of</LocalizedText>{" "}{pages}</span>
        <button className="btn btn-secondary btn-sm" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}><LocalizedText>Next</LocalizedText></button>
      </div>
    </DashboardLayout>
  );
};

export default AccountantStudents;
