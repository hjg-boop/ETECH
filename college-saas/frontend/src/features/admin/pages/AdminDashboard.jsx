import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import DashboardLayout from "../../../layouts/DashboardLayout";
import WorkspaceIcon, { navigationIcon } from "../../../components/ui/WorkspaceIcon";
import api, { apiErrorMessage } from "../../../services/api";
import { useTenant } from "../../../context/TenantContext";

const money = (n) => `₹${Number(n).toLocaleString("en-IN")}`;
const dateFormat = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });
const weekFormat = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const countLabels = {
  totalStudents: "All students", totalFaculty: "Faculty", totalDepartments: "Departments", totalBranches: "Branches",
  totalActiveSubjects: "Subjects", totalHods: "HODs", totalSections: "Sections",
};
const workflows = [
  ["Review mid results", "Open the mid-result review and publishing queue.", "/admin/mid-results", "file"],
  ["Review student promotions", "Check eligible students and prepare a promotion batch.", "/admin/student-promotion", "history"],
  ["View fee reports", "Review collections and outstanding balances.", "/admin/reports", "wallet"],
];
const quickLinks = [
  ["Students", "/admin/students"], ["Faculty", "/admin/faculty"], ["Departments", "/admin/departments"],
  ["Subjects", "/admin/subjects"], ["Exams", "/admin/exams"], ["Notices", "/admin/notices"],
];
const humanize = (value) => (value || "").replace(/[:._-]+/g, " ").replace(/^\w/, (letter) => letter.toUpperCase());

