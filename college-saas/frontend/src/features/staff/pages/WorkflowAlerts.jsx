import { useExitList } from "./EmploymentShared";

export default function WorkflowAlerts({ type, title }) {
  const alerts = useExitList(`/notifications?type=${type}`);
  const unread = alerts.data?.notifications.filter(({ read }) => !read);
  return <section>
    <h3>{title}{alerts.data?.unreadCount ? ` (${alerts.data.unreadCount} unread)` : ""}</h3>
    {alerts.error && <p role="alert">{alerts.error}</p>}
    {unread?.length === 0 && <p>No unread alerts.</p>}
    {unread?.map((alert) => <article className="campus-row" key={alert.id}>
      <strong>{alert.title}</strong><p>{alert.message}</p>
      <button className="btn btn-secondary" type="button" disabled={alerts.busy}
        onClick={() => alerts.change("put", `/notifications/${alert.id}/read`)}>Mark as read</button>
    </article>)}
  </section>;
}
