import React, { useEffect, useMemo, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { openPdf } from "../../../components/academic/AcademicDocs";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const label = (c) => `${c.branch.code} · Year ${c.year} · Sem ${c.semester} · Sec ${c.section}`;
const key = (c) => `${c.branch._id}|${c.year}|${c.semester}|${c.section}`;

// Admin / HOD: print every hall ticket of a class in one PDF (one page per student).
const HallTicketsManager = () => {
  const { showToast } = useToast();
  const [classes, setClasses] = useState([]);
  const [k, setK] = useState("");
  const [names, setNames] = useState([]);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const cls = useMemo(() => classes.find((c) => key(c) === k), [classes, k]);

  useEffect(() => { api.get("/mid-results/classes").then((r) => { setClasses(r.data.data); if (r.data.data[0]) setK(key(r.data.data[0])); }).catch((e) => showToast(apiErrorMessage(e), "error")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!cls) return;
    api.get("/academic-docs/exam-names", { params: { branch: cls.branch._id, year: cls.year, semester: cls.semester } }).then((r) => { setNames(r.data.data); setName(r.data.data[0] || ""); }).catch(() => setNames([]));
  }, [k]); // eslint-disable-line react-hooks/exhaustive-deps

  const print = async () => { setBusy(true); await openPdf("/academic-docs/hall-tickets", { branch: cls.branch._id, year: cls.year, semester: cls.semester, section: cls.section, name }, showToast); setBusy(false); };

  return (
    <DashboardLayout title="Hall Tickets">
      <div className="page-header"><div><h2>Hall Tickets</h2><p>Print all hall tickets for a class in one file. The schedule comes from the Exams you have created.</p></div></div>
      {classes.length === 0 ? <div className="card card-pad">No classes yet.</div> : (
        <div className="card card-pad" style={{ maxWidth: 560 }}>
          <div className="field"><label>Class</label><select value={k} onChange={(e) => setK(e.target.value)}>{classes.map((c) => <option key={key(c)} value={key(c)}>{label(c)}</option>)}</select></div>
          <div className="field"><label>Exam</label>
            {names.length ? <select value={name} onChange={(e) => setName(e.target.value)}>{names.map((n) => <option key={n}>{n}</option>)}</select> : <div style={{ opacity: 0.75 }}>No exams are scheduled for this class yet. Add them under Exams first.</div>}
          </div>
          <button className="btn btn-primary" onClick={print} disabled={!name || busy}>{busy ? "Preparing..." : "Download hall tickets (PDF)"}</button>
        </div>
      )}
    </DashboardLayout>
  );
};

export default HallTicketsManager;
