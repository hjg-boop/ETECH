import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import WorkspaceIcon from "../../../components/ui/WorkspaceIcon";
import api, { apiErrorMessage } from "../../../services/api";
import { formatClassTime, periodTime, subjectTone, timetableDays as DAYS } from "../../../utils/timetableDisplay";
import "../../../styles/timetable-builder.css";

function ClassBlock({ slot }) {
  return <div className="timetable-cell" data-tone={subjectTone(slot.subject)}>
    <strong>{slot.subject?.subjectName || slot.subject?.subjectCode}</strong>
    {slot.faculty?.user?.name && <span>{slot.faculty.user.name}</span>}
    <small>{formatClassTime(slot.startTime)} – {formatClassTime(slot.endTime)}{slot.room && ` · ${slot.room}`}</small>
  </div>;
}

export default function MyTimetable() {
  useUiLocale();
  const [slots, setSlots] = useState(null);
  const [activeDay, setActiveDay] = useState(() => {
    const day = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: "Asia/Kolkata" }).format(new Date());
    return DAYS.includes(day) ? day : DAYS[0];
  });
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api.get("/timetable/mine", { signal: controller.signal })
      .then((res) => setSlots(res.data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, []);

  const byPeriod = new Map();
  for (const slot of slots || []) {
    if (!byPeriod.has(slot.periodNumber)) byPeriod.set(slot.periodNumber, []);
    byPeriod.get(slot.periodNumber).push(slot);
  }
  const periods = [...byPeriod.keys()].sort((a, b) => a - b);
  const today = (slots || []).filter((slot) => slot.day === activeDay).sort((a, b) => a.startTime.localeCompare(b.startTime));

  return <DashboardLayout title={uiTranslate("Timetable")}>
    <div className="timetable-builder">
      <header className="page-header"><div><h2><UiText>Weekly Timetable</UiText></h2><p><UiText>Your class schedule</UiText></p></div>
        {!!slots?.length && <button type="button" className="btn btn-secondary timetable-tools" onClick={() => window.print()}><WorkspaceIcon name="print" />{" "}<UiText>Print</UiText></button>}
      </header>
      {!!slots?.length && <div className="timetable-print-heading"><h1><UiText>Weekly Timetable</UiText></h1><p>{slots[0]?.branch?.name || slots[0]?.branch?.code || uiTranslate("College")}{" "}<UiText>· Year</UiText>{" "}{slots[0]?.year}{" "}<UiText>· Semester</UiText>{" "}{slots[0]?.semester}{" "}<UiText>· Section</UiText>{" "}{slots[0]?.section}</p><small><UiText>Printed</UiText>{" "}{new Date().toLocaleDateString("en-IN")}</small></div>}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!slots && !error && <p role="status"><UiText>Loading timetable…</UiText></p>}
      {slots?.length === 0 && <p className="card campus-panel"><UiText>No timetable has been published yet.</UiText></p>}
      {!!slots?.length && <>
        <div className="table-wrap timetable-week">
          <table className="data-table">
            <caption className="sr-only"><UiText>Weekly class schedule</UiText></caption>
            <thead><tr><th scope="col"><UiText>Time</UiText></th>{DAYS.map((day) => <th scope="col" key={day}>{day}</th>)}</tr></thead>
            <tbody>{periods.map((period) => {
              const entries = byPeriod.get(period);
              const time = periodTime(entries);
              return <tr key={period}>
                <th scope="row"><strong>{time || uiMessage("Period {0}",[period])}</strong>{time && <small><UiText>Period</UiText>{" "}{period}</small>}</th>
                {DAYS.map((day) => <td key={day}>{entries.filter((slot) => slot.day === day).map((slot) => <ClassBlock key={slot._id} slot={slot} />)}</td>)}
              </tr>;
            })}</tbody>
          </table>
        </div>
        <section className="timetable-day card">
          <label><UiText>Day</UiText><select value={activeDay} onChange={(event) => setActiveDay(event.target.value)}>{DAYS.map((day) => <option key={day}>{day}</option>)}</select></label>
          {today.length ? <ol>{today.map((slot) => <li key={slot._id}><ClassBlock slot={slot} /></li>)}</ol> : <p><UiText>No classes scheduled for</UiText>{" "}{activeDay}.</p>}
        </section>
      </>}
    </div>
  </DashboardLayout>;
}
