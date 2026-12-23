import DailyAttendance from "../../../components/attendance/DailyAttendance";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const StudentAttendance = () => {
  useLanguage();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  useEffect(() => {
    api.get("/attendance/mine").then((res) => setData(res.data.data)).catch((err) => showToast(apiErrorMessage(err), "error")).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <DashboardLayout title={translate("Attendance")}><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  const low = data?.overall < 75;

  return (
    <DashboardLayout title={translate("Attendance")}>
      <div className="page-header"><div><h2>{<LocalizedText>My Attendance</LocalizedText>}</h2><p><LocalizedText>Attendance recorded by your faculty, subject by subject.</LocalizedText></p></div></div>

      <div className="card" style={{ padding: 24, marginBottom: 20, maxWidth: 320 }}>
        <div style={{ fontSize: 36, fontWeight: 700, fontFamily: "var(--font-display)", color: low ? "var(--danger, #c0392b)" : "inherit" }}>{data?.overall ?? 0}%</div>
        <div style={{ color: "var(--grey-700)" }}><LocalizedText>Overall attendance</LocalizedText></div>
        {low && <p style={{ color: "var(--danger, #c0392b)", fontSize: 13, marginTop: 8 }}><LocalizedText>This is below the usual 75% requirement.</LocalizedText></p>}
      </div>

      <div className="card" style={{ padding: 0 }}>
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>{<LocalizedText>Subject</LocalizedText>}</th><th>{<LocalizedText>Present</LocalizedText>}</th><th><LocalizedText>Total</LocalizedText></th><th>%</th></tr></thead>
          <tbody>
            {(data?.subjects || []).map((s) => (
              <tr key={s.subject._id}>
                <td>{s.subject.subjectCode} - {s.subject.subjectName}</td>
                <td>{s.present}</td>
                <td>{s.total}</td>
                <td style={{ color: s.percentage < 75 ? "var(--danger, #c0392b)" : "inherit" }}>{s.percentage}%</td>
              </tr>
            ))}
            {(!data?.subjects || data.subjects.length === 0) && (
              <tr><td colSpan={4} style={{ textAlign: "center", padding: 20 }}><LocalizedText>No attendance recorded yet.</LocalizedText></td></tr>
            )}
          </tbody>
        </table></div>
      </div>
      <DailyAttendance days={data?.days} openingBalances={data?.openingBalances}/>
    </DashboardLayout>
  );
};

export default StudentAttendance;
