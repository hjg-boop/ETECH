import LibraryCopies from "../../../components/campus/LibraryCopies";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { useTenant } from "../../../context/TenantContext";
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/campus-facilities.css";

const get = (path) => api.get(path).then((response) => response.data.data);
const values = (event) => Object.fromEntries(new FormData(event.currentTarget));
const date = (value) => value ? new Date(value).toLocaleDateString("en-IN") : "—";
const statusText = (status) => String(status || "").replaceAll("_", " ");

function Field({ label, name, ...props }) {
  return <label>{label}<input name={name} {...props} /></label>;
}

function StudentSelect({ feature, excluded = [] }) {
  const [search, setSearch] = useState("");
  const [students, setStudents] = useState([]);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!search.trim()) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      api.get(`/${feature}/students`, { params: { search }, signal: controller.signal })
        .then(({ data }) => setStudents(data.data))
        .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    }, 200);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [feature, search]);
  return <>
    <label>Find student by name or roll number
      <input type="search" value={search} onChange={(event) => {
        setSearch(event.target.value);
        setStudents([]);
        setError("");
      }} />
    </label>
    {error && <p role="alert">{error}</p>}
    <label>Student<select key={search} name="studentId" required defaultValue="">
      <option value="" disabled>{!search.trim() ? "Enter a name or roll number" : "Select a matching student"}</option>
      {students.filter((student) => !excluded.includes(student._id)).map((student) =>
        <option key={student._id} value={student._id}>{student.rollNumber} · {student.user?.name}</option>
      )}
    </select></label>
  </>;
}

function Facility({ feature, title, load, children }) {
  const { hasFeature } = useTenant();
  const enabled = hasFeature(feature);
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    load().then((result) => { if (active) setData(result); })
      .catch((err) => { if (active) setError(apiErrorMessage(err)); });
    return () => { active = false; };
  }, [enabled, load]);

  const mutate = async (request, success, form) => {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await request();
      form?.reset();
      setMessage(success);
      setData(await load());
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return <DashboardLayout title={title}>
    <div className="campus-facility">
      <h2>{title}</h2>
      {!enabled && <p>This feature is unavailable on your college’s current plan.</p>}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      {enabled && !data && !error && <p role="status">Loading…</p>}
      {enabled && data && <fieldset disabled={busy}>{children(data, mutate)}</fieldset>}
    </div>
  </DashboardLayout>;
}

const adminHostel = () => Promise.all([get("/hostel"), get("/hostel/complaints"), get("/hostel/service-checks")]);
const studentHostel = () => Promise.all([get("/hostel/mine"), get("/hostel/complaints/mine")]);
const adminLibrary = () => Promise.all([get("/library/books"), get("/library/issues")]);
const studentLibrary = () => Promise.all([get("/library/books"), get("/library/issues/mine")]);

function HostelChecks({initial}) {
  const [data,setData]=useState(initial),[error,setError]=useState(""),[busy,setBusy]=useState(false);
  useEffect(()=>setData(initial),[initial]);
  async function load(page){
    setBusy(true);setError("");
    try{setData(await get(`/hostel/service-checks?page=${page}`));}catch(e){setError(apiErrorMessage(e));}finally{setBusy(false);}
  }
  return <section><h3>Residence and hostel fee checks</h3>{error&&<p className="form-error">{error}</p>}
    {!data?.items?.length?<p>No inconsistencies on this page.</p>:<ul className="service-warning-list">{data.items.map(row=><li key={row.id}><strong>{row.rollNumber} · {row.name}</strong><ul>{row.warnings.map(w=><li key={w}>{w}</li>)}</ul></li>)}</ul>}
    <div className="form-actions"><button className="btn btn-secondary" disabled={busy||data?.page<=1} onClick={()=>load(data.page-1)}>Previous</button><button className="btn btn-secondary" disabled={busy||!data?.hasMore} onClick={()=>load(data.page+1)}>Next</button></div>
  </section>;
}

