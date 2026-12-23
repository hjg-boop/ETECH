import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import MidMemo from "../../../components/academic/MidMemo";
import api, { apiErrorMessage } from "../../../services/api";

const StudentMidResults = () => {
  useLanguage();
  const [available, setAvailable] = useState(null);
  const [pick, setPick] = useState("");
  const [memo, setMemo] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/mid-results/mine/available")
      .then((r) => { setAvailable(r.data.data); if (r.data.data[0]) setPick(`${r.data.data[0].semester}|${r.data.data[0].examType}`); })
      .catch((e) => { setError(apiErrorMessage(e)); setAvailable([]); });
  }, []);

  useEffect(() => {
    if (!pick) return;
    const [semester, examType] = pick.split("|");
    setMemo(null);
    api.get("/mid-results/memo/mine", { params: { semester, examType } }).then((r) => setMemo(r.data.data)).catch((e) => setError(apiErrorMessage(e)));
  }, [pick]);

  return (
    <DashboardLayout title={translate("Mid Results")}>
      <div className="page-header"><div><h2>{<LocalizedText>Mid Results</LocalizedText>}</h2><p><LocalizedText>Your mid examination memorandum. You can print it or save it as a PDF.</LocalizedText></p></div></div>
      {error && <div className="form-error">{error}</div>}
      {available === null ? <div className="loading-state"><span className="spinner" /></div> : available.length === 0 ? (
        <div className="card card-pad"><LocalizedText>No mid results have been published for you yet.</LocalizedText></div>
      ) : (
        <>
          <div className="field" style={{ maxWidth: 300, marginBottom: 16 }}>
            <label><LocalizedText>Exam</LocalizedText></label>
            <select value={pick} onChange={(e) => setPick(e.target.value)}>
              {available.map((a) => <option key={`${a.semester}|${a.examType}`} value={`${a.semester}|${a.examType}`}>{a.examType}{" "}<LocalizedText>- Semester</LocalizedText>{" "}{a.semester}</option>)}
            </select>
          </div>
          {memo ? <MidMemo memo={memo} /> : <div className="loading-state"><span className="spinner" /></div>}
        </>
      )}
    </DashboardLayout>
  );
};

export default StudentMidResults;
