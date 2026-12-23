import React, { useCallback, useEffect, useMemo, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";

const Metric = ({ label, value, detail, tone = "teal" }) => (
  <div className="card card-pad" style={{ flex: "1 1 170px", borderTop: `3px solid ${tone === "amber" ? "#d58a24" : tone === "rose" ? "#c95353" : "#159988"}` }}>
    <div style={{ fontSize: 13, opacity: .72 }}>{label}</div>
    <div style={{ fontSize: 28, fontWeight: 750, margin: "4px 0" }}>{value}</div>
    <div style={{ fontSize: 12, opacity: .65 }}>{detail}</div>
  </div>
);

const StudentSuccessRadar = () => {
  const [attendanceThreshold, setAttendanceThreshold] = useState(75);
  const [marksThreshold, setMarksThreshold] = useState(50);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await api.get("/insights/student-success", { params: { attendanceThreshold, marksThreshold } });
      setData(response.data.data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [attendanceThreshold, marksThreshold]);

  useEffect(() => { load(); }, [load]);

  const exportCsv = () => {
    if (!data?.students?.length) return;
    const headers = ["Roll number", "Student", "Email", "Phone", "Branch", "Year", "Semester", "Section", "Attendance %", "Published marks %", "Signals"];
    const quote = (value) => `"${String(value ?? "").replaceAll('"', '""')}"`;
    const lines = [headers, ...data.students.map((s) => [s.rollNumber, s.name, s.email, s.phone, s.branch, s.year, s.semester, s.section,
      s.attendancePercent ?? "No attendance recorded", s.averageMarks ?? "No published marks", s.reasons.join("; ")])]
      .map((row) => row.map(quote).join(","));
    const url = URL.createObjectURL(new Blob([`\uFEFF${lines.join("\r\n")}`], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "student-success-follow-up.csv";
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const guidance = useMemo(() => {
    if (!data) return "";
    if (!data.studentsNeedingSupport) return "No students currently fall below these thresholds. Review again after the next attendance and marks update.";
    return "Use this as a follow-up queue: check in with the student, review the underlying attendance or assessment records, and involve their assigned mentor where appropriate.";
  }, [data]);

  return (
    <DashboardLayout title="Student Success Radar">
      <div className="page-header" style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, flexWrap: "wrap" }}>
        <div><h2>Student Success Radar</h2><p>Spot attendance and academic signals early so staff can reach students before they fall further behind.</p></div>
        <button className="btn btn-secondary" type="button" onClick={exportCsv} disabled={!data?.students?.length}>Download follow-up list</button>
      </div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", alignItems: "end", gap: 14, flexWrap: "wrap" }}>
          <div className="field" style={{ margin: 0, minWidth: 180 }}><label htmlFor="radar-attendance">Attendance alert below (%)</label>
            <input id="radar-attendance" type="number" min="0" max="100" value={attendanceThreshold} onChange={(e) => setAttendanceThreshold(Math.max(0, Math.min(100, Number(e.target.value))))} />
          </div>
          <div className="field" style={{ margin: 0, minWidth: 180 }}><label htmlFor="radar-marks">Published marks alert below (%)</label>
            <input id="radar-marks" type="number" min="0" max="100" value={marksThreshold} onChange={(e) => setMarksThreshold(Math.max(0, Math.min(100, Number(e.target.value))))} />
          </div>
          <button className="btn btn-primary" type="button" onClick={load} disabled={loading}>{loading ? "Refreshing…" : "Refresh radar"}</button>
          <span style={{ fontSize: 12, opacity: .65, flex: "1 1 220px" }}>Rules-based indicators from recorded attendance and published marks. No unpublished marks are included.</span>
        </div>
      </div>

      {error && <div className="form-error" role="alert">{error}</div>}
      {loading && !data ? <div className="loading-state"><span className="spinner" /></div> : data && <>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
          <Metric label="Active students in scope" value={data.activeStudents} detail="College-wide or your department" />
          <Metric label="Follow-up recommended" value={data.studentsNeedingSupport} detail="At least one signal" tone="amber" />
          <Metric label="Multiple signals" value={data.multipleSignals} detail="Attendance and marks" tone="rose" />
          <Metric label="Attendance signal" value={data.attendanceOnly} detail="Low attendance only" />
          <Metric label="Academic signal" value={data.academicsOnly} detail="Low published marks only" />
        </div>
        <div className="card card-pad" style={{ marginBottom: 16 }}><strong>Suggested next step</strong><p style={{ margin: "6px 0 0", opacity: .78 }}>{guidance}</p></div>
        <div className="card" style={{ overflowX: "auto" }}>
          <table className="data-table" style={{ minWidth: 860, width: "100%" }}>
            <thead><tr><th>Student</th><th>Class</th><th>Attendance</th><th>Published marks</th><th>Signals to review</th><th>Contact</th></tr></thead>
            <tbody>
              {data.students.map((student) => <tr key={student.id}>
                <td><strong>{student.name}</strong><div style={{ fontSize: 12, opacity: .66 }}>{student.rollNumber}</div></td>
                <td>{student.branchCode} · Year {student.year}<div style={{ fontSize: 12, opacity: .66 }}>Sem {student.semester} · Section {student.section}</div></td>
                <td>{student.attendancePercent === null ? <span style={{ opacity: .6 }}>No data</span> : <><strong>{student.attendancePercent}%</strong><div style={{ fontSize: 12, opacity: .66 }}>{student.presentClasses}/{student.markedClasses} classes</div></>}</td>
                <td>{student.averageMarks === null ? <span style={{ opacity: .6 }}>No published marks</span> : <><strong>{student.averageMarks}%</strong><div style={{ fontSize: 12, opacity: .66 }}>{student.publishedSubjects} subject(s)</div></>}</td>
                <td>{student.reasons.map((reason) => <span key={reason} style={{ display: "inline-block", margin: "2px 4px 2px 0", padding: "4px 8px", borderRadius: 999, background: "rgba(213,138,36,.13)", color: "var(--ink, #18243a)", fontSize: 12 }}>{reason}</span>)}</td>
                <td>{student.email ? <a href={`mailto:${encodeURIComponent(student.email)}?subject=${encodeURIComponent("Student support check-in")}`}>Email</a> : student.phone || "—"}</td>
              </tr>)}
              {!data.students.length && <tr><td colSpan="6" style={{ textAlign: "center", padding: 28, opacity: .7 }}>No students meet the selected alert rules.</td></tr>}
            </tbody>
          </table>
        </div>
        <p style={{ fontSize: 12, opacity: .62, marginTop: 10 }}>This report is a staff support aid, not a diagnosis or automated student decision. Data is limited to your college or assigned department.</p>
      </>}
    </DashboardLayout>
  );
};

export default StudentSuccessRadar;