export function AdminHostel({ title = "Hostel" }) {
  return <Facility feature="hostel" title={title} load={adminHostel}>
    {([hostels, complaints, checks], mutate) => <>
      <HostelChecks initial={checks} />
      <section><h3>Add hostel</h3><form onSubmit={(event) => {
        event.preventDefault();
        const body = values(event);
        mutate(() => api.post("/hostel", body), "Hostel added.", event.currentTarget);
      }}>
        <Field label="Hostel name" name="name" required />
        <label>Type<select name="type"><option>Boys</option><option>Girls</option></select></label>
        <Field label="Warden" name="warden" />
        <Field label="Warden phone" name="wardenPhone" type="tel" />
        <button className="btn btn-primary">Add hostel</button>
      </form></section>
      <section><h3>Rooms and allocations</h3>
        {!hostels.length && <p>No hostels added.</p>}
        {hostels.map((hostel) => <article key={hostel._id}>
          <h4>{hostel.name} · {hostel.type}</h4>
          <form onSubmit={(event) => {
            event.preventDefault();
            const body = values(event);
            mutate(() => api.post(`/hostel/${hostel._id}/rooms`, { ...body, capacity: Number(body.capacity) }), "Room added.", event.currentTarget);
          }}>
            <Field label="Room number" name="roomNumber" required />
            <Field label="Capacity" name="capacity" type="number" min="1" defaultValue="2" required />
            <button className="btn btn-secondary">Add room</button>
          </form>
          {hostel.rooms.map((room) => <div className="campus-row" key={room._id}>
            <strong>Room {room.roomNumber} · {room.occupants.length}/{room.capacity} occupied</strong>
            {!!room.occupants.length && <p>{room.occupants.map((occupant) => occupant.rollNumber).join(", ")}</p>}
            {room.occupants.length < room.capacity && <form onSubmit={(event) => {
              event.preventDefault();
              const body = values(event);
              mutate(() => api.post(`/hostel/${hostel._id}/rooms/${room._id}/allocate`, body), "Student allocated.", event.currentTarget);
            }}>
              <StudentSelect feature="hostel" excluded={room.occupants.map((occupant) => occupant._id)} />
              <button className="btn btn-primary">Allocate student</button>
            </form>}
          </div>)}
        </article>)}
      </section>
      <section><h3>Student complaints</h3>
        {!complaints.length && <p>No complaints submitted.</p>}
        {complaints.map((item) => <div className="campus-row" key={item._id}>
          <strong>{item.subject}</strong><p>{item.student?.user?.name} · {item.hostel?.name}</p><p>{item.description}</p>
          <label>Status<select value={item.status} onChange={(event) => {
            const status = event.target.value;
            mutate(() => api.put(`/hostel/complaints/${item._id}`, { status }), "Complaint status updated.");
          }}><option value="open">Open</option><option value="in_progress">In progress</option><option value="resolved">Resolved</option></select></label>
        </div>)}
      </section>
    </>}
  </Facility>;
}

export function StudentHostel() {
  return <Facility feature="hostel" title="My Hostel" load={studentHostel}>
    {([allocation, complaints], mutate) => <>
      <section><h3>Room allocation</h3>
        {allocation ? <><p><strong>{allocation.hostel.name}</strong> · Room {allocation.room.roomNumber}</p>
          <p>Warden: {allocation.hostel.warden || "—"} {allocation.hostel.wardenPhone || ""}</p></> : <p>You don’t have a hostel room allocation.</p>}
      </section>
      {!!allocation && <section><h3>Submit a complaint</h3><form onSubmit={(event) => {
        event.preventDefault();
        const body = values(event);
        mutate(() => api.post("/hostel/complaints", body), "Complaint submitted.", event.currentTarget);
      }}>
        <Field label="Subject" name="subject" required />
        <label>Description<textarea name="description" rows="3" /></label>
        <button className="btn btn-primary">Submit complaint</button>
      </form></section>}
      <section><h3>My complaints</h3>
        {!complaints.length && <p>No complaints submitted.</p>}
        {complaints.map((item) => <div className="campus-row" key={item._id}>
          <strong>{item.subject}</strong><p>{statusText(item.status)} · {date(item.createdAt)}</p><p>{item.description}</p>
        </div>)}
      </section>
    </>}
  </Facility>;
}

function Catalog({ books, renderActions }) {
  const [query, setQuery] = useState("");
  const term = query.trim().toLowerCase();
  const matches = books.filter((book) => [book.title, book.author, book.isbn].some((value) => String(value || "").toLowerCase().includes(term)));
  return <section><h3>Book catalog</h3>
    <label>Search by title, author or ISBN<input value={query} onChange={(event) => setQuery(event.target.value)} type="search" /></label>
    {!matches.length && <p>No matching books.</p>}
    {matches.map((book) => <div className="campus-row" key={book._id}>
      <strong>{book.title}</strong><p>{[book.author, book.isbn, book.category, book.shelfLocation].filter(Boolean).join(" · ")}</p>
      <p>{book.availableCopies} of {book.totalCopies} copies available</p>
      {renderActions?.(book)}
    </div>)}
  </section>;
}

