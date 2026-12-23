import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import DailyAttendance from "../../../components/attendance/DailyAttendance";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import "../../../styles/student-promotion.css";
import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import MidMemo from "../../../components/academic/MidMemo";
import BusMap from "../../../components/campus/BusMap";
import PayOnline from "../../../components/billing/PayOnline";
import AcademicDocs from "../../../components/academic/AcademicDocs";
import api, { apiErrorMessage } from "../../../services/api";

const TABS = ["Overview", "Attendance", "Mid Results", "Fees", "Documents", "Bus", "Requests", "Meetings", "Hostel"];
const inr = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

const Stat = ({ label, value, tone }) => (
  <div className="card card-pad" style={{ flex: "1 1 160px", borderTop: `4px solid ${tone || "var(--brass)"}` }}>
    <div style={{ fontSize: 13, opacity: 0.7 }}><LocalizedText>{label}</LocalizedText></div>
    <div style={{ fontSize: 26, fontWeight: 700 }}>{value}</div>
  </div>
);

const ParentPortal = () => {
  useLanguage();
  const [kids, setKids] = useState(null);
  const [kid, setKid] = useState("");
  const [tab, setTab] = useState(0);
  const [ov, setOv] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    api.get("/parent/children").then((r) => { setKids(r.data.data); if (r.data.data[0]) setKid(r.data.data[0]._id); }).catch((e) => { setError(apiErrorMessage(e)); setKids([]); });
  }, []);
  useEffect(() => {
    if (!kid) return;
    let active=true;
    setOv(null); setTab(0);setError("");
    const refresh=()=>api.get(`/parent/children/${kid}/overview`).then(r=>{if(active)setOv(r.data.data);}).catch(e=>{if(active)setError(apiErrorMessage(e));});
    refresh();
    const timer=setInterval(()=>{if(!document.hidden)refresh();},60000);
    window.addEventListener("focus",refresh);
    return ()=>{active=false;clearInterval(timer);window.removeEventListener("focus",refresh);};
  }, [kid]);
  const visibleOverview = ov?.student?._id === kid ? ov : null;
  useEffect(()=>{if((tab===5&&!visibleOverview?.busEnabled)||(tab===8&&!visibleOverview?.hostelEnabled))setTab(0);},[tab,visibleOverview]);

  return (
    <DashboardLayout title={translate("My Children")}>
      <div className="page-header"><div><h2>{<LocalizedText>My Children</LocalizedText>}</h2><p><LocalizedText>Follow your child's attendance, results, fees and bus.</LocalizedText></p></div></div>
      {error && <div className="form-error">{error}</div>}
      {kids === null ? <div className="loading-state"><span className="spinner" /></div> : kids.length === 0 ? (
        <div className="card card-pad"><LocalizedText>No student is linked to your account yet. Please contact the college.</LocalizedText></div>
      ) : (
        <>
          {kids.length > 1 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
              {kids.map((k) => <button key={k._id} className={`btn btn-sm ${kid === k._id ? "btn-primary" : "btn-secondary"}`} onClick={() => setKid(k._id)}>{k.name}</button>)}
            </div>
          )}
          {visibleOverview && (
            <div className="card card-pad" style={{ marginBottom: 14, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
              {ov.student.photo ? <img src={ov.student.photo} alt="" style={{ width: 64, height: 64, borderRadius: "50%", objectFit: "cover" }} /> : <div aria-hidden="true" style={{ width: 64, height: 64, borderRadius: "50%", background: "var(--ink)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, fontWeight: 700 }}>{(ov.student.name || "?")[0]}</div>}
              <div><h3 style={{ margin: 0 }}>{ov.student.name}</h3><div style={{ opacity: 0.75, fontSize: 14 }}>{ov.student.rollNumber} · {ov.student.branch}{" "}<LocalizedText>· Year</LocalizedText>{" "}{ov.student.year}{" "}<LocalizedText>· Sem</LocalizedText>{" "}{ov.student.semester}{" "}<LocalizedText>· Sec</LocalizedText>{" "}{ov.student.section}</div></div>
            </div>
          )}
          {visibleOverview?.promotion && <div className="promotion-feedback promotion-success">
            <strong><LocalizedText>Moved to Year</LocalizedText>{" "}{ov.promotion.toYear}<LocalizedText>, Semester</LocalizedText>{" "}{ov.promotion.toSemester}</strong>
            <div><LocalizedText>From Year</LocalizedText>{" "}{ov.promotion.fromYear}<LocalizedText>, Semester</LocalizedText>{" "}{ov.promotion.fromSemester}{" "}<LocalizedText>· Academic year</LocalizedText>{" "}{ov.promotion.academicYear}</div>
          </div>}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }} role="tablist">
            {TABS.filter(t => (t !== "Bus" || visibleOverview?.busEnabled) && (t !== "Hostel" || visibleOverview?.hostelEnabled)).map((t) => { const i = TABS.indexOf(t); return <button key={t} role="tab" aria-selected={tab === i} className={`btn btn-sm ${tab === i ? "btn-primary" : "btn-secondary"}`} onClick={() => setTab(i)}><LocalizedText>{t}</LocalizedText></button>; })}
          </div>
          {!visibleOverview ? <div className="loading-state"><span className="spinner" /></div> : (
            <>
              {tab === 0 && (
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <Stat label={uiTranslate("Attendance")} value={`${ov.attendance}%`} tone={ov.attendance < 75 ? "#dc2626" : "#16a34a"} />
                  <Stat label={uiTranslate("Fee due")} value={inr(ov.feeDue)} tone={ov.feeDue > 0 ? "#d97706" : "#16a34a"} />
                  <Stat label={uiTranslate("Mid results published")} value={ov.midExams.length} />
                </div>
              )}
              {tab === 1 && <Attendance kid={kid} />}
              {tab === 2 && <MidResults kid={kid} exams={ov.midExams} />}
              {tab === 3 && <Fees kid={kid} />}
              {tab === 4 && <AcademicDocs studentId={kid} />}
              {tab === 5 && visibleOverview?.busEnabled && <Bus key={kid} kid={kid} />}
              {tab === 6 && <StudentRequests kid={kid} />}
              {tab === 7 && <ParentMeetings kid={kid} />}
              {tab === 8 && visibleOverview?.hostelEnabled && <ChildHostel key={kid} kid={kid} />}
            </>
          )}
        </>
      )}
    </DashboardLayout>
  );
};

const useGet = (url) => {
  const [d, setD] = useState(null);
  const [err, setErr] = useState("");
  useEffect(() => { setD(null); api.get(url).then((r) => setD(r.data.data)).catch((e) => setErr(apiErrorMessage(e))); }, [url]);
  return [d, err];
};

const Attendance = ({ kid }) => {
  useLanguage();
  const [d, err] = useGet(`/parent/children/${kid}/attendance`);
  if (err) return <div className="form-error">{err}</div>;
  if (!d) return <div className="loading-state"><span className="spinner" /></div>;
  return (
    <><div className="table-wrap">
      <table><thead><tr><th>{<LocalizedText>Subject</LocalizedText>}</th><th><LocalizedText>Present / Total</LocalizedText></th><th>%</th></tr></thead>
        <tbody>{d.subjects.map((s) => <tr key={s.subject._id}><td>{s.subject.subjectName}</td><td>{s.present} / {s.total}</td><td style={{ color: s.percentage < 75 ? "#dc2626" : undefined, fontWeight: 600 }}>{s.percentage}%</td></tr>)}</tbody></table>
      {d.subjects.length === 0 && <div className="empty-state"><LocalizedText>No attendance has been marked yet.</LocalizedText></div>}
    </div><DailyAttendance days={d.days} openingBalances={d.openingBalances}/></>
  );
};

const MidResults = ({ kid, exams }) => {
  useLanguage();
  const [pick, setPick] = useState(exams[0] ? `${exams[0].semester}|${exams[0].examType}` : "");
  const [memo, setMemo] = useState(null);
  useEffect(() => {
    if (!pick) return;
    const [semester, examType] = pick.split("|");
    setMemo(null);
    api.get(`/parent/children/${kid}/mid-results`, { params: { semester, examType } }).then((r) => setMemo(r.data.data)).catch(() => {});
  }, [kid, pick]);
  if (!exams.length) return <div className="card card-pad"><LocalizedText>No mid results have been published yet.</LocalizedText></div>;
  return (
    <>
      <div className="field" style={{ maxWidth: 300, marginBottom: 14 }}>
        <label><LocalizedText>Exam</LocalizedText></label>
        <select value={pick} onChange={(e) => setPick(e.target.value)}>{exams.map((x) => <option key={`${x.semester}|${x.examType}`} value={`${x.semester}|${x.examType}`}>{x.examType}{" "}<LocalizedText>- Semester</LocalizedText>{" "}{x.semester}</option>)}</select>
      </div>
      {memo ? <MidMemo memo={memo} /> : <div className="loading-state"><span className="spinner" /></div>}
    </>
  );
};

const Fees = ({ kid }) => {
  useLanguage();
  const [tick, setTick] = useState(0);
  const [d, err] = useGet(`/parent/children/${kid}/fees?t=${tick}`);
  if (err) return <div className="form-error">{err}</div>;
  if (!d) return <div className="loading-state"><span className="spinner" /></div>;
  return (
    <>
      <PayOnline studentId={kid} onPaid={() => setTick((t) => t + 1)} />
      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <strong><LocalizedText>Total due:</LocalizedText>{" "}{inr(d.due)}</strong>
        {d.scholarshipPending > 0 && <div style={{ marginTop: 6, color: "#a16207" }}><LocalizedText>Government scholarship pending:</LocalizedText>{" "}{inr(d.scholarshipPending)}</div>}
        <div style={{ fontSize: 13, opacity: 0.75 }}><LocalizedText>Fees can be paid online above (if your college has enabled it) or at the college accounts office.</LocalizedText>{" "}<Link to="/fee-details"><LocalizedText>See the fee structure</LocalizedText></Link>.</div>
      </div>
      {d.accounts.map((a) => (
        <div className="table-wrap" key={a._id} style={{ marginBottom: 14 }}>
          {a.scholarships?.length > 0 && <div style={{ padding: 12 }}><strong>{<LocalizedText>Scholarship tracking</LocalizedText>}</strong>{a.scholarships.map((s) => <div key={s._id}>{s.schemeName}<LocalizedText>: awarded</LocalizedText>{" "}{inr(s.awardedAmount)}<LocalizedText>, received</LocalizedText>{" "}{inr(s.receivedAmount)}<LocalizedText>, pending</LocalizedText>{" "}{inr(s.pendingAmount)}</div>)}</div>}
          {a.installments?.length>0&&<div className="card"><strong>{<LocalizedText>Installments</LocalizedText>}</strong>{a.installments.map(i=><p key={i._id}><LocalizedText>Due</LocalizedText>{" "}{new Date(i.dueDate).toLocaleDateString()} · {inr(i.amount)}{" "}<LocalizedText>· Paid</LocalizedText>{" "}{inr(i.paidAmount)}{" "}<LocalizedText>· Scholarship</LocalizedText>{" "}{inr(i.scholarshipApplied)}{" "}<LocalizedText>· Due</LocalizedText>{" "}{inr(i.balance)}{" "}<LocalizedText>· Fine</LocalizedText>{" "}{inr(i.fineAccrued)}</p>)}</div>}
          <table><thead><tr><th>{a.academicYear}</th><th>{<LocalizedText>Amount</LocalizedText>}</th><th>{<LocalizedText>Paid</LocalizedText>}</th><th>{<LocalizedText>Balance</LocalizedText>}</th></tr></thead>
            <tbody>{a.heads.map((h) => <tr key={h._id}><td>{h.label}</td><td>{inr(h.amount)}</td><td>{inr(h.paid)}</td><td>{inr(h.balance)}</td></tr>)}</tbody></table>
        </div>
      ))}
      {d.payments.length > 0 && (
        <div className="table-wrap"><h4 style={{ margin: "8px 0" }}><LocalizedText>Recent payments</LocalizedText></h4>
          <table><thead><tr><th><LocalizedText>Receipt</LocalizedText></th><th>{<LocalizedText>Date</LocalizedText>}</th><th><LocalizedText>Mode</LocalizedText></th><th>{<LocalizedText>Amount</LocalizedText>}</th></tr></thead>
            <tbody>{d.payments.map((p) => <tr key={p._id}><td>{p.receiptNumber}</td><td>{new Date(p.createdAt).toLocaleDateString()}</td><td>{uiTranslate(p.paymentMode)}</td><td>{inr(p.amount)}</td></tr>)}</tbody></table>
        </div>
      )}
    </>
  );
};

const StudentRequests = ({ kid }) => {
  useLanguage();
  const [tick, setTick] = useState(0); const [busy, setBusy] = useState(""); const [otp, setOtp] = useState({});
  const [leaves, leaveErr] = useGet(`/student-life/leaves/parent/${kid}?v=${tick}`);
  const [passes, passErr] = useGet(`/student-life/outpasses/parent/${kid}?v=${tick}`);
  const act = async (url, body, label) => { setBusy(url); try { await api.post(url, body); setTick((n) => n + 1); } catch (e) { window.alert(apiErrorMessage(e)); } finally { setBusy(""); } };
  if (leaveErr || passErr) return <div className="form-error">{leaveErr || passErr}</div>;
  if (!leaves || !passes) return <div className="loading-state"><span className="spinner" /></div>;
  return <div style={{ display: "grid", gap: 14 }}><section className="card card-pad"><h3><LocalizedText>Leave confirmations</LocalizedText></h3>{leaves.map((r) => <div key={r.id} style={{ padding: 10, borderBottom: "1px solid var(--border,#e5e7eb)" }}><strong>{new Date(r.startDate).toLocaleDateString()} – {new Date(r.endDate).toLocaleDateString()}</strong><p>{r.reason}</p><span><LocalizedText>Status:</LocalizedText>{" "}{uiTranslate(r.status)}</span>{r.status === "parent_pending" && <button className="btn btn-primary btn-sm" disabled={Boolean(busy)} onClick={() => act(`/student-life/leaves/${r.id}/parent-confirm`, {}, "Confirm")}><LocalizedText>Confirm leave</LocalizedText></button>}</div>)}{!leaves.length && <p><LocalizedText>No leave requests.</LocalizedText></p>}</section>
    <section className="card card-pad"><h3><LocalizedText>Out-pass OTP approvals</LocalizedText></h3>{passes.map((r) => <div key={r.id} style={{ padding: 10, borderBottom: "1px solid var(--border,#e5e7eb)" }}><strong>{r.destination} · {uiTranslate(r.status)}</strong><p>{r.reason}{" "}<LocalizedText>· Return by</LocalizedText>{" "}{new Date(r.expectedReturn).toLocaleString()}</p>{r.status === "parent_pending" && <form onSubmit={(e) => { e.preventDefault(); act(`/student-life/outpasses/${r.id}/parent-confirm`, { otp: otp[r.id] }, "Approve"); }}><input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required placeholder={translate("6-digit SMS OTP")} value={otp[r.id] || ""} onChange={(e) => setOtp({ ...otp, [r.id]: e.target.value })} /><button className="btn btn-primary btn-sm" disabled={Boolean(busy)}><LocalizedText>Confirm out-pass</LocalizedText></button></form>}</div>)}{!passes.length && <p><LocalizedText>No out-pass requests.</LocalizedText></p>}</section></div>;
};

const ParentMeetings = ({ kid }) => {
  useLanguage();
  const [staff, setStaff] = useState([]); const [meetings, setMeetings] = useState([]); const [form, setForm] = useState({ facultyUserId: "", startsAt: "", topic: "" }); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const load = async () => { const [people, booked] = await Promise.all([api.get("/student-life/ptm/faculty"), api.get("/student-life/ptm/mine")]); setStaff(people.data.data); setMeetings(booked.data.data); };
  useEffect(() => { load().catch((e) => setError(apiErrorMessage(e))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const book = async (e) => { e.preventDefault(); setBusy(true); setError(""); try { await api.post("/student-life/ptm/book", { ...form, studentId: kid }); setForm({ ...form, startsAt: "", topic: "" }); await load(); } catch (err) { setError(apiErrorMessage(err)); } finally { setBusy(false); } };
  return <div className="card card-pad"><h3><LocalizedText>Book a parent-teacher meeting</LocalizedText></h3>{error && <p role="alert" className="form-error">{error}</p>}<form onSubmit={book} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}><label>{<LocalizedText>Faculty</LocalizedText>}<select required value={form.facultyUserId} onChange={(e) => setForm({ ...form, facultyUserId: e.target.value })}><option value=""><LocalizedText>Choose faculty</LocalizedText></option>{staff.map((f) => <option key={f.id} value={f.id}>{f.name}{f.department ? ` · ${f.department}` : ""}</option>)}</select></label><label><LocalizedText>Time</LocalizedText><input type="datetime-local" required value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></label><label><LocalizedText>Topic</LocalizedText><input value={form.topic} maxLength={500} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder={translate("Progress, attendance…")} /></label><button className="btn btn-primary" disabled={busy}><LocalizedText>Book 20-minute slot</LocalizedText></button></form><h4><LocalizedText>My bookings</LocalizedText></h4>{meetings.map((m) => <p key={m.id}>{new Date(m.startsAt).toLocaleString()} · {m.topic} · {m.student?.user?.name}</p>)}{!meetings.length && <p><LocalizedText>No bookings yet.</LocalizedText></p>}</div>;
};

const Bus = ({ kid }) => {
  useLanguage();
  const [d, setD] = useState(undefined);
  const [err, setErr] = useState("");
  const load = useCallback(() => api.get(`/parent/children/${kid}/bus`).then((r) => { setD(r.data.data); setErr(""); }).catch((e) => { setErr(apiErrorMessage(e)); setD(null); }), [kid]);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 10000); return () => clearInterval(t); }, [load]);
  if (d === undefined) return <div className="loading-state"><span className="spinner" /></div>;
  if (err) return <div className="form-error">{err}</div>;
  if (!d) return <div className="card card-pad"><LocalizedText>No bus is assigned to your child.</LocalizedText></div>;
  return (
    <>
      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <strong><LocalizedText>Bus</LocalizedText>{" "}{d.bus.busNumber}</strong> · {d.bus.routeName}{d.stop ? " "+uiMessage("· Stop: {0}",[d.stop]) : ""}
        <span style={{ marginLeft: 10, fontWeight: 600, color: d.live ? "#15803d" : "#6b7280" }}><LocalizedText>{d.live ? uiTranslate("● Live now") : uiTranslate("Not running")}</LocalizedText></span>
      </div>
      {d.lastBoardingAt&&<div className="card card-pad"><LocalizedText>Last recorded boarding</LocalizedText>: {new Date(d.lastBoardingAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</div>}
      {d.live && d.location ? <div className="card card-pad"><BusMap lat={d.location.lat} lng={d.location.lng} /></div> : <div className="card card-pad"><LocalizedText>Live location appears here when the driver starts the trip.</LocalizedText></div>}
    </>
  );
};

const ChildHostel = ({kid}) => {
  const [data,setData]=useState(undefined),[error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    api.get(`/parent/children/${kid}/hostel`).then(r=>{if(active)setData(r.data.data);}).catch(e=>{if(active)setError(apiErrorMessage(e));});
    return ()=>{active=false;};
  },[kid]);
  if(error)return <p className="form-error" role="alert">{error}</p>;
  if(data===undefined)return <div className="loading-state"><span className="spinner" /></div>;
  return <section className="card card-pad"><h3><LocalizedText>Hostel</LocalizedText></h3>{data?<><p><strong>{data.hostel.name}</strong>{" "}<UiText>· Room</UiText>{" "}{data.room.roomNumber}</p><p><UiText>Warden:</UiText>{" "}{data.hostel.warden || "—"} {data.hostel.wardenPhone || ""}</p></>:<p><LocalizedText>No room has been assigned to your child yet.</LocalizedText></p>}</section>;
};

export default ParentPortal;
