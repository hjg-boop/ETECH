import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../layouts/DashboardLayout";
import WorkspaceIcon, { navigationIcon } from "../../components/WorkspaceIcon";
import api, { apiErrorMessage } from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import { formatClassTime } from "../../utils/timetableDisplay";

const collegeTime = "Asia/Kolkata";
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "long", timeZone: collegeTime });
const activities = [
  ["Subjects", "subjects"], ["Assignments", "assignments"], ["Exams", "exams"],
  ["Mid Results", "mid-results"], ["Fees", "fees"], ["Study materials", "materials"],
];

function useStudentData(paths) {
  const [data, setData] = useState({});
  const [errors, setErrors] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    for (const [key, path] of Object.entries(paths)) {
      api.get(path, { signal: controller.signal }).then((res) => {
        setData((current) => ({ ...current, [key]: res.data.data }));
      }).catch((error) => {
        if (!controller.signal.aborted) setErrors((current) => ({ ...current, [key]: apiErrorMessage(error) }));
      });
    }
    return () => controller.abort();
  }, [paths]);
  return { data, errors };
}

const homePaths = {
  profile: "/students/me", notices: "/notices", fees: "/fees/mine", attendance: "/attendance/mine",
  timetable: "/timetable/mine", mid: "/mid-results/mine/available", promotions: "/students/me/promotions",
};
const historyPaths = { profile: homePaths.profile, promotions: homePaths.promotions };

function StudentHero({ profile, history = false }) {
  const { user } = useAuth();
  return <header className="campus-student-hero">
    <div>
      <h2>{history ? user.name : `Hi, ${user.name.split(" ")[0]}`}</h2>
      <p>{["Student", profile?.branch?.code, profile?.year && `Year ${profile.year}`, profile?.rollNumber].filter(Boolean).join(" · ")}</p>
    </div>
    <Link className="campus-icon-tile" to="/student/profile" aria-label="Student profile"><WorkspaceIcon name={history ? "person" : "cap"} size={31} /></Link>
  </header>;
}

function PanelHeading({ title, icon }) {
  return <div className="campus-panel-heading"><span className="campus-heading-icon"><WorkspaceIcon name={icon} /></span><h3>{title}</h3></div>;
}

export default function StudentDashboard() {
  const { data, errors } = useStudentData(homePaths);
  const { profile, notices, fees, attendance, timetable, mid, promotions } = data;
  const today = new Intl.DateTimeFormat("en-IN", { weekday: "long", timeZone: collegeTime }).format(new Date());
  const classes = (timetable || []).filter((slot) => slot.day === today).sort((a, b) => a.startTime.localeCompare(b.startTime));
  const fee = fees?.[0];
  const result = mid?.[0];
  const latestPromotion = promotions?.[0];

  return <DashboardLayout title="Overview">
    <div className="campus-student-page">
      <StudentHero profile={profile} />
      {errors.profile && <p className="form-error" role="alert">{errors.profile}</p>}
      <section className="card campus-panel">
        <PanelHeading title="Today’s Classes" icon="calendar" />
        {classes.length ? <ul className="campus-class-list">{classes.map((slot) => <li key={slot._id}>
          <time className="campus-badge" dateTime={slot.startTime}>{formatClassTime(slot.startTime)}</time>
          <div><strong>{slot.subject?.subjectName || slot.subject?.subjectCode || "Class"}</strong>{slot.room && <small> · {slot.room}</small>}</div>
        </li>)}</ul> : <p className="campus-empty">{errors.timetable || (timetable ? "No classes scheduled today." : "Loading today’s classes…")}</p>}
        <Link className="campus-row-link" to="/student/timetable"><div>Weekly timetable</div><WorkspaceIcon name="next" size={16} /></Link>
      </section>

      <div className="campus-student-stats">
        <Link to="/student/attendance" className="card campus-kpi"><span className="campus-icon-tile"><WorkspaceIcon name="users" /></span>
          <div><span>Attendance</span><strong>{attendance?.subjects?.length ? `${attendance.overall}%` : "—"}</strong></div>
        </Link>
        <Link to="/student/fees" className="card campus-kpi"><span className="campus-icon-tile"><WorkspaceIcon name="wallet" /></span>
          <div><span>Fee due</span><strong>{fee ? `₹${(fee.totalAmount - fee.paidAmount).toLocaleString("en-IN")}` : "—"}</strong></div>
        </Link>
      </div>

      <section className="card campus-panel">
        <PanelHeading title="Published Mid Results" icon="file" />
        <Link className="campus-row-link" to="/student/mid-results">
          <div>{result ? <><strong>{result.examType} · Semester {result.semester}</strong><small><span className="campus-badge">Published</span></small></> : errors.mid || (mid ? "No mid results published yet." : "Loading results…")}</div>
          <WorkspaceIcon name="next" size={16} />
        </Link>
      </section>
      <section className="card campus-panel">
        <PanelHeading title="Year Promotion History" icon="history" />
        <Link className="campus-row-link" to="/student/promotion-history">
          <div>{latestPromotion ? <><strong>Year {latestPromotion.fromYear} → Year {latestPromotion.toYear}</strong><small>{dateFormat.format(new Date(latestPromotion.promotedAt))}</small></> : "View your year changes"}</div>
          <WorkspaceIcon name="next" size={16} />
        </Link>
      </section>

      <section className="portal-section">
        <div className="portal-section-heading"><h3>Quick access</h3></div>
        <div className="portal-quick-grid">
          {activities.map(([label, path]) => <Link key={path} to={`/student/${path}`} className="portal-quick-card">
            <span className="campus-icon-tile"><WorkspaceIcon name={navigationIcon(label)} /></span>{label}
          </Link>)}
        </div>
      </section>
      <section className="card campus-panel">
        <PanelHeading title="Latest Notices" icon="bell" />
        {notices?.slice(0, 5).map((notice) => <Link key={notice._id} to="/student/notices" className="campus-row-link">
          <div><strong>{notice.title}</strong><small>{dateFormat.format(new Date(notice.createdAt))}</small></div><WorkspaceIcon name="next" size={16} />
        </Link>)}
        {!notices?.length && <p className="campus-empty">{errors.notices || (notices ? "No notices yet." : "Loading notices…")}</p>}
      </section>
    </div>
  </DashboardLayout>;
}

export function StudentPromotionHistory() {
  const { data, errors } = useStudentData(historyPaths);
  return <DashboardLayout title="Year Promotion History">
    <div className="campus-student-page">
      <StudentHero profile={data.profile} history />
      <PanelHeading title="Year Promotion History" icon="history" />
      {errors.promotions && <p className="form-error" role="alert">{errors.promotions}</p>}
      {!errors.promotions && !data.promotions && <p role="status">Loading year promotions…</p>}
      {data.promotions?.length === 0 && <p className="card campus-panel">No year promotions have been recorded yet.</p>}
      <ul className="campus-history">
        {data.promotions?.map((entry) => <li key={entry.id}>
          <div>
            <strong>Year {entry.fromYear} → Year {entry.toYear}</strong>
            <small>{dateFormat.format(new Date(entry.promotedAt))} · {entry.academicYear}</small>
            <small>Semester {entry.fromSemester} → {entry.toSemester} · Section {entry.toSection}</small>
          </div>
          <span className="campus-badge">Completed</span>
        </li>)}
      </ul>
    </div>
  </DashboardLayout>;
}
