import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import TableActions from "../../../components/ui/TableActions";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import Modal from "../../../components/ui/Modal";
import MidMemo from "../../../components/academic/MidMemo";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import { useAuth } from "../../../context/AuthContext";

const EXAMS = ["Mid 1", "Mid 2"];
const label = (c) => `${c.branch.code} · Year ${c.year} · Sem ${c.semester} · Sec ${c.section}`;

// A blob response hides the server's JSON error; read it back out.
const blobError = async (err) => {
  const d = err.response?.data;
  if (d instanceof Blob) { try { return JSON.parse(await d.text()).message || "Request failed"; } catch { return "Request failed"; } }
  return apiErrorMessage(err);
};

// Used by faculty (their own classes + subjects), HOD (their department) and admin (everything).
const MidResultsManager = ({ delegated = false, navigation }) => {
  useUiLocale();
  const { showToast } = useToast();
  const { user } = useAuth();
  const base = delegated ? "/exam-cell-results" : "/mid-results";
  const canPublish = delegated || user?.role === "hod" || user?.role === "admin";
  const [review, setReview] = useState(null);
  const [publishing, setPublishing] = useState(false);
  const [classes, setClasses] = useState([]);
  const [classKey, setClassKey] = useState("");
  const [examType, setExamType] = useState("Mid 1");
  const [maxMarks, setMaxMarks] = useState("30");
  const [sheet, setSheet] = useState(null);
  const [edits, setEdits] = useState({}); // { studentId: { subjectId: "text" } }
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [file, setFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [report, setReport] = useState(null);
  const [memo, setMemo] = useState(null);

  const cls = useMemo(() => classes.find((c) => `${c.branch._id}|${c.year}|${c.semester}|${c.section}` === classKey), [classes, classKey]);
  const params = cls ? { branch: cls.branch._id, year: cls.year, semester: cls.semester, section: cls.section, examType } : null;

  useEffect(() => {
    api.get(`${base}/classes`).then((r) => { setClasses(r.data.data); if (r.data.data[0]) { const c = r.data.data[0]; setClassKey(`${c.branch._id}|${c.year}|${c.semester}|${c.section}`); } })
      .catch((e) => showToast(apiErrorMessage(e), "error"));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const loadSheet = useCallback(async () => {
    if (!params) return;
    setLoading(true);
    try {
      const r = await api.get(`${base}/sheet`, { params });
      setSheet(r.data.data);
      setEdits({});
      if (r.data.data.maxMarks) setMaxMarks(String(r.data.data.maxMarks));
    } catch (e) { setSheet(null); showToast(apiErrorMessage(e), "error"); } finally { setLoading(false); }
  }, [classKey, examType]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setReport(null); loadSheet(); }, [loadSheet]);

  const cellText = (stu, sub) => {
    if (edits[stu._id]?.[sub._id] !== undefined) return edits[stu._id][sub._id];
    const c = sheet.cells[stu._id]?.[sub._id];
    return c ? (c.absent ? "AB" : String(c.marks ?? "")) : "";
  };
  const setCell = (stu, sub, v) => setEdits((e) => ({ ...e, [stu._id]: { ...(e[stu._id] || {}), [sub._id]: v } }));
  const max = Number(maxMarks);
  const invalid = (v) => v !== "" && !/^ab$/i.test(v.trim()) && !(Number.isFinite(Number(v)) && Number(v) >= 0 && Number(v) <= max);
  const changed = Object.values(edits).reduce((n, o) => n + Object.keys(o).length, 0);
  const anyInvalid = Object.values(edits).some((o) => Object.values(o).some((v) => invalid(v)));

  const save = async () => {
    const entries = [];
    Object.entries(edits).forEach(([student, o]) => Object.entries(o).forEach(([subject, v]) => {
      const t = v.trim();
      entries.push(/^ab$/i.test(t) ? { student, subject, absent: true } : { student, subject, marks: t === "" ? null : Number(t) });
    }));
    setSaving(true);
    try {
      const r = await api.put(base, { semester: cls.semester, examType, maxMarks: max, entries });
      showToast(r.data.message, "success");
      if (r.data.data.rejected?.length) showToast(`${r.data.data.rejected.length} change(s) were not allowed`, "error");
      loadSheet();
    } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setSaving(false); }
  };

  const download = async () => {
    try {
      const r = await api.get(`${base}/template`, { params, responseType: "blob" });
      const url = URL.createObjectURL(r.data);
      const a = document.createElement("a");
      a.href = url; a.download = `${cls.branch.code}-sem${cls.semester}-${cls.section}-${examType.replace(" ", "")}-template.xlsx`; a.click();
      URL.revokeObjectURL(url);
    } catch (e) { showToast(await blobError(e), "error"); }
  };

  const upload = async () => {
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file); fd.append("semester", cls.semester); fd.append("examType", examType); fd.append("maxMarks", maxMarks);
    setUploading(true); setReport(null);
    try {
      const r = await api.post(`${base}/upload`, fd, { headers: { "Content-Type": "multipart/form-data" } });
      setReport(r.data.data);
      showToast(r.data.message, r.data.data.rejectedCount ? "error" : "success");
      setFile(null);
      loadSheet();
    } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setUploading(false); }
  };

  useEffect(() => {
    setReview(null);
    if (!cls || !canPublish || !sheet) return;
    const controller = new AbortController();
    api.get("/result-reviews/status", { params: {
      branch: cls.branch._id, year: cls.year, semester: cls.semester, section: cls.section, examType,
    }, signal: controller.signal }).then(({ data }) => setReview(data.data))
      .catch((error) => { if (!controller.signal.aborted) showToast(apiErrorMessage(error), "error"); });
    return () => controller.abort();
  }, [cls, canPublish, examType, sheet, showToast]);

  const submitForReview = async () => {
    setPublishing(true);
    try {
      const response = await api.post("/result-reviews/submit", params);
      showToast(response.data.message, "success");
      await loadSheet();
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
    finally { setPublishing(false); }
  };

  const publish = async (value) => {
    const counts = sheet.statusCounts;
    const msg = value
      ? `Publish ${counts.draft} draft result(s)?\n\nStudents will see them, and they (and their parents, if alerts are on) will be notified.`
      : "Take the published results back to draft? Students and parents will no longer see them.";
    if (!window.confirm(msg)) return;
    setPublishing(true);
    try {
      const r = await api.post(`${base}/publish`, { branch: cls.branch._id, year: cls.year, semester: cls.semester, section: cls.section, examType, publish: value });
      showToast(r.data.message, "success");
      const n = r.data.data.notified;
      if (n?.parents?.enabled && n.parents.skipped) showToast(`${n.parents.skipped} parent message(s) were not sent${n.parents.lastError ? `: ${n.parents.lastError}` : ""}`, "error");
      loadSheet();
    } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setPublishing(false); }
  };

  const openMemo = async (stu) => {
    try {
      const r = await api.get(`${base}/memo/${stu._id}`, { params: { semester: cls.semester, examType } });
      setMemo(r.data.data);
    } catch (e) { showToast(apiErrorMessage(e), "error"); }
  };

  return (
    <DashboardLayout title={delegated ? uiTranslate("Examination Cell") : uiTranslate("Mid Results")}>
      {navigation}
      <div className="page-header"><div><h2><UiText>Mid Results</UiText></h2><p><UiText>Upload mid exam marks from Excel (or type them in), and view each student's memorandum.</UiText></p></div></div>

      {classes.length === 0 ? <div className="card card-pad"><UiText>There are no classes to show yet. Classes appear once students are added</UiText>{`\u00A0`}<UiText>(and, for faculty, once you are assigned to teach them).</UiText></div> : (
        <>
          <div className="card card-pad" style={{ marginBottom: 16 }}>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-end" }}>
              <div className="field" style={{ minWidth: 240 }}><label><UiText>Class</UiText></label>
                <select value={classKey} onChange={(e) => setClassKey(e.target.value)}>{classes.map((c) => <option key={label(c)} value={`${c.branch._id}|${c.year}|${c.semester}|${c.section}`}>{label(c)}</option>)}</select></div>
              <div className="field"><label><UiText>Exam</UiText></label>
                <select value={examType} onChange={(e) => setExamType(e.target.value)}>{EXAMS.map((x) => <option key={x}>{x}</option>)}</select></div>
              <div className="field" style={{ width: 130 }}><label><UiText>Maximum marks</UiText></label>
                <input type="number" min="1" max="1000" value={maxMarks} onChange={(e) => setMaxMarks(e.target.value)} /></div>
              <button className="btn btn-secondary" onClick={download} disabled={!sheet || sheet.subjects.length === 0}><UiText>Download Excel template</UiText></button>
            </div>
            <hr style={{ margin: "14px 0", border: 0, borderTop: "1px solid var(--paper-line)" }} />
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
              <strong><UiText>Upload results:</UiText></strong>
              <input type="file" accept=".xlsx,.xls,.csv" onChange={(e) => setFile(e.target.files[0] || null)} />
              <button className="btn btn-primary" onClick={upload} disabled={!file || uploading || !(max > 0)}>{uploading ? uiTranslate("Uploading...") : uiTranslate("Upload")}</button>
              <span style={{ fontSize: 12.5, opacity: 0.75 }}><UiText>Uploading again simply updates the marks, so this is also how you correct them. Empty cells are left unchanged; type AB for absent.</UiText></span>
            </div>
          </div>

          {report && (
            <div className="card card-pad" style={{ marginBottom: 16, borderLeft: `4px solid ${report.rejectedCount ? "#d97706" : "#16a34a"}` }}>
              <strong><UiText>Saved</UiText>{" "}{report.saved}{" "}<UiText>of</UiText>{" "}{report.total}{" "}<UiText>marks.</UiText></strong>{report.rejectedCount > 0 && " "+uiMessage("{0} could not be saved:",[report.rejectedCount])}
              {report.rejectedCount > 0 && (
                <div className="table-wrap" style={{ maxHeight: 220, overflow: "auto", marginTop: 8 }}>
                  <table><thead><tr><th><UiText>Row</UiText></th><th><UiText>Roll</UiText></th><th><UiText>Subject</UiText></th><th><UiText>Problem</UiText></th></tr></thead>
                    <tbody>{report.rejected.map((x, i) => <tr key={i}><td>{x.row}</td><td>{x.roll}</td><td>{x.subject}</td><td>{x.reason}</td></tr>)}</tbody></table>
                </div>
              )}
            </div>
          )}

          {sheet && (sheet.statusCounts.draft + sheet.statusCounts.published) > 0 && (
            <div className="card card-pad" style={{ marginBottom: 16, display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", borderLeft: `4px solid ${sheet.statusCounts.draft ? "#d97706" : "#16a34a"}` }}>
              <div>
                <strong>{sheet.statusCounts.draft}{" "}<UiText>draft</UiText></strong> · <strong>{sheet.statusCounts.published}{" "}<UiText>published</UiText></strong>
                <div style={{ fontSize: 12.5, opacity: 0.75 }}>
                  {canPublish ? uiTranslate("Draft results are hidden from students and parents until you publish.") : uiTranslate("Your results stay hidden from students until your HOD or admin publishes them.")}
                </div>
              </div>
              {review && <div><strong><UiText>Leadership review ·</UiText>{" "}{review.current ? review.state.replaceAll("_", " ") : uiTranslate("resubmission required")}</strong>
                {review.note && <p>{review.note}</p>}</div>}
              {canPublish && sheet.statusCounts.draft > 0 && <button className="btn btn-secondary" disabled={publishing}
                onClick={submitForReview}><UiText>Submit for leadership review</UiText></button>}
              {canPublish && sheet.statusCounts.draft > 0 && (!review ? !delegated : review.current && review.state === "approved") && <button className="btn btn-primary" disabled={publishing} onClick={() => publish(true)}>{publishing ? uiTranslate("Publishing...") : uiTranslate("Publish results")}</button>}
              {canPublish && sheet.statusCounts.published > 0 && <button className="btn btn-secondary" disabled={publishing} onClick={() => publish(false)}><UiText>Take back to draft</UiText></button>}
            </div>
          )}

          {loading ? <div className="loading-state"><span className="spinner" /></div> : sheet && (
            sheet.subjects.length === 0 ? <div className="card card-pad"><UiText>You have no subjects to enter marks for in this class.</UiText></div> : (
              <>
                <div className="table-wrap" style={{ overflowX: "auto" }}>
                  <table>
                    <thead><tr><th><UiText>Roll no.</UiText></th><th><UiText>Name</UiText></th>{sheet.subjects.map((s) => <th key={s._id} title={s.subjectName}>{s.subjectCode}</th>)}<th /></tr></thead>
                    <tbody>
                      {sheet.students.map((stu) => (
                        <tr key={stu._id}>
                          <td>{stu.rollNumber}</td><td>{stu.name}</td>
                          {sheet.subjects.map((sub) => {
                            const v = cellText(stu, sub);
                            const c = sheet.cells[stu._id]?.[sub._id];
                            const dirty = edits[stu._id]?.[sub._id] !== undefined;
                            return (
                              <td key={sub._id}>
                                <input value={v} onChange={(e) => setCell(stu, sub, e.target.value)} aria-label={`${stu.rollNumber} ${sub.subjectCode}`}
                                  style={{ width: 62, textAlign: "center", ...(invalid(v) ? { borderColor: "#dc2626" } : dirty ? { borderColor: "#d97706" } : {}) }} />
                                {c && !dirty && <div style={{ fontSize: 11, opacity: 0.7 }}>{c.grade}{c.status === "draft" ? uiTranslate(" · draft") : ""}</div>}
                              </td>
                            );
                          })}
                          <td><TableActions><button className="btn btn-ghost btn-sm" onClick={() => openMemo(stu)}><UiText>View memo</UiText></button></TableActions></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {sheet.students.length === 0 && <div className="empty-state"><UiText>No students in this class.</UiText></div>}
                </div>
                <div style={{ marginTop: 12, display: "flex", gap: 10, alignItems: "center" }}>
                  <button className="btn btn-primary" disabled={!changed || saving || anyInvalid} onClick={save}>{saving ? uiTranslate("Saving...") : uiMessage("Save {0} change{1}",[changed || "",changed === 1 ? "" : "s"])}</button>
                  {changed > 0 && <button className="btn btn-secondary" onClick={() => setEdits({})}><UiText>Discard</UiText></button>}
                  {anyInvalid && <span style={{ color: "#dc2626", fontSize: 13 }}><UiText>Marks must be between 0 and</UiText>{" "}{max}<UiText>, or AB.</UiText></span>}
                </div>
              </>
            )
          )}
        </>
      )}

      {memo && (
        <Modal title={`${memo.student.name} - ${memo.examType}`} onClose={() => setMemo(null)} width="900px"><MidMemo memo={memo} /></Modal>
      )}
    </DashboardLayout>
  );
};

export default MidResultsManager;