function LoanExport() {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function exportReport(event) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      const params = Object.fromEntries([...new FormData(event.currentTarget)].filter(([, value]) => value));
      const { data } = await api.get("/library/issues/export", { params, responseType: "blob" });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "library-loans.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      let message = apiErrorMessage(failure);
      try { message = JSON.parse(await failure.response.data.text()).message || message; } catch { /* Use the request error */ }
      setError(message);
    } finally { setBusy(false); }
  }

  return <details>
    <summary>Export loan report</summary>
    <form onSubmit={exportReport}>
      <label>Loan status<select name="status">
        <option value="">All loans</option><option value="issued">On loan</option>
        <option value="overdue">Overdue</option><option value="returned">Returned</option><option value="damaged">Damaged</option><option value="lost">Lost</option>
      </select></label>
      <Field label="Issued from" name="from" type="date" />
      <Field label="Issued through" name="to" type="date" />
      <button type="submit" className="btn btn-secondary" disabled={busy}>Download CSV</button>
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
  </details>;
}

function Loans({ issues, mutate }) {
  const [renewing, setRenewing] = useState("");
  const [closing, setClosing] = useState("");
  const [settling, setSettling] = useState("");
  const [filter, setFilter] = useState("");
  const today = new Intl.DateTimeFormat("sv-SE", { dateStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date());
  const status = (issue) => issue.status === "issued" && issue.dueDate.slice(0, 10) < today ? "overdue" : issue.status;
  const visible = issues.filter((issue) => !filter || status(issue) === filter);
  return <section><h3>{mutate ? "Loan records" : "My borrowed books"}</h3>
    {mutate && <>
      <LoanExport />
      <label>Filter loans<select value={filter} onChange={(event) => setFilter(event.target.value)}>
        <option value="">All loans</option><option value="issued">On loan</option>
        <option value="overdue">Overdue</option><option value="returned">Returned</option><option value="damaged">Damaged</option><option value="lost">Lost</option>
      </select></label>
    </>}
    {!visible.length && <p>No matching borrowing records.</p>}
    {visible.map((issue) => <div className="campus-row" key={issue._id}>
      <strong>{issue.book?.title || "Book"}</strong>
      {issue.copy?.barcode && <p>Copy {issue.copy.barcode}</p>}
      {issue.finePaise > 0 && <p>Fine ₹{(issue.finePaise / 100).toFixed(2)} · {issue.fineState}{issue.fineReason && ` · ${issue.fineReason}`}</p>}
      {mutate && issue.fineState === "pending" && <button type="button" className="btn btn-secondary" onClick={() => setSettling(settling === issue._id ? "" : issue._id)}>
        {settling === issue._id ? "Cancel" : "Settle fine"}
      </button>}
      {mutate && settling === issue._id && issue.fineState === "pending" && <form onSubmit={(event) => {
        event.preventDefault();
        const body = values(event);
        mutate(async () => {
          await api.patch(`/library/issues/${issue._id}/fine`, body);
          setSettling("");
        }, "Fine updated.");
      }}>
        <label>Outcome<select name="outcome"><option value="paid">Paid</option><option value="waived">Waived</option></select></label>
        <Field label="Receipt reference or waiver reason" name="reference" maxLength={240} required />
        <button type="submit" className="btn btn-primary">Save fine outcome</button>
      </form>}
      <p>{issue.student?.user?.name && `${issue.student.user.name} · `}{statusText(status(issue))} · Due {date(issue.dueDate)}
        {issue.returnDate && ` · Returned ${date(issue.returnDate)}`}</p>
      {mutate && issue.status === "issued" && <>
        <div className="campus-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setRenewing(renewing === issue._id ? "" : issue._id)}>
            {renewing === issue._id ? "Cancel renewal" : "Renew loan"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => {
            setClosing(closing === issue._id ? "" : issue._id);
            setRenewing("");
          }}>{closing === issue._id ? "Cancel close" : "Close loan"}</button>
        </div>
        {closing === issue._id && <form onSubmit={(event) => {
          event.preventDefault();
          const { amount, ...body } = values(event);
          mutate(async () => {
            await api.put(`/library/issues/${issue._id}/return`, { ...body, ...(String(amount || "").trim() ? { finePaise: Math.round(Number(amount) * 100) } : {}) });
            setClosing("");
          }, "Loan closed.");
        }}>
          {issue.copy?.barcode && <label>Condition<select name="condition">
            <option value="available">Returned in good condition</option><option value="damaged">Returned damaged</option><option value="lost">Lost</option>
          </select></label>}
          <Field label="Fine override in ₹ (leave blank for policy amount)" name="amount" type="number" min="0" max="1000000" step=".01" />
          <Field label="Reason for override, loss or damage" name="reason" maxLength={240} />
          <button type="submit" className="btn btn-primary">Save loan outcome</button>
        </form>}
        {renewing === issue._id && closing !== issue._id && <form onSubmit={(event) => {
          event.preventDefault();
          const details = values(event);
          mutate(async () => {
            await api.put(`/library/issues/${issue._id}/renew`, { ...details, expectedDueDate: issue.dueDate.slice(0, 10) });
            setRenewing("");
          }, "Loan renewed.");
        }}>
          <Field label="New due date" name="dueDate" type="date" min={today} required />
          <Field label="Renewal reason" name="reason" maxLength={240} required />
          <button type="submit" className="btn btn-primary">Save renewal</button>
        </form>}
      </>}
    </div>)}
  </section>;
}

function LibraryBulkImport({ mutate }) {
  const [file, setFile] = useState(null);
  const [report, setReport] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [finished, setFinished] = useState(false);
  const base = "/library/books";

  function download(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function template(format) {
    setError("");
    try {
      const { data } = await api.get(`${base}/template/${format}`, { responseType: "blob" });
      download(data, `library-book-import.${format}`);
    } catch (failure) { setError(apiErrorMessage(failure)); }
  }

  async function upload(action) {
    const form = new FormData();
    form.append("file", file);
    const { data } = await api.post(`${base}/bulk/${action}`, form);
    setReport(data.data);
  }

  async function preview(event) {
    event.preventDefault();
    setBusy(true);
    setError("");
    setFinished(false);
    setReport(null);
    try { await upload("preview"); }
    catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); }
  }

  function exportErrors() {
    const csv = ["Row,Book title,Problem"];
    for (const { line, title, error: reason } of report.rows.filter((row) => row.error)) {
      const safeTitle = /^[\s]*[=+@-]/.test(title) ? "'" + title : title;
      csv.push([line, safeTitle, reason].map((value) => '"' + String(value).replaceAll('"', '""') + '"').join(","));
    }
    download(new Blob([csv.join("\r\n")], { type: "text/csv" }), "library-import-errors.csv");
  }

  return <section><h3>Import books in bulk</h3>
    <p>Use the template to add up to 500 catalog titles. Preview the spreadsheet before importing valid rows.</p>
    <div className="campus-actions">
      <button type="button" className="btn btn-secondary" onClick={() => template("xlsx")}>Download Excel template</button>
      <button type="button" className="btn btn-secondary" onClick={() => template("csv")}>Download CSV template</button>
    </div>
    <form onSubmit={preview}>
      <label>Book spreadsheet<input type="file" accept=".csv,.xlsx,.xls" required disabled={busy} onChange={(event) => {
        setFile(event.target.files[0] || null);
        setReport(null);
        setError("");
      }} /></label>
      <button className="btn btn-primary" disabled={busy || !file}>{busy ? "Checking…" : "Preview spreadsheet"}</button>
    </form>
    {error && <p className="form-error" role="alert">{error}</p>}
    {report && <>
      <p role="status">{finished ? `${report.imported} rows imported` : `${report.valid} rows ready`} · {report.rows.length - report.valid} rows need attention</p>
      <div className="campus-actions">
        {!finished && report.valid > 0 && <button type="button" className="btn btn-primary" onClick={() => mutate(async () => {
          await upload("import");
          setFinished(true);
        }, "Catalog import finished. See the row results.")}>Import valid rows</button>}
        {report.rows.some((row) => row.error) && <button type="button" className="btn btn-secondary" onClick={exportErrors}>Download error report</button>}
      </div>
      <details><summary>View row results</summary><ul>{report.rows.map(({ line, title, error: reason }) =>
        <li key={line}>Row {line} · {title || "Untitled"} · {reason || (finished ? "Imported" : "Ready")}</li>)}</ul></details>
    </>}
  </section>;
}

