import { useEffect, useState } from "react";
import api, { apiErrorMessage } from "../../../services/api";
export function useExitList(path, externalRevision) {
  const [data, setData] = useState(null);
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { params: { offset }, signal: controller.signal })
      .then(({ data }) => setData(data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [path, offset, revision, externalRevision]);
  async function change(method, url, input) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await api[method](url, input);
      setNotice(result.data.message);
      setRevision((value) => value + 1);
      return true;
    } catch (err) {
      setError(apiErrorMessage(err));
      return false;
    } finally { setBusy(false); }
  }
  return { data, offset, setOffset, error, notice, busy, change, revision, refresh: () => setRevision((value) => value + 1) };
}

export function Rows({ records, children }) {
  if (!records.data && !records.error) return <p role="status">Loading…</p>;
  return <>
    {records.notice && <p role="status">{records.notice}</p>}
    {records.error && <p role="alert">{records.error}</p>}
    {records.data?.items.length === 0 && <p>No records to display.</p>}
    {records.data?.items.map(children)}
    {(records.offset > 0 || records.data?.hasMore) && <div className="campus-actions">
      <button className="btn btn-secondary" disabled={!records.offset || records.busy} onClick={() => records.setOffset(records.offset - 25)}>Previous</button>
      <button className="btn btn-secondary" disabled={!records.data?.hasMore || records.busy} onClick={() => records.setOffset(records.offset + 25)}>Next</button>
    </div>}
  </>;
}

