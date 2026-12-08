import { useEffect, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import axios from "axios";
import { apiErrorMessage } from "../../services/api";
import "../../styles/campus-facilities.css";

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api" });

export default function ApplyForCollegeJob() {
  const { tenant, requisitionId } = useParams();
  const token = useLocation().hash.slice(1);
  const [opening, setOpening] = useState(null);
  const [error, setError] = useState("");
  const [sent, setSent] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    api.post("/hiring/public/preview", { requisitionId, token }, { headers: { "X-Tenant": tenant }, signal: controller.signal })
      .then(({ data }) => setOpening(data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [tenant, requisitionId, token]);

  async function submit(event) {
    event.preventDefault();
    const details = Object.fromEntries(new FormData(event.currentTarget));
    setError("");
    setBusy(true);
    try {
      const { data } = await api.post("/hiring/public/apply", { ...details, requisitionId, token }, { headers: { "X-Tenant": tenant } });
      setSent(data.message);
    } catch (err) { setError(apiErrorMessage(err)); }
    finally { setBusy(false); }
  }

  return <main className="campus-facility" style={{ maxWidth: 760, margin: "2rem auto", padding: "1rem" }}>
    <h1>{opening ? opening.title : "College job application"}</h1>
    {opening && <p>{opening.college} · {opening.department}</p>}
    {error && <p role="alert">{error}</p>}
    {sent && <p role="status">{sent}</p>}
    {!opening && !error && <p>Loading application…</p>}
    {opening && !sent && <form onSubmit={submit}>
      <label>Full name<input name="name" autoComplete="name" maxLength={120} required /></label>
      <label>Email<input name="email" type="email" autoComplete="email" maxLength={254} required /></label>
      <label>Phone (optional)<input name="phone" type="tel" autoComplete="tel" maxLength={32} /></label>
      <label>Relevant experience<textarea name="notes" required maxLength={2000} rows={6} /></label>
      <button className="btn btn-primary" disabled={busy}>Submit application</button>
    </form>}
  </main>;
}