function Reservations({ staff = false, mutate, revision, onChanged }) {
  const base = staff ? "/library/reservations" : "/library/reservations/mine";
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    setError("");
    api.get(base, { params: { offset }, signal: controller.signal })
      .then(({ data }) => setResult(data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [base, offset, revision]);

  function change(request, message) {
    mutate(async () => {
      await request();
      setOffset(0);
      onChanged();
    }, message);
  }

  return <section aria-labelledby="library-reservations">
    <h3 id="library-reservations">{staff ? "Reservation queue" : "My reservations"}</h3>
    {staff && <p>Available copies are held for the earliest reservations for each title.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {!result && !error && <p role="status">Loading reservations…</p>}
    {result?.items.length === 0 && <p>No reservations on this page.</p>}
    {result?.items.map((row) => <div className="campus-row" key={row.id}>
      <strong>{row.book.title}</strong>
      <p>{staff && `${row.student.rollNumber} · ${row.student.user?.name || "Student"} · `}{statusText(row.status)} · {date(row.createdAt)}</p>
      {row.status === "waiting" && <div className="campus-actions">
        {staff && row.book.availableCopies > 0 && <button type="button" className="btn btn-primary" onClick={() =>
          change(() => api.post("/library/issues", { bookId: row.bookId, studentId: row.studentId }), "Reserved book issued for 14 days.")
        }>Issue reserved book</button>}
        <button type="button" className="btn btn-secondary" onClick={() =>
          change(() => api.patch(`${base}/${row.id}/cancel`), "Reservation cancelled.")
        }>Cancel reservation</button>
      </div>}
    </div>)}
    <div className="campus-actions">
      {offset > 0 && <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset - 25)}>Previous</button>}
      {result?.hasMore && <button type="button" className="btn btn-secondary" onClick={() => setOffset(offset + 25)}>Next</button>}
    </div>
  </section>;
}

