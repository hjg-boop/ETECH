import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import AttendanceCardScan from "../../../components/attendance/AttendanceCardScan";
import React, { useEffect, useRef, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const POLL_MS = 30000;
const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const todayDate = () => new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Kolkata",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());

const dayForDate = (date) => DAY_NAMES[new Date(`${date}T00:00:00.000Z`).getUTCDay()];
const fmtSlot = (slot) =>
  slot ? `${slot.subject?.subjectCode} - ${slot.branch?.code} Y${slot.year} S${slot.semester} ${slot.section}` : "";

const FacultyAttendance = () => {
  useLanguage();
  const [loading, setLoading] = useState(true);
  const [current, setCurrent] = useState(null);
  const [timetableSlots, setTimetableSlots] = useState([]);
  const [manualSlot, setManualSlot] = useState(null);
  const [selectedDate, setSelectedDate] = useState(todayDate);
  const [statusMap, setStatusMap] = useState({});
  const [students, setStudents] = useState([]);
  const [sessionSummary, setSessionSummary] = useState(null);
  const [alreadyMarked, setAlreadyMarked] = useState(false);
  const [saving, setSaving] = useState(false);
  const [switchAvailable, setSwitchAvailable] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const liveSlotIdRef = useRef(undefined);
  const { showToast } = useToast();

  const applySlotData = (studentList, existingMap, marked, summary = null) => {
    setStudents(studentList);
    setAlreadyMarked(marked);
    setSessionSummary(summary || {
      sessionExists: marked,
      totalStudents: studentList.length,
      absentees: studentList.filter((student) => existingMap[student._id] === "absent").map((student) => student.rollNumber),
    });
    const suggestions=Object.fromEntries((summary?.prefill||[]).map(r=>[r.studentId,r.suggestedStatus]));
    const next = {};
    studentList.forEach((student) => {
      next[student._id] = existingMap[student._id] || (summary?.canEdit===false ? "unmarked" : suggestions[student._id] || "present");
    });
    setStatusMap(next);
  };

  const fetchCurrent = async ({ silent } = {}) => {
    try {
      const res = await api.get("/attendance/current-class");
      const data = res.data.data;
      setCurrent(data);

      if (!manualSlot && selectedDate === todayDate()) {
        const newActiveId = data.active ? data.slot._id : null;
        if (newActiveId !== liveSlotIdRef.current) {
          liveSlotIdRef.current = newActiveId;
          if (data.active) {
            const existingMap = {};
            data.students.forEach((student) => {
              if (student.existingStatus) existingMap[student._id] = student.existingStatus;
            });
            applySlotData(data.students, Object.fromEntries((data.summary?.records||[]).filter(r=>r.code).map(r=>[r.studentId,r.code])), data.alreadyMarked, data.summary);
          } else {
            setStudents([]);
            setSessionSummary(null);
          }
        }
        setSwitchAvailable(false);
      } else if (manualSlot) {
        setSwitchAvailable(data.active && data.slot._id !== manualSlot._id);
      }
    } catch (err) {
      if (!silent) showToast(apiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    api.get("/timetable/mine")
      .then((res) => setTimetableSlots(res.data.data))
      .catch((err) => showToast(apiErrorMessage(err), "error"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    fetchCurrent();
    const id = setInterval(() => fetchCurrent({ silent: true }), POLL_MS);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualSlot, selectedDate]);

  const viewSlot = async (slot, date = selectedDate) => {
    setManualSlot(slot);
    setLoading(true);
    try {
      const params = {
        branch: slot.branch._id || slot.branch,
        year: slot.year,
        semester: slot.semester,
        section: slot.section,
      };
      const sessionParams = {
        branchId: params.branch,
        subjectId: slot.subject._id || slot.subject,
        year: slot.year,
        semester: slot.semester,
        section: slot.section || "A",
        periodNumber: slot.periodNumber,
        date,
      };
      const [rosterResponse, sessionResponse] = await Promise.all([
        api.get("/attendance/roster", { params }),
        api.get("/attendance/session", { params: sessionParams }),
      ]);
      const roster = rosterResponse.data.data;
      const summary = sessionResponse.data.data;
      const existingMap=Object.fromEntries(summary.records.filter(r=>r.code).map(r=>[r.studentId,r.code]));
      setSelectedDate(date);
      applySlotData(roster, existingMap, summary.sessionExists, summary);
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    } finally {
      setLoading(false);
    }
  };

  const daySlots = selectedDate === todayDate()
    ? (current?.todaySlots || [])
    : timetableSlots.filter((slot) => slot.day === dayForDate(selectedDate));
  const activeSlot = manualSlot || (selectedDate === todayDate() ? current?.slot : null);

  const changeDate = (date) => {
    setSelectedDate(date);
    setSessionSummary(null);
    if (date === todayDate()) {
      setManualSlot(null);
      liveSlotIdRef.current = undefined;
      return;
    }

    const previousSlot = activeSlot;
    const slotsForDate = timetableSlots.filter((slot) => slot.day === dayForDate(date));
    const targetSlot = slotsForDate.find((slot) => slot.periodNumber === previousSlot?.periodNumber) || slotsForDate[0];
    if (targetSlot) viewSlot(targetSlot, date);
    else {
      setManualSlot(null);
      setStudents([]);
      setStatusMap({});
      setAlreadyMarked(false);
    }
  };

  const returnToLive = () => {
    setSelectedDate(todayDate());
    setManualSlot(null);
    liveSlotIdRef.current = undefined;
    fetchCurrent();
  };

  const toggle = (studentId) => {
    if(sessionSummary?.canEdit===false||["late","excused"].includes(statusMap[studentId]))return;
    setStatusMap((prev) => ({
      ...prev,
      [studentId]: prev[studentId] === "present" ? "absent" : "present",
    }));
  };

  const handleSave = async () => {
    if (!activeSlot||sessionSummary?.canEdit===false) return;
    setSaving(true);
    try {
      await api.put("/attendance/update", {
        subject: activeSlot.subject._id || activeSlot.subject,
        branch: activeSlot.branch._id || activeSlot.branch,
        year: activeSlot.year,
        semester: activeSlot.semester,
        section: activeSlot.section,
        date: selectedDate,
        periodNumber: activeSlot.periodNumber,
        expectedUpdatedAt: sessionSummary?.updatedAt ?? null,
        records: students.map((student) => ({
          student: student._id,
          status: statusMap[student._id] || "absent",
        })),
      });
      await viewSlot(activeSlot,selectedDate);
      showToast("Attendance updated successfully.", "success");
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <DashboardLayout title={translate("Attendance")}><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  const presentCount = students.filter((student) => ["present","late"].includes(statusMap[student._id])).length;
  const absentCount=students.filter(s=>statusMap[s._id]==="absent").length;
  const priorById=Object.fromEntries((sessionSummary?.prefill||[]).map(r=>[r.studentId,r]));
  const editable=sessionSummary?.canEdit!==false;
  const reviewLate=async(id,decision)=>{try{await api.post("/attendance/late-arrivals/"+id+"/decision",{decision});await viewSlot(activeSlot,selectedDate);}catch(err){showToast(apiErrorMessage(err),"error");}};
  const visibleStudents = students.filter((student) => `${student.rollNumber} ${student.user?.name || ""}`.toLowerCase().includes(studentSearch.trim().toLowerCase()));

  return (
    <DashboardLayout title={translate("Attendance")}>
      <div className="page-header">
        <div>
          <h2>{<LocalizedText>Attendance</LocalizedText>}</h2>
          <p><LocalizedText>Choose a date and period to review or update attendance.</LocalizedText></p>
        </div>
      </div>

      {switchAvailable && (
        <div className="card" style={{ padding: "10px 16px", marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", background: "var(--grey-100)" }}>
          <span style={{ fontSize: 13.5 }}><LocalizedText>A new period (</LocalizedText>{fmtSlot(current.slot)}<LocalizedText>) is now live.</LocalizedText></span>
          <button className="btn btn-primary btn-sm" onClick={returnToLive}><LocalizedText>Switch to it</LocalizedText></button>
        </div>
      )}

      <div className="attendance-session-toolbar">
        <label htmlFor="attendance-session-date"><LocalizedText>Attendance date</LocalizedText></label>
        <input id="attendance-session-date" type="date" value={selectedDate} max={todayDate()} onChange={(event) => changeDate(event.target.value)} />
        {selectedDate === todayDate() && <span><LocalizedText>Today’s live class is selected automatically.</LocalizedText></span>}
      </div>

      {!activeSlot ? (
        <div className="card attendance-period-picker">
          <p>{selectedDate === todayDate() ? uiTranslate("No class is active right now.") : uiMessage("Choose a period for {0} to review attendance.",[dayForDate(selectedDate)])}</p>
          {daySlots.length > 0 ? (
            <div className="attendance-period-tabs">
              {daySlots.map((slot) => (
                <button key={slot._id} className="btn btn-secondary btn-sm" onClick={() => viewSlot(slot)}>
                  P{slot.periodNumber} · {fmtSlot(slot)}
                </button>
              ))}
            </div>
          ) : (
            <p className="attendance-no-periods"><LocalizedText>No timetable periods are scheduled for this date.</LocalizedText></p>
          )}
        </div>
      ) : (
        <>
          {editable&&<AttendanceCardScan key={activeSlot._id} slot={activeSlot} onMark={id=>setStatusMap(prev=>["late","excused"].includes(prev[id])?prev:{...prev,[id]:"present"})}/>}
          {!editable&&<p role="status">{translate("This session is read-only.")}{sessionSummary?.source==="import"&&<> · {translate("Imported")}</>}</p>}
          {(sessionSummary?.lateEvents||[]).map(e=><div className="card card-pad" key={e.id}><strong>{students.find(s=>s._id===e.studentId)?.rollNumber} · {translate("Late arrival")} P{e.later.periodNumber}</strong><div className="attendance-session-actions"><button className="btn btn-primary" onClick={()=>reviewLate(e.id,"approve")}>{translate("Approve")}</button><button className="btn btn-secondary" onClick={()=>reviewLate(e.id,"reject")}>{translate("Reject")}</button></div></div>)}
          <div className="card attendance-session-card">
            <div>
              <strong>{fmtSlot(activeSlot)}</strong>
              <div className="attendance-session-meta">{" "}<LocalizedText>Period</LocalizedText>{" "}{activeSlot.periodNumber} · {activeSlot.startTime}-{activeSlot.endTime} · {selectedDate}
                {alreadyMarked ? uiTranslate(" · saved session — editing is available") : uiTranslate(" · not yet saved")}
              </div>
            </div>
            <div className="attendance-session-actions">
              {selectedDate !== todayDate() && <button className="btn btn-ghost btn-sm" onClick={returnToLive}><LocalizedText>Back to today</LocalizedText></button>}
              <span>{presentCount}/{students.length}{" "}<LocalizedText>present</LocalizedText></span>
            </div>
          </div>

          {daySlots.length > 1 && (
            <div className="attendance-period-tabs attendance-period-tabs-active">
              {daySlots.map((slot) => (
                <button
                  key={slot._id}
                  className={`btn btn-sm ${activeSlot._id === slot._id ? "btn-primary" : "btn-ghost"}`}
                  onClick={() => viewSlot(slot)}
                >
                  P{slot.periodNumber}
                </button>
              ))}
            </div>
          )}

          {sessionSummary?.sessionExists && sessionSummary.absentCount > 0 && (
            <div className="attendance-absent-summary" role="status">
              <strong>{sessionSummary.absentCount} {sessionSummary.absentCount === 1 ? uiTranslate("student") : uiTranslate("students")}{" "}<LocalizedText>absent:</LocalizedText></strong>
              <span>{sessionSummary.absentees.join(", ")}</span>
            </div>
          )}
          {sessionSummary?.sessionExists && sessionSummary.presentCount === sessionSummary.totalStudents && (
            <div className="attendance-all-present-summary" role="status"><LocalizedText>All students were marked present for this session.</LocalizedText></div>
          )}

          <div className="attendance-session-actions" style={{ margin: "16px 0", flexWrap: "wrap" }}>
            <label style={{ flex: "1 1 220px" }}>
              <span className="sr-only"><LocalizedText>Find student by name or roll number</LocalizedText></span>
              <input type="search" value={studentSearch} onChange={(event) => setStudentSearch(event.target.value)} placeholder={translate("Find student by name or roll no.")} aria-label={translate("Find student by name or roll number")} />
            </label>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setStatusMap(Object.fromEntries(students.map((student) => [student._id, ["late","excused"].includes(statusMap[student._id])?statusMap[student._id]:"present"]))) } disabled={!students.length||!editable}>{<LocalizedText>Mark all present</LocalizedText>}</button>
            <span>{absentCount}{" "}<LocalizedText>absent ·</LocalizedText>{" "}{presentCount}{" "}<LocalizedText>present</LocalizedText></span>
          </div>

          <div className="attendance-student-grid">
            {visibleStudents.map((student) => {
              const status=statusMap[student._id];
              const present=["present","late"].includes(status);
              const prior=priorById[student._id];
              return (
                <button
                  key={student._id}
                  className={`attendance-student-card ${present ? "is-present" : status==="absent" ? "is-absent" : ""}`}
                  onClick={() => toggle(student._id)}
                  disabled={!editable||["late","excused"].includes(status)}
                  title={student.user?.name}
                  aria-pressed={!present}
                >
                  <span>{student.rollNumber}</span>
                  <small>{translate(({present:"Present",absent:"Absent",late:"Late arrival",excused:"Excused leave"})[status]||"Not marked")}</small>
                  {prior?.previousPeriod&&<small>{translate(({present:"Present",absent:"Absent",late:"Late arrival",excused:"Excused leave"})[prior.previousStatus])} · P{prior.previousPeriod}</small>}
                  {prior?.dayStatus&&<small>{translate(({present:"Present",absent:"Absent",late:"Late arrival",partial:"Partial attendance",excused:"Excused leave"})[prior.dayStatus])} · {translate("Daily attendance")}</small>}
                </button>
              );
            })}
            {students.length === 0 && <p><LocalizedText>No students found for this class.</LocalizedText></p>}
            {students.length > 0 && visibleStudents.length === 0 && <p><LocalizedText>No students match that search.</LocalizedText></p>}
          </div>

          <button className="btn btn-primary" onClick={handleSave} disabled={saving || students.length === 0 || !editable}>
            <LocalizedText>{saving ? uiTranslate("Saving...") : alreadyMarked ? uiTranslate("Update Attendance") : uiTranslate("Save Attendance")}</LocalizedText>
          </button>
        </>
      )}
    </DashboardLayout>
  );
};

export default FacultyAttendance;
