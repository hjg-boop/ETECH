import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import TableActions from "../../../components/ui/TableActions";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const FacultyMarks = () => {
  useLanguage();
  const [subjects, setSubjects] = useState([]);
  const [subject, setSubject] = useState("");
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(false);
  const [savingId, setSavingId] = useState(null);
  const { showToast } = useToast();

  useEffect(() => {
    api.get("/subjects/mine").then((res) => setSubjects(res.data.data)).catch((err) => showToast(apiErrorMessage(err), "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const selectedSubject = subjects.find((s) => (s.classKey || s._id) === subject);

  const loadSheet = async (subjectId) => {
    const sel = subjects.find((s) => (s.classKey || s._id) === subjectId);
    if (!sel) return;
    setLoading(true);
    try {
      const res = await api.get("/marks/sheet", { params: { subject: sel._id, branch: sel.classBranchId || sel.branch._id, year: sel.classYear || sel.year, semester: sel.classSemester || sel.semester, ...(sel.classSection ? { section: sel.classSection } : {}) } });
      setRows(res.data.data.map((r) => ({
        student: r.student,
        internal: r.marks?.internal ?? 0,
        assignment: r.marks?.assignment ?? 0,
        lab: r.marks?.lab ?? 0,
        examMarks: r.marks?.examMarks ?? 0,
        maxMarks: r.marks?.maxMarks ?? 100,
        total: r.marks?.total ?? 0,
        grade: r.marks?.grade ?? "-",
      })));
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  const handleChange = (studentId, field, value) => {
    setRows((prev) => prev.map((r) => (r.student._id === studentId ? { ...r, [field]: value } : r)));
  };

  const saveRow = async (row) => {
    setSavingId(row.student._id);
    try {
      const res = await api.post("/marks", {
        student: row.student._id,
        subject: selectedSubject._id,
        semester: selectedSubject.semester,
        internal: row.internal, assignment: row.assignment, lab: row.lab, examMarks: row.examMarks, maxMarks: row.maxMarks,
      });
      handleChange(row.student._id, "total", res.data.data.total);
      handleChange(row.student._id, "grade", res.data.data.grade);
      showToast(`Saved for ${row.student.user?.name}`, "success");
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <DashboardLayout title={translate("Marks")}>
      <div className="page-header"><div><h2><LocalizedText>Enter Marks</LocalizedText></h2><p><LocalizedText>Internal, assignment, lab and exam marks per subject.</LocalizedText></p></div></div>

      <div className="field" style={{ maxWidth: 360, marginBottom: 20 }}>
        <label>{<LocalizedText>Subject</LocalizedText>}</label>
        <select value={subject} onChange={(e) => { setSubject(e.target.value); loadSheet(e.target.value); }}>
          <option value=""><LocalizedText>Select subject...</LocalizedText></option>
          {subjects.map((s) => <option key={s.classKey || s._id} value={s.classKey || s._id}>{s.subjectCode} - {s.subjectName} · {s.branch?.code || uiTranslate("Branch")}{" "}<LocalizedText>Year</LocalizedText>{" "}{s.classYear || s.year}{" "}<LocalizedText>Sem</LocalizedText>{" "}{s.classSemester || s.semester}{s.classSection ? " "+uiMessage("Section {0}",[s.classSection]) : uiTranslate(" All sections")}</option>)}
        </select>
      </div>

      {loading ? (
        <div className="loading-state"><span className="spinner" /></div>
      ) : rows.length > 0 ? (
        <div className="table-wrap">
          <table className="data-table">
            <thead><tr><th><LocalizedText>Roll No</LocalizedText></th><th>{<LocalizedText>Name</LocalizedText>}</th><th><LocalizedText>Internal</LocalizedText></th><th><LocalizedText>Assignment</LocalizedText></th><th><LocalizedText>Lab</LocalizedText></th><th><LocalizedText>Exam</LocalizedText></th><th><LocalizedText>Total</LocalizedText></th><th><LocalizedText>Grade</LocalizedText></th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.student._id}>
                  <td>{r.student.rollNumber}</td>
                  <td>{r.student.user?.name}</td>
                  {["internal", "assignment", "lab", "examMarks"].map((f) => (
                    <td key={f}>
                      <input type="number" min={0} style={{ width: 70 }} value={r[f]} onChange={(e) => handleChange(r.student._id, f, e.target.value)} />
                    </td>
                  ))}
                  <td>{r.total}</td>
                  <td>{r.grade}</td>
                  <td><TableActions>
                    <button
                      className={`btn btn-secondary btn-sm${savingId === r.student._id ? " is-loading" : ""}`}
                      onClick={() => saveRow(r)}
                      disabled={savingId === r.student._id}
                      aria-busy={savingId === r.student._id}
                    >
                      {savingId === r.student._id ? uiTranslate("Saving...") : uiTranslate("Save")}
                    </button>
                  </TableActions></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : subject ? (
        <p><LocalizedText>No students found for this subject and assigned class section.</LocalizedText></p>
      ) : null}
    </DashboardLayout>
  );
};

export default FacultyMarks;