function LibraryFinePolicy({ mutate }) {
  const [policy, setPolicy] = useState(null);
  useEffect(() => { api.get("/library/fine-policy").then(({ data }) => setPolicy(data.data)).catch(() => setPolicy({ enabled: false, perDayPaise: 0, graceDays: 0, maxFinePaise: null })); }, []);
  if (!policy) return <section><h3>Overdue fine policy</h3><p>Loading policy…</p></section>;
  const save = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const dailyRupees = Number(form.get("perDayRupees") || 0);
    const capInput = String(form.get("maxFineRupees") || "").trim();
    const body = {
      enabled: form.get("enabled") === "on",
      perDayPaise: Math.round(dailyRupees * 100),
      graceDays: Number(form.get("graceDays") || 0),
      maxFinePaise: capInput ? Math.round(Number(capInput) * 100) : null,
    };
    mutate(async () => { const { data } = await api.put("/library/fine-policy", body); setPolicy(data.data); }, "Overdue fine policy saved.");
  };
  return <section><h3>Overdue fine policy</h3><p>Set a college-approved rule. The fine is calculated when a librarian returns an overdue book; existing and future loans use the current rule.</p>
    <form onSubmit={save}>
      <label><input name="enabled" type="checkbox" defaultChecked={policy.enabled} /> Automatically calculate late-return fines</label>
      <Field label="Fine per overdue day (₹)" name="perDayRupees" type="number" min="0" max="100000" step="0.01" defaultValue={(policy.perDayPaise / 100).toFixed(2)} />
      <Field label="Grace days after due date" name="graceDays" type="number" min="0" max="365" step="1" defaultValue={policy.graceDays} />
      <Field label="Maximum fine per loan (₹, optional)" name="maxFineRupees" type="number" min="0.01" max="10000000" step="0.01" defaultValue={policy.maxFinePaise == null ? "" : (policy.maxFinePaise / 100).toFixed(2)} />
      <button className="btn btn-secondary">Save overdue fine policy</button>
    </form>
  </section>;
}

