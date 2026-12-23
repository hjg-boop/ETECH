import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import {Link} from "react-router-dom";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";

const tabs = [["canteen", "Canteen"], ["events", "Campus events"], ["surveys", "Feedback"], ["courses", "Course resources"]];
const card = { border: "1px solid var(--border,#e5e7eb)", borderRadius: 13, padding: 16, background: "var(--card,#fff)" };
const button = { border: 0, borderRadius: 8, padding: "9px 13px", background: "#087f70", color: "white", fontWeight: 700, cursor: "pointer" };
const rupee = (n) => `₹${Number(n || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export default function StudentCampusServices() {
  useLanguage();
  const [tab, setTab] = useState("canteen"); const [menu, setMenu] = useState([]); const [orders, setOrders] = useState([]); const [events, setEvents] = useState([]); const [surveys, setSurveys] = useState([]); const [courses, setCourses] = useState([]); const [qty, setQty] = useState({});
  const [error, setError] = useState(""); const [notice, setNotice] = useState(""); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    setError("");
    try {
      const [m, o, e, s, c] = await Promise.all([api.get("/campus-modules/student/canteen/menu"), api.get("/campus-modules/student/canteen/orders"), api.get("/campus-modules/student/events"), api.get("/campus-modules/student/surveys"), api.get("/campus-modules/student/courses")]);
      setMenu(m.data.data); setOrders(o.data.data); setEvents(e.data.data); setSurveys(s.data.data); setCourses(c.data.data);
    } catch (err) { setError(apiErrorMessage(err)); }
  }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (fn, message) => { setBusy(true); setError(""); setNotice(""); try { await fn(); await load(); setNotice(message); } catch (err) { setError(apiErrorMessage(err)); } finally { setBusy(false); } };
  const placeOrder = () => { const items = Object.entries(qty).filter(([, q]) => Number(q) > 0).map(([productId, quantity]) => ({ productId, quantity: Number(quantity) })); if (!items.length) return setError("Choose menu items first."); act(() => api.post("/campus-modules/student/canteen/orders", { items }), "Order sent to the canteen counter. Pay at collection."); setQty({}); };
  const register = (event) => act(() => api.post(`/campus-modules/student/events/${event.id}/register`), `Registered for ${event.title}.`);
  const respond = (survey, form) => act(() => api.post(`/campus-modules/student/surveys/${survey.id}/respond`, form), "Feedback saved.");

  return <DashboardLayout title={translate("Campus services")}><div className="page-header"><h2>{<LocalizedText>Campus services</LocalizedText>}</h2><p><LocalizedText>Order from the canteen, register for events and share feedback.</LocalizedText></p></div>
    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "14px 0" }}>{tabs.map(([key, label]) => <button key={key} style={{ ...button, background: tab === key ? "#087f70" : "#e6f2ef", color: tab === key ? "white" : "#164f47" }} onClick={() => setTab(key)}>{label}</button>)}</div>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p role="status" style={{ ...card, color: "#08734f" }}>{notice}</p>}
    {tab === "canteen" && <section className="card card-pad"><Link className="btn btn-primary" to="/student/canteen"><LocalizedText>Open canteen wallet and orders</LocalizedText></Link></section>}
    {tab === "events" && <div style={{ display: "grid", gap: 10 }}>{!events.length && <section style={card}><LocalizedText>No upcoming events.</LocalizedText></section>}{events.map((event) => <section key={event.id} style={card}><h3 style={{ margin: "0 0 5px" }}>{event.title}</h3><p>{event.details}</p><p>{new Date(event.startsAt).toLocaleString()} – {new Date(event.endsAt).toLocaleString()} · {event.location} · {event._count.registrations}{event.capacity ? `/${event.capacity}` : ""}{" "}<LocalizedText>registered</LocalizedText></p><button style={button} onClick={() => register(event)} disabled={busy || (event.capacity != null && event._count.registrations >= event.capacity)}><LocalizedText>Register</LocalizedText></button></section>)}</div>}
    {tab === "surveys" && <div style={{ display: "grid", gap: 10 }}>{!surveys.length && <section style={card}><LocalizedText>No open surveys.</LocalizedText></section>}{surveys.map((survey) => <SurveyCard key={survey.id} survey={survey} onSubmit={respond} busy={busy} />)}</div>}
    {tab === "courses" && <div style={{ display: "grid", gap: 10 }}>{!courses.length && <section style={card}><LocalizedText>No course resources have been published for your class yet.</LocalizedText></section>}{courses.map((course) => <section key={course.id} style={card}><h3 style={{ margin: "0 0 5px" }}>{course.title}</h3><p>{course.subject?.subjectName || uiTranslate("Course resource")}{" "}<LocalizedText>· Year</LocalizedText>{" "}{course.year}{" "}<LocalizedText>· Semester</LocalizedText>{" "}{course.semester}{" "}<LocalizedText>· Section</LocalizedText>{" "}{course.section}</p>{course.summary && <p>{course.summary}</p>}<ul>{(course.lessons || []).map((lesson, i) => <li key={`${course.id}-${i}`}><a href={lesson.url} target="_blank" rel="noreferrer">{lesson.title}</a> · {uiTranslate(lesson.kind)}</li>)}</ul>{(course.quizzes || []).map((quiz) => <QuizCard key={quiz.id} course={course} quiz={quiz} onSubmit={act} busy={busy} />)}</section>)}</div>}
  </DashboardLayout>;
}

function SurveyCard({ survey, onSubmit, busy }) {
  useLanguage();
  const [rating, setRating] = useState(survey.response?.rating || ""); const [comment, setComment] = useState(survey.response?.comment || "");
  return <form onSubmit={(e) => { e.preventDefault(); onSubmit(survey, { rating: rating || null, comment }); }} style={{ border: "1px solid var(--border,#e5e7eb)", borderRadius: 13, padding: 16, background: "var(--card,#fff)" }}><h3 style={{ margin: "0 0 5px" }}>{survey.title}</h3><p>{survey.question}</p><label style={{ display: "grid", gap: 5 }}><LocalizedText>Rating</LocalizedText><select value={rating} onChange={(e) => setRating(e.target.value)} style={{ width: "100%", maxWidth: 260, padding: 9, borderRadius: 7 }}><option value=""><LocalizedText>Choose rating</LocalizedText></option>{[5,4,3,2,1].map((n) => <option key={n} value={n}>{n} / 5</option>)}</select></label><label style={{ display: "grid", gap: 5, margin: "10px 0" }}><LocalizedText>Comment</LocalizedText><textarea value={comment} onChange={(e) => setComment(e.target.value)} maxLength={1000} rows={3} style={{ width: "100%", padding: 9, borderRadius: 7 }} /></label><button style={{ border: 0, borderRadius: 8, padding: "9px 13px", background: "#087f70", color: "white", fontWeight: 700 }} disabled={busy}>{survey.responded ? uiTranslate("Update feedback") : uiTranslate("Send feedback")}</button>{survey.responded && <small style={{ marginLeft: 8 }}><LocalizedText>You already responded; you can update it.</LocalizedText></small>}</form>;
}

function QuizCard({ course, quiz, onSubmit, busy }) {
  useLanguage();
  const [answers, setAnswers] = useState({}); const [result, setResult] = useState(null); const [error, setError] = useState("");
  const submit = async (e) => { e.preventDefault(); const payload = Object.entries(answers).map(([questionId, selectedOption]) => ({ questionId, selectedOption: Number(selectedOption) })); if (payload.length !== quiz.questions.length) return setError("Answer every question before submitting."); setError(""); try { const r = await api.post(`/campus-modules/student/courses/${course.id}/quizzes/${quiz.id}/attempts`, { answers: payload }); setResult(r.data.data); await onSubmit(async () => {}, "Quiz result saved."); } catch (err) { setError(apiErrorMessage(err)); } };
  return <form onSubmit={submit} style={{ marginTop: 12, padding: 12, borderRadius: 10, border: "1px solid #cbded9" }}><h4 style={{ margin: "0 0 8px" }}>{quiz.title}</h4>{quiz.instructions && <p>{quiz.instructions}</p>}{quiz.myAttempt && <p style={{ color: "#08734f" }}><LocalizedText>Latest:</LocalizedText>{" "}{quiz.myAttempt.score}/{quiz.myAttempt.maxScore}{" "}<LocalizedText>· Attempt</LocalizedText>{" "}{quiz.myAttempt.attempt}{" "}<LocalizedText>of</LocalizedText>{" "}{quiz.maxAttempts}</p>}{result && <p role="status" style={{ color: "#08734f" }}><LocalizedText>Score</LocalizedText>{" "}{result.score}/{result.maxScore}{" "}<LocalizedText>· Attempt</LocalizedText>{" "}{result.attempt}</p>}{quiz.questions.map((q, qi) => <fieldset key={q.id} style={{ border: 0, padding: "8px 0" }}><legend>{qi + 1}. {q.text} ({q.marks}{" "}<LocalizedText>marks)</LocalizedText></legend>{q.options.map((option, oi) => <label key={oi} style={{ display: "block", padding: 3 }}><input required type="radio" name={`${quiz.id}-${q.id}`} checked={Number(answers[q.id]) === oi} onChange={() => setAnswers({ ...answers, [q.id]: oi })} /> {option}</label>)}</fieldset>)}{error && <p role="alert" className="form-error">{error}</p>}<button style={button} disabled={busy || (!!quiz.myAttempt && quiz.myAttempt.attempt >= quiz.maxAttempts)}><LocalizedText>Submit quiz</LocalizedText></button></form>;
}
