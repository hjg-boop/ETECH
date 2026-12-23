import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import DataTable from "../../../components/ui/DataTable";
import Modal from "../../../components/ui/Modal";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const emptyQuestion = () => ({ text: "", type: "mcq", options: ["", "", "", ""], correctOption: 0, marks: 1 });
const emptyForm = { title: "", subject: "", branch: "", year: 1, semester: 1, durationMinutes: 30, startTime: "", endTime: "", questions: [emptyQuestion()] };

const FacultyOnlineExams = () => {
  useLanguage();
  const [exams, setExams] = useState([]);
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState(emptyForm);
  const [analytics, setAnalytics] = useState(null);
  const { showToast } = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get("/online-exams");
      setExams(res.data.data);
    } catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setLoading(false); }
  };

  useEffect(() => {
    load();
    api.get("/subjects/mine").then((res) => setSubjects(res.data.data)).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const onSubjectChange = (id) => {
    const s = subjects.find((x) => (x.classKey || x._id) === id);
    setForm({ ...form, subject: s?._id || "", branch: s?.classBranchId || s?.branch?._id || "", year: s?.classYear || s?.year || 1, semester: s?.classSemester || s?.semester || 1 });
  };

  const updateQuestion = (i, field, value) => {
    const questions = [...form.questions];
    questions[i] = { ...questions[i], [field]: value };
    setForm({ ...form, questions });
  };
  const updateOption = (qi, oi, value) => {
    const questions = [...form.questions];
    const options = [...questions[qi].options];
    options[oi] = value;
    questions[qi] = { ...questions[qi], options };
    setForm({ ...form, questions });
  };
  const addQuestion = () => setForm({ ...form, questions: [...form.questions, emptyQuestion()] });
  const removeQuestion = (i) => setForm({ ...form, questions: form.questions.filter((_, idx) => idx !== i) });

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      await api.post("/online-exams", form);
      showToast("Online exam created", "success");
      setShowForm(false);
      setForm(emptyForm);
      load();
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
  };

  const handleDelete = async (id) => {
    try {
      await api.delete(`/online-exams/${id}`);
      showToast("Deleted", "success");
      load();
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
  };

  const viewAnalytics = async (id) => {
    try {
      const res = await api.get(`/online-exams/${id}/analytics`);
      setAnalytics(res.data.data);
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
  };

  const columns = [
    { key: "title", label: "Title" },
    { key: "subject", label: "Subject", render: (r) => r.subject?.subjectCode },
    { key: "startTime", label: "Starts", render: (r) => new Date(r.startTime).toLocaleString() },
    { key: "endTime", label: "Ends", render: (r) => new Date(r.endTime).toLocaleString() },
    { key: "actions", label: "Actions", render: (r) => (
      <div style={{ display: "flex", gap: 8 }}>
        <button className="btn btn-secondary btn-sm" onClick={() => viewAnalytics(r._id)}>{<LocalizedText>Results</LocalizedText>}</button>
        <button className="btn btn-danger btn-sm" onClick={() => handleDelete(r._id)}>{<LocalizedText>Delete</LocalizedText>}</button>
      </div>
    ) },
  ];

  return (
    <DashboardLayout title={translate("Online Exams")}>
      <div className="page-header">
        <div><h2><LocalizedText>Online Exams</LocalizedText></h2><p><LocalizedText>Objective (MCQ) questions are auto-graded on submission.</LocalizedText></p></div>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}><LocalizedText>+ Create exam</LocalizedText></button>
      </div>
      <DataTable columns={columns} rows={exams} loading={loading} />

      {showForm && (
        <Modal title={translate("Create online exam")} onClose={() => setShowForm(false)} width="640px">
          <form onSubmit={handleSubmit}>
            <div className="field"><label><LocalizedText>Title *</LocalizedText></label><input required value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></div>
            <div className="field">
              <label><LocalizedText>Subject *</LocalizedText></label>
              <select required value={form.subject} onChange={(e) => onSubjectChange(e.target.value)}>
                <option value=""><LocalizedText>Select...</LocalizedText></option>{subjects.map((s) => <option key={s.classKey || s._id} value={s.classKey || s._id}>{s.subjectCode} · {s.branch?.code || uiTranslate("Branch")}{" "}<LocalizedText>Year</LocalizedText>{" "}{s.classYear || s.year}{" "}<LocalizedText>Sem</LocalizedText>{" "}{s.classSemester || s.semester}{s.classSection ? " "+uiMessage("Section {0}",[s.classSection]) : ""}</option>)}
              </select>
            </div>
            <div className="field" style={{ display: "flex", gap: 10 }}>
              <div style={{ flex: 1 }}><label><LocalizedText>Duration (min)</LocalizedText></label><input type="number" value={form.durationMinutes} onChange={(e) => setForm({ ...form, durationMinutes: e.target.value })} /></div>
              <div style={{ flex: 1 }}><label><LocalizedText>Start</LocalizedText></label><input type="datetime-local" required value={form.startTime} onChange={(e) => setForm({ ...form, startTime: e.target.value })} /></div>
              <div style={{ flex: 1 }}><label><LocalizedText>End</LocalizedText></label><input type="datetime-local" required value={form.endTime} onChange={(e) => setForm({ ...form, endTime: e.target.value })} /></div>
            </div>

            <h4><LocalizedText>Questions</LocalizedText></h4>
            {form.questions.map((q, i) => (
              <div key={i} className="card" style={{ padding: 12, marginBottom: 10 }}>
                <div className="field"><label><LocalizedText>Question</LocalizedText>{" "}{i + 1}</label><input required value={q.text} onChange={(e) => updateQuestion(i, "text", e.target.value)} /></div>
                {q.options.map((opt, oi) => (
                  <div key={oi} style={{ display: "flex", gap: 8, alignItems: "center", marginBottom: 4 }}>
                    <input type="radio" name={`correct-${i}`} checked={q.correctOption === oi} onChange={() => updateQuestion(i, "correctOption", oi)} />
                    <input placeholder={uiMessage("Option {0}",[oi + 1])} value={opt} onChange={(e) => updateOption(i, oi, e.target.value)} style={{ flex: 1 }} />
                  </div>
                ))}
                <div style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 6 }}>
                  <label style={{ margin: 0 }}><LocalizedText>Marks</LocalizedText></label>
                  <input type="number" style={{ width: 70 }} value={q.marks} onChange={(e) => updateQuestion(i, "marks", e.target.value)} />
                  {form.questions.length > 1 && <button type="button" className="btn btn-ghost btn-sm" onClick={() => removeQuestion(i)}><LocalizedText>Remove question</LocalizedText></button>}
                </div>
              </div>
            ))}
            <button type="button" className="btn btn-secondary btn-sm" onClick={addQuestion} style={{ marginBottom: 16 }}><LocalizedText>+ Add question</LocalizedText></button>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>{<LocalizedText>Cancel</LocalizedText>}</button>
              <button type="submit" className="btn btn-primary"><LocalizedText>Create Exam</LocalizedText></button>
            </div>
          </form>
        </Modal>
      )}

      {analytics && (
        <Modal title={translate("Results")} onClose={() => setAnalytics(null)} width="520px">
          <p><LocalizedText>Average score:</LocalizedText>{" "}{analytics.avgScore?.toFixed(1)}</p>
          <div className="table-wrap"><table className="data-table">
            <thead><tr><th>{<LocalizedText>Student</LocalizedText>}</th><th><LocalizedText>Score</LocalizedText></th></tr></thead>
            <tbody>
              {analytics.submissions.map((s) => (
                <tr key={s._id}><td>{s.student?.user?.name} ({s.student?.rollNumber})</td><td>{s.score}/{s.maxScore}</td></tr>
              ))}
            </tbody>
          </table></div>
        </Modal>
      )}
    </DashboardLayout>
  );
};

export default FacultyOnlineExams;