export function AdminLibrary({ title = "Library" }) {
  const [editing, setEditing] = useState(null);
  const [inventoryId, setInventoryId] = useState("");
  const [queueRevision, setQueueRevision] = useState(0);
  const refreshQueue = () => setQueueRevision((value) => value + 1);
  return <Facility feature="library" title={title} load={adminLibrary}>
    {([books, issues], mutate) => <>
      <LibraryBulkImport mutate={mutate} />
      <LibraryFinePolicy mutate={mutate} />
      <section><h3>{editing ? "Edit book" : "Add book"}</h3>
        <form key={editing?._id || "new"} onSubmit={(event) => {
          event.preventDefault();
          const body = values(event);
          if (!editing?.trackCopies) body.totalCopies = Number(body.totalCopies);
          mutate(async () => {
            if (editing) await api.put(`/library/books/${editing._id}`, body);
            else await api.post("/library/books", body);
            setEditing(null);
          }, editing ? "Book updated." : "Book added.", event.currentTarget);
        }}>
          <Field label="Title" name="title" defaultValue={editing?.title || ""} required />
          <Field label="Author" name="author" defaultValue={editing?.author || ""} />
          <Field label="ISBN" name="isbn" defaultValue={editing?.isbn || ""} />
          <Field label="Category" name="category" defaultValue={editing?.category || ""} />
          <Field label="Shelf location" name="shelfLocation" defaultValue={editing?.shelfLocation || ""} />
          {!editing?.trackCopies && <Field label="Total copies" name="totalCopies" type="number" min="0" defaultValue={editing?.totalCopies ?? 1} required />}
          <button className="btn btn-primary">{editing ? "Save book" : "Add book"}</button>
          {editing && <button type="button" className="btn btn-secondary" onClick={() => setEditing(null)}>Cancel</button>}
        </form>
      </section>
      <section><h3>Issue a book</h3>
        <form onSubmit={(event) => {
          event.preventDefault();
          const body = values(event);
          mutate(async () => {
            await api.post("/library/issues", body);
            refreshQueue();
          }, "Book issued.", event.currentTarget);
        }}>
          <label>Book<select name="bookId" required defaultValue=""><option value="" disabled>Select an available book</option>
            {books.filter((book) => book.availableCopies > 0).map((book) => <option key={book._id} value={book._id}>{book.title}</option>)}
          </select></label>
          <StudentSelect feature="library" />
          <Field label="Due date (optional)" name="dueDate" type="date" />
          <Field label="Copy barcode (optional)" name="barcode" maxLength={80} />
          <button className="btn btn-primary">Issue book</button>
        </form>
      </section>
      <Catalog books={books} renderActions={(book) => <div className="campus-actions">
        <button className="btn btn-secondary" onClick={() => setEditing(book)}>Edit</button>
        <button type="button" className="btn btn-secondary" onClick={() => setInventoryId(inventoryId === book._id ? "" : book._id)}>
          {inventoryId === book._id ? "Close inventory" : "Copy inventory"}
        </button>
        <button className="btn btn-secondary" onClick={() => {
          if (window.confirm(`Delete "${book.title}" from the catalog?`)) mutate(() => api.delete(`/library/books/${book._id}`), "Book deleted.");
        }}>Delete</button>
      </div>} />
      {books.some((book) => book._id === inventoryId) && <LibraryCopies key={inventoryId} book={books.find((book) => book._id === inventoryId)} mutate={mutate} />}
      <Reservations staff mutate={mutate} revision={queueRevision} onChanged={refreshQueue} />
      <Loans issues={issues} mutate={async (request, message) => {
        await mutate(async () => { await request(); refreshQueue(); }, message);
      }} />
    </>}
  </Facility>;
}

export function StudentLibrary() {
  const [queueRevision, setQueueRevision] = useState(0);
  const refreshQueue = () => setQueueRevision((value) => value + 1);
  return <Facility feature="library" title="Library" load={studentLibrary}>
    {([books, issues], mutate) => <>
      <Reservations mutate={mutate} revision={queueRevision} onChanged={refreshQueue} />
      <Catalog books={books} renderActions={(book) => !issues.some((issue) => issue.status === "issued" && issue.book?._id === book._id) &&
        <button type="button" className="btn btn-secondary" onClick={() => mutate(async () => {
          await api.post("/library/reservations", { bookId: book._id });
          refreshQueue();
        }, "Reservation saved.")}>Reserve book</button>
      } />
      <Loans issues={issues} />
    </>}
  </Facility>;
}