export default function AdminDashboard() {
  const { tenant } = useTenant();
  const [stats, setStats] = useState(null);
  const [activity, setActivity] = useState(null);
  const [error, setError] = useState("");
  const [activityError, setActivityError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api.get("/dashboard/admin-stats", { signal: controller.signal })
      .then((res) => setStats(res.data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    api.get("/activity-logs", { params: { limit: 5 }, signal: controller.signal })
      .then((res) => setActivity(res.data.data.logs))
      .catch((err) => { if (!controller.signal.aborted) setActivityError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, []);

  const fees = stats?.fees;
  const attendance = (stats?.weeklyAttendance || []).map((row) => ({
    label: weekFormat.format(new Date(row.week)),
    percentage: row.total ? Math.round(row.present / row.total * 1000) / 10 : null,
  }));
  const headline = [
    ["Active students", stats?.activeStudents, "users"], ["Active staff", stats?.activeStaff, "person"],
    ["Fees due", fees && money(fees.totalPending), "wallet"],
  ];
  const feePercent = fees?.totalExpected ? Math.max(0, Math.min(100, Math.round(fees.totalCollected / fees.totalExpected * 100))) : 0;

  return <DashboardLayout title="Overview">
    <header className="page-header">
      <div><h2>College Admin</h2><p>{[tenant?.name, fees?.academicYear && `Academic year ${fees.academicYear}`].filter(Boolean).join(" · ")}</p></div>
      <Link to="/admin/students?import=students" className="btn btn-primary"><WorkspaceIcon name="upload" /> Import Students</Link>
    </header>
    {error && <p className="form-error" role="alert">{error}</p>}
    {!stats && !error && <p role="status">Loading college overview…</p>}
    <section className="campus-kpis" aria-label="College summary">
      {headline.map(([label, value, icon]) => <div key={label} className="card campus-kpi">
        <span className="campus-icon-tile"><WorkspaceIcon name={icon} size={24} /></span>
        <div><span>{label}</span><strong>{value ?? "—"}</strong></div>
      </div>)}
    </section>
    <div className="campus-overview-grid">
      <section className="card campus-panel">
        <h3>Attendance Trend</h3>
        <p>Share of recorded student marks present · Last 6 weeks. Opening balances count only in a week that contains their entire dated range.</p>{stats?.openingAttendance?.held>0&&<p>Historical opening balance (all terms): {stats.openingAttendance.attended} / {stats.openingAttendance.held} attended.</p>}
        {attendance.some((row) => row.percentage !== null) ? <>
          <div className="campus-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={attendance} margin={{ left: 0, right: 14, top: 15, bottom: 5 }} accessibilityLayer>
                <CartesianGrid stroke="var(--dash-border)" vertical={false} />
                <XAxis dataKey="label" tick={{ fill: "var(--dash-muted)", fontSize: 12 }} tickMargin={8} />
                <YAxis width={48} domain={[0, 100]} tickFormatter={(value) => `${value}%`} tick={{ fill: "var(--dash-muted)", fontSize: 12 }} />
                <Tooltip formatter={(value) => [`${value}%`, "Present"]} contentStyle={{ background: "var(--dash-surface)", borderColor: "var(--dash-border)" }} />
                <Area isAnimationActive={false} dataKey="percentage" type="linear" stroke="var(--dash-accent)" fill="var(--dash-soft)" strokeWidth={2.5} dot={{ r: 4, fill: "var(--dash-accent)" }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <ul className="sr-only">{attendance.map(({ label, percentage }) => <li key={label}>{label}: {percentage == null ? "No records" : `${percentage}% present`}</li>)}</ul>
        </> : <p className="campus-empty">{stats ? "No attendance recorded for this period." : error ? "Attendance data unavailable." : "Loading attendance…"}</p>}
      </section>
      <section className="card campus-panel">
        <h3>Tasks</h3>
        <ul className="campus-task-list">{workflows.map(([label, description, path, icon]) => <li key={path}>
          <Link to={path} className="campus-row-link"><span className="campus-icon-tile"><WorkspaceIcon name={icon} /></span>
            <div><strong>{label}</strong><small>{description}</small></div><WorkspaceIcon name="next" size={16} />
          </Link>
        </li>)}</ul>
      </section>
    </div>
    <section className="card campus-panel campus-activity">
      <h3>Recent Activity</h3>
      {activity?.length ? <div className="table-wrap"><table className="data-table">
        <thead><tr><th scope="col">Date &amp; Time</th><th scope="col">Action</th><th scope="col">Module</th><th scope="col">By</th></tr></thead>
        <tbody>{activity.map((row) => <tr key={row._id || row.id}>
          <td>{dateFormat.format(new Date(row.createdAt))}</td><td>{humanize(row.action)}</td><td>{humanize(row.module)}</td>
          <td>{row.userName || humanize(row.role) || "System"}</td>
        </tr>)}</tbody>
      </table></div> : <p className="campus-empty">{activityError || (activity ? "No activity recorded yet." : "Loading activity…")}</p>}
    </section>
    {stats && <div className="campus-overview-grid">
      <section className="card campus-panel">
        <h3>College totals</h3>
        <dl className="campus-detail-list">{Object.entries(countLabels).map(([key, label]) => <div key={key}><dt>{label}</dt><dd>{stats[key]}</dd></div>)}</dl>
      </section>
      {fees && <section className="card campus-panel">
        <h3>Fee Collection</h3>
        <dl className="campus-detail-list">
          <div><dt>Collected</dt><dd>{money(fees.totalCollected)}</dd></div>
          <div><dt>Expected</dt><dd>{money(fees.totalExpected)}</dd></div>
        </dl>
        <progress className="campus-progress" value={feePercent} max={100} aria-label="Fee collection progress" />
        <p>{feePercent}% collected</p>
      </section>}
    </div>}
    <section className="portal-section">
      <div className="portal-section-heading"><h3>Quick access</h3></div>
      <div className="portal-quick-grid">{quickLinks.map(([label, path]) => <Link key={path} to={path} className="portal-quick-card">
        <span className="campus-icon-tile"><WorkspaceIcon name={navigationIcon(label)} /></span>{label}
      </Link>)}</div>
    </section>
  </DashboardLayout>;
}
