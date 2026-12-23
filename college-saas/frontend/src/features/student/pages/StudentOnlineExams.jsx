import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import Modal from "../../../components/ui/Modal";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const StudentOnlineExams = () => {
  useLanguage();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(null);
  const [answers, setAnswers] = useState({});
  const { showToast } = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get("/online-exams/available");
      setExams(res.data.data);
    } catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!active) return undefined;
    let lastHiddenAt = 0;
    const record = (eventType) => api.post(`/online-exams/${active._id}/session-event`, { eventType }).catch(() => {});
    const onVisibility = () => {
      if (document.visibilityState === "hidden" && Date.now() - lastHiddenAt > 5000) {
        lastHiddenAt = Date.now(); record("visibility_hidden");
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [active]);

  const openExam = (exam) => { setActive(exam); setAnswers({}); };

  const submit = async () => {
    try {
      const payload = Object.entries(answers).map(([question, selectedOption]) => ({ question, selectedOption }));
      const res = await api.post(`/online-exams/${active._id}/submit`, { answers: payload });
      showToast(`Submitted. Score: ${res.data.data.score}/${res.data.data.maxScore}`, "success");
      setActive(null);
      load();
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
  };

  if (loading) return <DashboardLayout title={translate("Online Exams")}><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  return (
    <DashboardLayout title={translate("Online Exams")}>
      <div className="page-header"><div><h2><LocalizedText>Online Exams</LocalizedText></h2></div></div>

      {exams.length === 0 ? <p><LocalizedText>No online exams available right now.</LocalizedText></p> : (
        <div style={{ display: "grid", gap: 12 }}>
          {exams.map((e) => (
            <div key={e._id} className="card" style={{ padding: 16, display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <strong>{e.title}</strong>
                <div style={{ fontSize: 13, color: "var(--grey-700)" }}>
                  {e.subject?.subjectCode}{" "}<LocalizedText>- Ends</LocalizedText>{" "}{new Date(e.endTime).toLocaleString()} - {e.durationMinutes}{" "}<LocalizedText>min</LocalizedText>{" "}</div>
              </div>
              {e.mySubmission ? (
                <span className="badge badge-success"><LocalizedText>Score:</LocalizedText>{" "}{e.mySubmission.score}/{e.mySubmission.maxScore}</span>
              ) : (
                <button className="btn btn-primary btn-sm" onClick={() => openExam(e)}><LocalizedText>Start</LocalizedText></button>
              )}
            </div>
          ))}
        </div>
      )}

      {active && (
        <Modal title={active.title} onClose={() => setActive(null)} width="600px">
          <div role="note" style={{ padding: 10, marginBottom: 12, borderRadius: 8, background: "#eef6ff", color: "#244c78", fontSize: 13 }}>{" "}<LocalizedText>Exam integrity notice: leaving this tab may be recorded for instructor review. This is only a browser event, not proof of misconduct. No camera, microphone, face recognition or biometric data is used.</LocalizedText>{" "}</div>
          {active.questions.map((q, i) => (
            <div key={q._id} className="field">
              <label>{i + 1}. {q.text}</label>
              {q.options?.map((opt, oi) => (
                <div key={oi} style={{ display: "flex", gap: 8, alignItems: "center" }}>
                  <input type="radio" name={q._id} checked={answers[q._id] === oi} onChange={() => setAnswers({ ...answers, [q._id]: oi })} />
                  <span>{opt}</span>
                </div>
              ))}
            </div>
          ))}
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
            <button className="btn btn-ghost" onClick={() => setActive(null)}>{<LocalizedText>Cancel</LocalizedText>}</button>
            <button className="btn btn-primary" onClick={submit}><LocalizedText>Submit</LocalizedText></button>
          </div>
        </Modal>
      )}
    </DashboardLayout>
  );
};

export default StudentOnlineExams;
