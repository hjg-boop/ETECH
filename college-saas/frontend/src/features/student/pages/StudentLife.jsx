import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const fieldStyle = { display: "grid", gap: 5, minWidth: 180 };
export default function StudentLife() {
  useLanguage();
  const { showToast } = useToast();
  const [leaves, setLeaves] = useState([]); const [busy, setBusy] = useState(false);
  const [leave, setLeave] = useState({ startDate: "", endDate: "", reason: "" });
  const [pass, setPass] = useState({ startsAt: "", expectedReturn: "", destination: "", reason: "" });
  const [passes, setPasses] = useState([]);
  const load = async () => { const [l, p] = await Promise.all([api.get("/student-life/leaves/mine"), api.get("/student-life/outpasses/mine")]); setLeaves(l.data.data); setPasses(p.data.data); };
  useEffect(() => { load().catch((e) => showToast(apiErrorMessage(e), "error")); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const act = async (e, url, body, msg, reset) => { e.preventDefault(); setBusy(true); try { const r = await api.post(url, body); showToast(r.data.message || msg, "success"); reset(); await load(); } catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setBusy(false); } };
  return <DashboardLayout title={translate("Student requests")}><div className="page-header"><div><h2><LocalizedText>Leave and out-pass</LocalizedText></h2><p><LocalizedText>Leave goes to your linked parent first, then your assigned faculty. Out-pass requires parent OTP approval.</LocalizedText></p></div></div>
    <div className="card" style={{ padding: 18, marginBottom: 18 }}><h3><LocalizedText>Apply for leave</LocalizedText></h3><form onSubmit={(e) => act(e, "/student-life/leaves", leave, "Leave submitted", () => setLeave({ startDate: "", endDate: "", reason: "" }))} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
      <label style={fieldStyle}><LocalizedText>From</LocalizedText><input type="date" required value={leave.startDate} onChange={(e) => setLeave({ ...leave, startDate: e.target.value })} /></label><label style={fieldStyle}><LocalizedText>To</LocalizedText><input type="date" required value={leave.endDate} onChange={(e) => setLeave({ ...leave, endDate: e.target.value })} /></label><label style={{ ...fieldStyle, flex: "1 1 240px" }}><LocalizedText>Reason</LocalizedText><input required maxLength={1000} value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} /></label><button className="btn btn-primary" disabled={busy}><LocalizedText>Submit leave</LocalizedText></button>
    </form><ul>{leaves.map((r) => <li key={r.id}>{new Date(r.startDate).toLocaleDateString()}–{new Date(r.endDate).toLocaleDateString()} · {uiTranslate(r.status)} {r.attendanceReflected ? uiTranslate("· attendance excused") : ""}</li>)}</ul></div>
    <div className="card" style={{ padding: 18 }}><h3><LocalizedText>Request an out-pass</LocalizedText></h3><form onSubmit={(e) => act(e, "/student-life/outpasses", pass, "Out-pass request sent", () => setPass({ startsAt: "", expectedReturn: "", destination: "", reason: "" }))} style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "end" }}>
      <label style={fieldStyle}><LocalizedText>Leaving at</LocalizedText><input type="datetime-local" required value={pass.startsAt} onChange={(e) => setPass({ ...pass, startsAt: e.target.value })} /></label><label style={fieldStyle}><LocalizedText>Expected return</LocalizedText><input type="datetime-local" required value={pass.expectedReturn} onChange={(e) => setPass({ ...pass, expectedReturn: e.target.value })} /></label><label style={fieldStyle}><LocalizedText>Destination</LocalizedText><input required maxLength={200} value={pass.destination} onChange={(e) => setPass({ ...pass, destination: e.target.value })} /></label><label style={fieldStyle}><LocalizedText>Reason</LocalizedText><input required maxLength={500} value={pass.reason} onChange={(e) => setPass({ ...pass, reason: e.target.value })} /></label><button className="btn btn-primary" disabled={busy}><LocalizedText>Send OTP to parent</LocalizedText></button>
    </form><ul>{passes.map((r) => <li key={r.id}>{r.destination} · {uiTranslate(r.status)}{" "}<LocalizedText>· expected back</LocalizedText>{" "}{new Date(r.expectedReturn).toLocaleString()}</li>)}</ul></div>
  </DashboardLayout>;
}
