import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import TableActions from "../../../components/ui/TableActions";
import React, { useEffect, useState } from 'react';
import DashboardLayout from '../../../layouts/DashboardLayout';
import { useAuth } from '../../../context/AuthContext';
import api, { apiErrorMessage } from '../../../services/api';
import LocalizedText from '../../../components/ui/LocalizedText';

export default function AcademicProgress() {
  useUiLocale();
  const { user } = useAuth();
  const [search, setSearch] = useState('');
  const [students, setStudents] = useState([]);
  const [selected, setSelected] = useState(user.role === 'student' ? 'mine' : '');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [revision, setRevision] = useState(0);
  const [clearance, setClearance] = useState(null);
  useEffect(() => {
    if (user.role === 'student') return;
    const controller = new AbortController();
    api.get('/marks/progress-students', { params: { search }, signal: controller.signal })
      .then(r => setStudents(r.data.data)).catch(e => { if (!controller.signal.aborted) setError(apiErrorMessage(e)); });
    return () => controller.abort();
  }, [search, user.role]);
  useEffect(() => {
    if (!selected) return;
    const controller = new AbortController();
    setLoading(true); setResult(null); setError('');
    api.get('/marks/progress/' + selected, { signal: controller.signal }).then(r => setResult(r.data.data))
      .catch(e => { if (!controller.signal.aborted) setError(apiErrorMessage(e)); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [selected, revision]);
  return <DashboardLayout title={uiTranslate("Academic progress")}>
    <h2><LocalizedText>Academic progress</LocalizedText></h2>
    {user.role !== 'student' && <div className="form-row">
      <label><LocalizedText>Search students</LocalizedText><input value={search} onChange={e => setSearch(e.target.value)} /></label>
      <label><LocalizedText>Student</LocalizedText><select value={selected} onChange={e => setSelected(e.target.value)}>
        <option value="">—</option>{students.map(s => <option key={s.id} value={s.id}>{s.branch.programType} · {s.rollNumber} · {s.user.name}</option>)}
      </select></label>
    </div>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {loading && <p role="status"><LocalizedText>Loading results</LocalizedText></p>}
    {result && <>
      <div className="card card-pad"><strong>{result.programType}</strong>
        <p><UiText>CGPA</UiText>{" "}{result.cgpa ?? '—'} · <LocalizedText>Percentage</LocalizedText> {result.percentage ?? '—'}%</p>
        <p><LocalizedText>Backlogs</LocalizedText> {result.backlogs.length} · <LocalizedText>{result.eligible ? uiTranslate('Eligible under backlog policy') : uiTranslate('Eligibility requirements pending')}</LocalizedText></p>
      </div>
      {!result.semesters.length && <p><LocalizedText>No results published yet.</LocalizedText></p>}
      {result.semesters.map(term => <section key={term.semester} className="card card-pad">
        <h3><LocalizedText>Term</LocalizedText> {term.semester}{" "}<UiText>· SGPA</UiText>{" "}{term.sgpa}</h3>
        <div className="table-wrap"><table><thead><tr><th><LocalizedText>Subject</LocalizedText></th><th><LocalizedText>Total</LocalizedText></th><th><LocalizedText>Grade</LocalizedText></th><th><LocalizedText>Status</LocalizedText></th><th><LocalizedText>Actions</LocalizedText></th></tr></thead>
          <tbody>{term.subjects.map(m => <tr key={m.id}><td>{m.subject.subjectCode} · {m.subject.subjectName}</td><td>{m.total}/{m.maxMarks}</td><td>{m.grade}</td><td><LocalizedText>{m.passed ? uiTranslate('Passed') : uiTranslate('Backlog')}</LocalizedText></td><td><TableActions>{user.role === 'admin' && !m.passed && <button className="btn" onClick={() => setClearance({ ...m, reason: '', revisedTotal: m.total })}><LocalizedText>Record clearance</LocalizedText></button>}</TableActions></td></tr>)}</tbody>
        </table></div>
      </section>)}
    </>}
    {clearance && <form className="card card-pad" onSubmit={async e => {
      e.preventDefault(); setError('');
      try {
        await api.post('/marks/backlogs/' + clearance.id + '/republish', { total: Number(clearance.revisedTotal), reason: clearance.reason, publishedAt: clearance.publishedAt });
        setClearance(null); setRevision(r => r + 1);
      } catch (err) { setError(apiErrorMessage(err)); }
    }}><h3><LocalizedText>Record clearance</LocalizedText></h3>
      <label><LocalizedText>Revised total</LocalizedText><input required type="number" min="0" max={clearance.maxMarks} value={clearance.revisedTotal} onChange={e => setClearance({ ...clearance, revisedTotal: e.target.value })} /></label>
      <label><LocalizedText>Reason</LocalizedText><textarea required minLength="5" maxLength="500" value={clearance.reason} onChange={e => setClearance({ ...clearance, reason: e.target.value })} /></label>
      <button className="btn btn-primary"><LocalizedText>Republish result</LocalizedText></button><button className="btn" type="button" onClick={() => setClearance(null)}><LocalizedText>Cancel</LocalizedText></button>
    </form>}
  </DashboardLayout>;
}
