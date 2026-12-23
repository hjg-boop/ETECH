import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const StudentResults = () => {
  useLanguage();
  const [summary,setSummary]=useState(null);
  const [semesters, setSemesters] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  useEffect(() => {
    api.get("/marks/result/mine").then((res) => {setSemesters(res.data.data);setSummary(res.data.summary);}).catch((err) => showToast(apiErrorMessage(err), "error")).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <DashboardLayout title={translate("Results")}><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  return (
    <DashboardLayout title={translate("Marks & Results")}>
      <div className="page-header"><div><h2><LocalizedText>Marks &amp; Results</LocalizedText></h2><p><LocalizedText>Your marks by semester, with SGPA calculated from subject credits.</LocalizedText></p></div></div>

      {summary && <p><LocalizedText>CGPA</LocalizedText>{" "}{summary.cgpa ?? "—"} · <LocalizedText>Backlogs</LocalizedText> {summary.backlogs.length}</p>}
      {semesters.length === 0 && <p><LocalizedText>No results published yet.</LocalizedText></p>}

      {semesters.map((sem) => (
        <div key={sem.semester} className="card" style={{ padding: 0, marginBottom: 24 }}>
          <div style={{ padding: "14px 20px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <h3 style={{ margin: 0 }}><LocalizedText>Semester</LocalizedText>{" "}{sem.semester}</h3>
            <span className="badge badge-info"><LocalizedText>SGPA:</LocalizedText>{" "}{sem.sgpa}</span>
          </div>
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>{<LocalizedText>Subject</LocalizedText>}</th><th><LocalizedText>Internal</LocalizedText></th><th><LocalizedText>Assignment</LocalizedText></th><th><LocalizedText>Exam</LocalizedText></th><th><LocalizedText>Total</LocalizedText></th><th><LocalizedText>Grade</LocalizedText></th></tr></thead>
            <tbody>
              {sem.subjects.map((m) => (
                <tr key={m._id}>
                  <td>{m.subject?.subjectCode} - {m.subject?.subjectName}</td>
                  <td>{m.internal}</td>
                  <td>{m.assignment}</td>
                  <td>{m.examMarks}</td>
                  <td>{m.total}</td>
                  <td>{m.grade}</td>
                </tr>
              ))}
            </tbody>
          </table></div>
        </div>
      ))}
    </DashboardLayout>
  );
};

export default StudentResults;
