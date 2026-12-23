import React, { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import api, { apiErrorMessage } from "../../services/api";
import LocalizedText, { useLanguage } from "../ui/LocalizedText";
import { tr } from "../../utils/language";

export function StudentAvatar({ name }) {
  const initials = String(name || "?").trim().split(/\s+/).slice(0, 2).map(part => part[0]).join("").toUpperCase() || "?";
  const tone = Array.from(initials).reduce((total, letter) => total + letter.charCodeAt(0), 0) % 4;
  return <span className="premium-person-avatar" data-tone={tone} aria-hidden="true">{initials}</span>;
}

const Text = LocalizedText;
const money = value => `₹${Number(value || 0).toLocaleString("en-IN")}`;
const dateLabel = value => value ? new Date(value).toLocaleDateString("en-IN") : "—";
const fields = (entries) => <dl>{entries.map(([label, value]) => <div key={label}><dt><Text>{label}</Text></dt><dd>{value ?? "—"}</dd></div>)}</dl>;

export default function StudentProfilePanel({ student, onClose, onEdit }) {
  const language = useLanguage();
  const id = student._id || student.id;
  const [tab, setTab] = useState("overview");
  const [attendance, setAttendance] = useState({ loading: true });
  const [payments, setPayments] = useState({ loading: false });
  const panel = useRef(null);
  const close = useRef(null);
  useEffect(() => {
    close.current?.focus({ preventScroll: true });
    if (window.matchMedia("(max-width:1299px)").matches) panel.current?.scrollIntoView({ block: "start" });
  }, [id]);
  useEffect(() => {
    const handler = e => { if (e.key === "Escape" && panel.current?.contains(document.activeElement)) onClose(); };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [onClose]);
  useEffect(() => {
    const controller = new AbortController();
    api.get(`/attendance/student/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(({data}) => { if (!controller.signal.aborted) setAttendance({ data: data.data }); })
      .catch(err => { if (!controller.signal.aborted) setAttendance({ error: apiErrorMessage(err) }); });
    return () => controller.abort();
  }, [id]);
  useEffect(() => {
    if (tab !== "fees") return;
    const controller = new AbortController();
    setPayments({ loading: true });
    api.get(`/fees/payments/student/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(({data}) => { if (!controller.signal.aborted) setPayments({ data: Array.isArray(data.data) ? data.data : [] }); })
      .catch(err => { if (!controller.signal.aborted) setPayments({ error: apiErrorMessage(err) }); });
    return () => controller.abort();
  }, [id, tab]);
  const subjects = attendance.data?.subjects || [];
  const status = { active: "Active", detained: "Detained", discontinued: "Discontinued", alumni: "Alumni" }[student.studentStatus] || "—";
  const attendanceView = <section className="premium-profile-section"><h4><Text>Attendance</Text></h4>
    {attendance.loading ? <p role="status"><Text>Loading...</Text></p> : attendance.error ? <p role="alert"><Text>{attendance.error}</Text></p> : !subjects.some(s => Number(s.total) > 0) ? <p><Text>No attendance recorded yet.</Text></p> : <>
      <div className="premium-profile-attendance">{attendance.data.overall}%</div><p><Text>Overall attendance</Text></p>
      <ul className="premium-subject-list">{subjects.filter(s=>Number(s.total)>0).map(s => <li key={s.subject._id || s.subject.id || s.subject.subjectCode}>
        <span>{s.subject.subjectCode} {s.subject.subjectName}</span><strong>{s.percentage}%</strong><progress aria-label={`${s.subject.subjectName} ${tr("Attendance", language)}`} max="100" value={Math.max(0, Math.min(100, Number(s.percentage)))}/>
      </li>)}</ul>
    </>}
  </section>;
  return <aside ref={panel} className="card premium-student-profile" aria-label={tr("Student Profile", language)}>
    <header className="premium-profile-header"><h3><Text>Student Profile</Text></h3><button ref={close} type="button" className="workspace-icon-button" onClick={onClose} aria-label={tr("Close", language)}>×</button></header>
    <div className="premium-profile-identity"><StudentAvatar name={student.user?.name}/><div><h4>{student.user?.name || "—"}</h4><p>{student.rollNumber} · {student.branch?.code}</p><p><Text>Year</Text> {student.year} · <Text>Section</Text> {student.section}</p><span className={`badge ${student.studentStatus === "active" ? "badge-success" : "badge-info"}`}><Text>{status}</Text></span></div></div>
    <div className="premium-profile-tabs" aria-label={tr("Student Profile", language)}>{[["overview","Overview"],["academics","Academics"],["fees","Fees"]].map(([value,label])=><button type="button" key={value} aria-pressed={tab === value} onClick={()=>setTab(value)}><Text>{label}</Text></button>)}</div>
    {tab === "overview" && <>
      <section className="premium-profile-section"><h4><Text>Basic information</Text></h4>{fields([["Email",student.user?.email],["Phone",student.user?.phone],["Parent phone",student.parentPhone],["Login status",<Text>{student.user?.status || "—"}</Text>],["Stay",<Text>{student.residence === "hosteller" ? "Hosteller" : "Day scholar"}</Text>],["Bus",<Text>{student.usesCollegeBus ? "Yes" : "No"}</Text>]])}</section>
      {student.serviceWarnings?.length > 0 && <ul className="service-warning-list" role="status">{student.serviceWarnings.map(message=><li key={message}><Text>{message}</Text></li>)}</ul>}
      {attendanceView}
      <button type="button" className="btn btn-secondary" style={{width:"100%",marginTop:12}} onClick={()=>onEdit(student)}><Text>Edit student</Text></button>
    </>}
    {tab === "academics" && <>
      <section className="premium-profile-section"><h4><Text>Academics</Text></h4>{fields([["Branch",student.branch?.name || student.branch?.code],["Admission year",student.admissionYear],["Year",student.year],["Semester",student.semester],["Section",student.section],["Academic status",<Text>{status}</Text>]])}</section>
      {attendanceView}
    </>}
    {tab === "fees" && <section className="premium-profile-section"><h4><Text>Payment History</Text></h4>
      {payments.loading ? <p role="status"><Text>Loading...</Text></p> : payments.error ? <p role="alert"><Text>{payments.error}</Text></p> : payments.data?.length ? <dl>{payments.data.slice(0,5).map(payment=><div key={payment._id || payment.id}><dt>{dateLabel(payment.createdAt)}<br/>{payment.receiptNumber}</dt><dd>{money(payment.amount)}</dd></div>)}</dl> : <p><Text>No records found.</Text></p>}
      <div className="premium-profile-actions"><Link className="btn btn-primary" to={`/admin/fees/${encodeURIComponent(id)}`}><Text>Student Fees</Text></Link></div>
    </section>}
  </aside>;
}
