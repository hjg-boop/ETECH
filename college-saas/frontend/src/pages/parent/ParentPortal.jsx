import "../../styles/student-promotion.css";
import React, { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../layouts/DashboardLayout";
import MidMemo from "../../components/MidMemo";
import BusMap from "../../components/BusMap";
import PayOnline from "../../components/PayOnline";
import AcademicDocs from "../../components/AcademicDocs";
import api, { apiErrorMessage } from "../../services/api";

const TABS = ["Overview", "Attendance", "Mid Results", "Fees", "Documents", "Bus", "Requests", "Meetings"];
const inr = (n) => `₹${Math.round(n || 0).toLocaleString("en-IN")}`;

const Stat = ({ label, value, tone }) => (
  <div className="card card-pad" style={{ flex: "1 1 160px", borderTop: `4px solid ${tone || "var(--brass)"}` }}>
    <div style={{ fontSize: 13, opacity: 0.7 }}>{label}</div>
    <div style={{ fontSize: 26, fontWeight: 700 }}>{value}</div>
  </div>
);

const ParentPortal = () => {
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
    setOv(null); setTab(0);
    api.get(`/parent/children/${kid}/overview`).then((r) => setOv(r.data.data)).catch((e) => setError(apiErrorMessage(e)));
  }, [kid]);

  return (
    <DashboardLayout title="My Children">
      <div className="page-header"><div><h2>My Children</h2><p>Follow your child's attendance, results, fees and bus.</p></div></div>
      {error && <div className="form-error">{error}</div>}
      {kids === null ? <div className="loading-state"><span className="spinner" /></div> : kids.length === 0 ? (
        <div className="card card-pad">No student is linked to your account yet. Please contact the college.</div>
      ) : (
        <>
          {kids.length > 1 && (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 14 }}>
              {kids.map((k) => <button key={k._id} className={`btn btn-sm ${kid === k._id ? "btn-primary" : "btn-secondary"}`} onClick={() => setKid(k._id)}>{k.name}</button>)}
            </div>
          )}
          {ov && (
            <div className="card card-pad" style={{ marginBottom: 14, display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap" }}>
              {ov.student.photo ? <img src={ov.student.photo} alt="" style={{ width: 64, height: 64, borderRadius: "50%", objectFit: "cover" }} /> : <div aria-hidden="true" style={{ width: 64, height: 64, borderRadius: "50%", background: "var(--ink)", color: "#fff", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 26, fontWeight: 700 }}>{(ov.student.name || "?")[0]}</div>}
              <div><h3 style={{ margin: 0 }}>{ov.student.name}</h3><div style={{ opacity: 0.75, fontSize: 14 }}>{ov.student.rollNumber} · {ov.student.branch} · Year {ov.student.year} · Sem {ov.student.semester} · Sec {ov.student.section}</div></div>
            </div>
          )}
          {ov?.promotion && <div className="promotion-feedback promotion-success">
            <strong>Moved to Year {ov.promotion.toYear}, Semester {ov.promotion.toSemester}</strong>
            <div>From Year {ov.promotion.fromYear}, Semester {ov.promotion.fromSemester} · Academic year {ov.promotion.academicYear}</div>
          </div>}
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 14 }} role="tablist">
            {TABS.filter((t) => t !== "Bus" || ov?.busEnabled).map((t) => { const i = TABS.indexOf(t); return <button key={t} role="tab" aria-selected={tab === i} className={`btn btn-sm ${tab === i ? "btn-primary" : "btn-secondary"}`} onClick={() => setTab(i)}>{t}</button>; })}
          </div>
          {!ov ? <div className="loading-state"><span className="spinner" /></div> : (
            <>
              {tab === 0 && (
                <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                  <Stat label="Attendance" value={`${ov.attendance}%`} tone={ov.attendance < 75 ? "#dc2626" : "#16a34a"} />
                  <Stat label="Fee due" value={inr(ov.feeDue)} tone={ov.feeDue > 0 ? "#d97706" : "#16a34a"} />
                  <Stat label="Mid results published" value={ov.midExams.length} />
                </div>
              )}
              {tab === 1 && <Attendance kid={kid} />}
              {tab === 2 && <MidResults kid={kid} exams={ov.midExams} />}
              {tab === 3 && <Fees kid={kid} />}
              {tab === 4 && <AcademicDocs studentId={kid} />}
              {tab === 5 && <Bus kid={kid} />}
              {tab === 6 && <StudentRequests kid={kid} />}
              {tab === 7 && <ParentMeetings kid={kid} />}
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
  const [d, err] = useGet(`/parent/children/${kid}/attendance`);
  if (err) return <div className="form-error">{err}</div>;
  if (!d) return <div className="loading-state"><span className="spinner" /></div>;
  return (
    <div className="table-wrap">
      <table><thead><tr><th>Subject</th><th>Present / Total</th><th>%</th></tr></thead>
        <tbody>{d.subjects.map((s) => <tr key={s.subject._id}><td>{s.subject.subjectName}</td><td>{s.present} / {s.total}</td><td style={{ color: s.percentage < 75 ? "#dc2626" : undefined, fontWeight: 600 }}>{s.percentage}%</td></tr>)}</tbody></table>
      {d.subjects.length === 0 && <div className="empty-state">No attendance has been marked yet.</div>}
    </div>
  );
};

const MidResults = ({ kid, exams }) => {
  const [pick, setPick] = useState(exams[0] ? `${exams[0].semester}|${exams[0].examType}` : "");
  const [memo, setMemo] = useState(null);
  useEffect(() => {
    if (!pick) return;
    const [semester, examType] = pick.split("|");
    setMemo(null);
    api.get(`/parent/children/${kid}/mid-results`, { params: { semester, examType } }).then((r) => setMemo(r.data.data)).catch(() => {});
  }, [kid, pick]);
  if (!exams.length) return <div className="card card-pad">No mid results have been published yet.</div>;
  return (
    <>
      <div className="field" style={{ maxWidth: 300, marginBottom: 14 }}>
        <label>Exam</label>
        <select value={pick} onChange={(e) => setPick(e.target.value)}>{exams.map((x) => <option key={`${x.semester}|${x.examType}`} value={`${x.semester}|${x.examType}`}>{x.examType} - Semester {x.semester}</option>)}</select>
      </div>
      {memo ? <MidMemo memo={memo} /> : <div className="loading-state"><span className="spinner" /></div>}
    </>
  );
};

const Fees = ({ kid }) => {
  const [tick, setTick] = useState(0);
  const [d, err] = useGet(`/parent/children/${kid}/fees?t=${tick}`);
  if (err) return <div className="form-error">{err}</div>;
  if (!d) return <div className="loading-state"><span className="spinner" /></div>;
  return (
    <>
      <PayOnline studentId={kid} onPaid={() => setTick((t) => t + 1)} />
      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <strong>Total due: {inr(d.due)}</strong>
        {d.scholarshipPending > 0 && <div style={{ marginTop: 6, color: "#a16207" }}>Government scholarship pending: {inr(d.scholarshipPending)}</div>}
        <div style={{ fontSize: 13, opacity: 0.75 }}>Fees can be paid online above (if your college has enabled it) or at the college accounts office. <Link to="/fee-details">See the fee structure</Link>.</div>
      </div>
      {d.accounts.map((a) => (
        <div className="table-wrap" key={a._id} style={{ marginBottom: 14 }}>
          {a.scholarships?.length > 0 && <div style={{ padding: 12 }}><strong>Scholarship tracking</strong>{a.scholarships.map((s) => <div key={s._id}>{s.schemeName}: awarded {inr(s.awardedAmount)}, received {inr(s.receivedAmount)}, pending {inr(s.pendingAmount)}</div>)}</div>}
          <table><thead><tr><th>{a.academicYear}</th><th>Amount</th><th>Paid</th><th>Balance</th></tr></thead>
            <tbody>{a.heads.map((h) => <tr key={h._id}><td>{h.label}</td><td>{inr(h.amount)}</td><td>{inr(h.paid)}</td><td>{inr(h.amount - h.paid)}</td></tr>)}</tbody></table>
        </div>
      ))}
      {d.payments.length > 0 && (
        <div className="table-wrap"><h4 style={{ margin: "8px 0" }}>Recent payments</h4>
          <table><thead><tr><th>Receipt</th><th>Date</th><th>Mode</th><th>Amount</th></tr></thead>
            <tbody>{d.payments.map((p) => <tr key={p._id}><td>{p.receiptNumber}</td><td>{new Date(p.createdAt).toLocaleDateString()}</td><td>{p.paymentMode}</td><td>{inr(p.amount)}</td></tr>)}</tbody></table>
        </div>
      )}
    </>
  );
};

const StudentRequests = ({ kid }) => {
  const [tick, setTick] = useState(0); const [busy, setBusy] = useState(""); const [otp, setOtp] = useState({});
  const [leaves, leaveErr] = useGet(`/student-life/leaves/parent/${kid}?v=${tick}`);
  const [passes, passErr] = useGet(`/student-life/outpasses/parent/${kid}?v=${tick}`);
  const act = async (url, body, label) => { setBusy(url); try { await api.post(url, body); setTick((n) => n + 1); } catch (e) { window.alert(apiErrorMessage(e)); } finally { setBusy(""); } };
  if (leaveErr || passErr) return <div className="form-error">{leaveErr || passErr}</div>;
  if (!leaves || !passes) return <div className="loading-state"><span className="spinner" /></div>;
  return <div style={{ display: "grid", gap: 14 }}><section className="card card-pad"><h3>Leave confirmations</h3>{leaves.map((r) => <div key={r.id} style={{ padding: 10, borderBottom: "1px solid var(--border,#e5e7eb)" }}><strong>{new Date(r.startDate).toLocaleDateString()} – {new Date(r.endDate).toLocaleDateString()}</strong><p>{r.reason}</p><span>Status: {r.status}</span>{r.status === "parent_pending" && <button className="btn btn-primary btn-sm" disabled={Boolean(busy)} onClick={() => act(`/student-life/leaves/${r.id}/parent-confirm`, {}, "Confirm")}>Confirm leave</button>}</div>)}{!leaves.length && <p>No leave requests.</p>}</section>
    <section className="card card-pad"><h3>Out-pass OTP approvals</h3>{passes.map((r) => <div key={r.id} style={{ padding: 10, borderBottom: "1px solid var(--border,#e5e7eb)" }}><strong>{r.destination} · {r.status}</strong><p>{r.reason} · Return by {new Date(r.expectedReturn).toLocaleString()}</p>{r.status === "parent_pending" && <form onSubmit={(e) => { e.preventDefault(); act(`/student-life/outpasses/${r.id}/parent-confirm`, { otp: otp[r.id] }, "Approve"); }}><input inputMode="numeric" pattern="[0-9]{6}" maxLength={6} required placeholder="6-digit SMS OTP" value={otp[r.id] || ""} onChange={(e) => setOtp({ ...otp, [r.id]: e.target.value })} /><button className="btn btn-primary btn-sm" disabled={Boolean(busy)}>Confirm out-pass</button></form>}</div>)}{!passes.length && <p>No out-pass requests.</p>}</section></div>;
};

const ParentMeetings = ({ kid }) => {
  const [staff, setStaff] = useState([]); const [meetings, setMeetings] = useState([]); const [form, setForm] = useState({ facultyUserId: "", startsAt: "", topic: "" }); const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const load = async () => { const [people, booked] = await Promise.all([api.get("/student-life/ptm/faculty"), api.get("/student-life/ptm/mine")]); setStaff(people.data.data); setMeetings(booked.data.data); };
  useEffect(() => { load().catch((e) => setError(apiErrorMessage(e))); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const book = async (e) => { e.preventDefault(); setBusy(true); setError(""); try { await api.post("/student-life/ptm/book", { ...form, studentId: kid }); setForm({ ...form, startsAt: "", topic: "" }); await load(); } catch (err) { setError(apiErrorMessage(err)); } finally { setBusy(false); } };
  return <div className="card card-pad"><h3>Book a parent-teacher meeting</h3>{error && <p role="alert" className="form-error">{error}</p>}<form onSubmit={book} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}><label>Faculty<select required value={form.facultyUserId} onChange={(e) => setForm({ ...form, facultyUserId: e.target.value })}><option value="">Choose faculty</option>{staff.map((f) => <option key={f.id} value={f.id}>{f.name}{f.department ? ` · ${f.department}` : ""}</option>)}</select></label><label>Time<input type="datetime-local" required value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} /></label><label>Topic<input value={form.topic} maxLength={500} onChange={(e) => setForm({ ...form, topic: e.target.value })} placeholder="Progress, attendance…" /></label><button className="btn btn-primary" disabled={busy}>Book 20-minute slot</button></form><h4>My bookings</h4>{meetings.map((m) => <p key={m.id}>{new Date(m.startsAt).toLocaleString()} · {m.topic} · {m.student?.user?.name}</p>)}{!meetings.length && <p>No bookings yet.</p>}</div>;
};

const Bus = ({ kid }) => {
  const [d, setD] = useState(undefined);
  const [err, setErr] = useState("");
  const load = useCallback(() => api.get(`/parent/children/${kid}/bus`).then((r) => { setD(r.data.data); setErr(""); }).catch((e) => { setErr(apiErrorMessage(e)); setD(null); }), [kid]);
  useEffect(() => { load(); const t = setInterval(() => { if (!document.hidden) load(); }, 10000); return () => clearInterval(t); }, [load]);
  if (d === undefined) return <div className="loading-state"><span className="spinner" /></div>;
  if (err) return <div className="form-error">{err}</div>;
  if (!d) return <div className="card card-pad">No bus is assigned to your child.</div>;
  return (
    <>
      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <strong>Bus {d.bus.busNumber}</strong> · {d.bus.routeName}{d.stop ? ` · Stop: ${d.stop}` : ""}
        <span style={{ marginLeft: 10, fontWeight: 600, color: d.live ? "#15803d" : "#6b7280" }}>{d.live ? "● Live now" : "Not running"}</span>
      </div>
      {d.live && d.location ? <div className="card card-pad"><BusMap lat={d.location.lat} lng={d.location.lng} /></div> : <div className="card card-pad">Live location appears here when the driver starts the trip.</div>}
    </>
  );
};

export default ParentPortal;
