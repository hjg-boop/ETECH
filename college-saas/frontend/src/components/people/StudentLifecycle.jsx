import React, { useEffect, useState } from "react";
import Modal from "../ui/Modal";
import api, { apiErrorMessage } from "../../services/api";

const labels = {
  advance_semester: "Advance within this year",
  detain: "Record detention",
  resume: "End detention",
  withdraw: "Record withdrawal",
  transfer_out: "Record transfer out",
  readmit: "Readmit student",
  graduate: "Record graduation",
};
const statusLabels = { active: "Active", detained: "Detained", discontinued: "Discontinued", alumni: "Alumni" };
const actions = {
  active: ["advance_semester", "detain", "graduate", "withdraw", "transfer_out"],
  detained: ["resume", "withdraw", "transfer_out"],
  discontinued: ["readmit"],
  alumni: [],
};
const time = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" });

export default function StudentLifecycle({ student, onClose, onChanged }) {
  const path = `/students/${student._id}/lifecycle`;
  const [history, setHistory] = useState(null);
  const [offset, setOffset] = useState(0);
  const [action, setAction] = useState("");
  const [revision, setRevision] = useState(0);
  const lifecycle = history?.student;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { params: { offset }, signal: controller.signal }).then(({ data }) => setHistory(data.data))
      .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); });
    return () => controller.abort();
  }, [path, offset, revision]);

  const available = !lifecycle ? [] : actions[lifecycle.studentStatus].filter((item) => {
    if (item === "advance_semester") return lifecycle.semester < lifecycle.year * (lifecycle.branch.termsPerYear || 2);
    if (item === "graduate") return lifecycle.year === lifecycle.branch.totalYears && lifecycle.semester === lifecycle.branch.totalYears * (lifecycle.branch.termsPerYear || 2);
    return true;
  });

  async function save(event) {
    event.preventDefault();
    if (busy || !action || !lifecycle) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const fields = Object.fromEntries(new FormData(event.currentTarget));
      await api.post(path, { ...fields, action, expectedUpdatedAt: lifecycle.updatedAt });
      setAction("");
      setHistory(null);
      setOffset(0);
      setRevision((value) => value + 1);
      setMessage("Lifecycle action recorded.");
      onChanged();
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  return <Modal title={`Student lifecycle · ${student.rollNumber}`} onClose={() => { if (!busy) onClose(); }}>
    {error && <p className="form-error" role="alert">{error}</p>}
    {message && <p role="status">{message}</p>}
    {!history && !error && <p role="status">Loading lifecycle record…</p>}
    {lifecycle && <>
      <p><strong>{student.user?.name}</strong> · {statusLabels[lifecycle.studentStatus]} · Year {lifecycle.year}, semester {lifecycle.semester}</p>
      <p>These decisions update the academic record. Portal login access is managed separately.</p>
      {available.length > 0 && <form onSubmit={save}>
        <div className="field"><label htmlFor="student-lifecycle-action">Action</label>
          <select id="student-lifecycle-action" value={action} onChange={(event) => setAction(event.target.value)} disabled={busy} required>
            <option value="">Choose an action</option>
            {available.map((item) => <option key={item} value={item}>{labels[item]}</option>)}
          </select>
        </div>
        {action && <fieldset disabled={busy}>
          <div className="field"><label htmlFor="lifecycle-reason">Approved decision or reference</label>
            <input id="lifecycle-reason" name="reason" required maxLength={300} />
          </div>
          {action === "transfer_out" && <div className="field"><label htmlFor="lifecycle-destination">Destination institution</label>
            <input id="lifecycle-destination" name="destination" required maxLength={160} />
          </div>}
          {action === "advance_semester" && <div className="field"><label htmlFor="lifecycle-section">Destination section</label>
            <input id="lifecycle-section" name="section" required maxLength={80} defaultValue={lifecycle.section} />
          </div>}
          <button type="submit" className="btn btn-primary">{busy ? "Recording…" : labels[action]}</button>
        </fieldset>}
      </form>}
      <h3>Decision history</h3>
      {!history.items.length && <p>No lifecycle decisions recorded.</p>}
      <ul>{history.items.map(({ id, action: item, userName, createdAt, meta }) => <li key={id}>
        <strong>{labels[item] || item}</strong> · {time.format(new Date(createdAt))}{userName && ` · ${userName}`}
        <div>{meta?.reason}{meta?.destination && ` · ${meta.destination}`}</div>
      </li>)}</ul>
      <div className="campus-actions">
        {offset > 0 && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setOffset(offset - 25)}>Previous</button>}
        {history.hasMore && <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setOffset(offset + 25)}>Next</button>}
      </div>
    </>}
  </Modal>;
}
