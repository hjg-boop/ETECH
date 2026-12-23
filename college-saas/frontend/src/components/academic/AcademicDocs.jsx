import React, { useEffect, useState } from "react";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";

// Download a PDF from the API (needs the login header, so not a plain link) and open it in a new tab.
export const openPdf = async (url, params, showToast) => {
  const tab = window.open("", "_blank"); // opened first so the browser doesn't treat it as a blocked popup
  try {
    const r = await api.get(url, { params, responseType: "blob" });
    const href = URL.createObjectURL(r.data);
    if (tab) tab.location.href = href; else window.location.href = href;
    setTimeout(() => URL.revokeObjectURL(href), 60000);
  } catch (e) {
    tab?.close();
    let msg = apiErrorMessage(e);
    if (e.response?.data instanceof Blob) { try { msg = JSON.parse(await e.response.data.text()).message || msg; } catch { /* keep */ } }
    showToast(msg, "error");
  }
};

// Hall ticket + semester report card for a student (their own) or a child (parent passes studentId).
const AcademicDocs = ({ studentId }) => {
  const { showToast } = useToast();
  const [o, setO] = useState(null);
  const [exam, setExam] = useState("");
  const [sem, setSem] = useState("");
  const params = studentId ? { student: studentId } : {};

  useEffect(() => {
    setO(null);
    api.get("/academic-docs/options", { params }).then((r) => { setO(r.data.data); setExam(r.data.data.examNames[0] || ""); setSem(String(r.data.data.semesters.slice(-1)[0] || "")); }).catch((e) => showToast(apiErrorMessage(e), "error"));
  }, [studentId]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!o) return <div className="loading-state"><span className="spinner" /></div>;
  return (
    <div className="grid-2">
      <div className="card card-pad">
        <h3 style={{ marginTop: 0 }}>Hall ticket</h3>
        {o.examNames.length === 0 ? <p style={{ opacity: 0.75 }}>No exam schedule has been published yet.</p> : (
          <>
            <div className="field"><label>Exam</label><select value={exam} onChange={(e) => setExam(e.target.value)}>{o.examNames.map((n) => <option key={n}>{n}</option>)}</select></div>
            <button className="btn btn-primary" onClick={() => openPdf("/academic-docs/hall-ticket", { ...params, name: exam }, showToast)}>Download hall ticket (PDF)</button>
          </>
        )}
      </div>
      <div className="card card-pad">
        <h3 style={{ marginTop: 0 }}>Report card</h3>
        {o.semesters.length === 0 ? <p style={{ opacity: 0.75 }}>No semester results have been entered yet.</p> : (
          <>
            <div className="field"><label>Semester</label><select value={sem} onChange={(e) => setSem(e.target.value)}>{o.semesters.map((s) => <option key={s} value={s}>Semester {s}</option>)}</select></div>
            <button className="btn btn-primary" onClick={() => openPdf("/academic-docs/report-card", { ...params, semester: sem }, showToast)}>Download report card (PDF)</button>
          </>
        )}
      </div>
    </div>
  );
};

export default AcademicDocs;
