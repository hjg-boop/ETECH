import React, { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import { useToast } from "../../context/ToastContext";

const fieldStyle = { display: "grid", gap: 5, minWidth: 180 };
export default function StudentLife() {
  const { showToast } = useToast();
  const [leaves, setLeaves] = useState([]); const [busy, setBusy] = useState(false);
  const [leave, setLeave] = useState({ startDate: "", endDate: "", reason: "" });
  const [pass, setPass] = useState({ startsAt: "", expectedReturn: "", destination: "", reason: "" });
  const [passes, setPasses] = useState([]);
  const load = async () => { const [l, p] = await Promise.all([api.get("/student-life/leaves/mine"), api.get("/student-life/outpasses/mine")]); setLeaves(l.data.data); setPasses(p.data.data); };
  useEffect(() => { load().catch((e) => showToast(apiErrorMessage(e), "error")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (e, url, body, msg, reset) => { e.preventDefault(); setBusy(true); try { const r = await api.post(url, body); showToast(r.data.message || msg, "success"); reset(); await load(); } catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setBusy(false); } };
  return <DashboardLayout title="Student requests"><div className="page-header"><div><h2>Leave and out-pass</h2><p>Leave goes to your linked parent first, then your assigned faculty. Out-pass requires parent OTP approval.</p></div></div>
    <div className="card" style={{ padding: 18, marginBottom: 18 }}><h3>Apply for leave</h3><form onSubmit={(e) => act(e, "/student-life/leaves", leave, "Leave submitted", () => setLeave({ startDate: "", endDate: "", reason: "" }))} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
      <label style={fieldStyle}>From<input type="date" required value={leave.startDate} onChange={(e) => setLeave({ ...leave, startDate: e.target.value })} /></label><label style={fieldStyle}>To<input type="date" required value={leave.endDate} onChange={(e) => setLeave({ ...leave, endDate: e.target.value })} /></label><label style={{ ...fieldStyle, flex: "1 1 240px" }}>Reason<input required maxLength={1000} value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} /></label><button className="btn btn-primary" disabled={busy}>Submit leave</button>
    </form><ul>{leaves.map((r) => <li key={r.id}>{new Date(r.startDate).toLocaleDateString()}–{new Date(r.endDate).toLocaleDateString()} · {r.status} {r.attendanceReflected ? "· attendance excused" : ""}</li>)}</ul></div>
    <div className="card" style={{ padding: 18 }}><h3>Request an out-pass</h3><form onSubmit={(e) => act(e, "/student-life/outpasses", pass, "Out-pass request sent", () => setPass({ startsAt: "", expectedReturn: "", destination: "", reason: "" }))} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
      <label style={fieldStyle}>Leaving at<input type="datetime-local" required value={pass.startsAt} onChange={(e) => setPass({ ...pass, startsAt: e.target.value })} /></label><label style={fieldStyle}>Expected return<input type="datetime-local" required value={pass.expectedReturn} onChange={(e) => setPass({ ...pass, expectedReturn: e.target.value })} /></label><label style={fieldStyle}>Destination<input required maxLength={200} value={pass.destination} onChange={(e) => setPass({ ...pass, destination: e.target.value })} /></label><label style={fieldStyle}>Reason<input required maxLength={500} value={pass.reason} onChange={(e) => setPass({ ...pass, reason: e.target.value })} /></label><button className="btn btn-primary" disabled={busy}>Send OTP to parent</button>
    </form><ul>{passes.map((r) => <li key={r.id}>{r.destination} · {r.status} · expected back {new Date(r.expectedReturn).toLocaleString()}</li>)}</ul></div>
  </DashboardLayout>;
}
