import React, { useEffect, useState } from "react";
import api, { apiErrorMessage } from "../../services/api";

export default function LibraryCopies({ book, mutate }) {
  const path = `/library/books/${book._id}/copies`;
  const [query, setQuery] = useState("");
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [pending, setPending] = useState("");
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setError("");
      api.get(path, { params: { search: query, offset }, signal: controller.signal })
        .then(({ data }) => setResult(data.data))
        .catch((failure) => { if (!controller.signal.aborted) setError(apiErrorMessage(failure)); });
    }, 180);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [path, offset, query, revision]);

  function register(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const barcodes = new FormData(form).get("barcodes").split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    mutate(async () => {
      await api.post(path, { barcodes });
      setOffset(0);
      setRevision((value) => value + 1);
    }, "Copies registered.", form);
  }

  return <section aria-label={`Copies of ${book.title}`}>
    <h3>Copy inventory · {book.title}</h3>
    {!book.trackCopies && <p>Close open loans, then register all {book.totalCopies} existing copies together to start barcode tracking.</p>}
    <form onSubmit={register}>
      <label>Barcodes, one per line<textarea rows={4} name="barcodes" required /></label>
      <button type="submit" className="btn btn-primary">Register copies</button>
    </form>
    {book.trackCopies && <label>Find a copy<input type="search" value={query} maxLength={80} onChange={(event) => {
      setQuery(event.target.value); setOffset(0);
    }} /></label>}
    {error && <p role="alert">{error}</p>}
    {result?.items.map((copy) => <article className="campus-row" key={copy.id}>
      <strong>{copy.barcode}</strong><p>{copy.state}</p>
      {copy.state !== "issued" && <button type="button" className="btn btn-secondary" onClick={() => setPending(pending === copy.id ? "" : copy.id)}>
        {pending === copy.id ? "Cancel" : "Change condition"}
      </button>}
      {pending === copy.id && <form onSubmit={(event) => {
        event.preventDefault();
        const fields = Object.fromEntries(new FormData(event.currentTarget));
        mutate(async () => {
          await api.patch(`${path}/${copy.id}`, fields);
          setPending("");
          setRevision((value) => value + 1);
        }, "Copy condition updated.");
      }}>
        <label>Condition<select name="state" required defaultValue=""><option value="">Choose condition</option>
          {["available", "damaged", "lost"].filter((state) => state !== copy.state).map((state) => <option key={state} value={state}>{state}</option>)}
        </select></label>
        <label>Reason<input name="reason" maxLength={240} required /></label>
        <button type="submit" className="btn btn-primary">Save condition</button>
      </form>}
    </article>)}
    <div className="campus-actions">
      {offset > 0 && <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset - 25)}>Previous</button>}
      {result?.hasMore && <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset + 25)}>Next</button>}
    </div>
  </section>;
}
