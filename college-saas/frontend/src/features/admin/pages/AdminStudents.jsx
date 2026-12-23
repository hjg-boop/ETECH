import React, { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import RowActions from "../../../components/ui/RowActions";
import DataTable from "../../../components/ui/DataTable";
import StudentProfilePanel, { StudentAvatar } from "../../../components/people/StudentProfilePanel";
import WorkspaceIcon from "../../../components/ui/WorkspaceIcon";
import LocalizedText, { useLanguage } from "../../../components/ui/LocalizedText";
import { tr } from "../../../utils/language";
import StudentLifecycle from "../../../components/people/StudentLifecycle";
import Modal from "../../../components/ui/Modal";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  password: "",
  rollNumber: "",
  admissionYear: new Date().getFullYear(),
  branch: "",
  year: 1,
  semester: 1,
  section: "A",
  status: "active",
  fatherName: "",
  motherName: "",
  parentPhone: "",
  residence: "day_scholar",
  usesCollegeBus: false,
  reconcileServices: false,
};

const AdminStudents = () => {
  const [students, setStudents] = useState([]);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [academicStatus, setAcademicStatus] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [sectionFilter, setSectionFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState(null);
  const [allColumns, setAllColumns] = useState(false);
  const selectedTrigger = useRef(null);
  const language = useLanguage();
  const label = text => tr(text, language);
  const closeProfile = () => { setSelectedId(null); requestAnimationFrame(() => selectedTrigger.current?.focus()); };
  const selected = students.find(row => (row._id || row.id) === selectedId);
  const years = useMemo(() => [...new Set(students.map(row => Number(row.year)).filter(Number.isFinite))].sort((a,b)=>a-b), [students]);
  const sections = useMemo(() => [...new Set(students.map(row=>row.section).filter(Boolean))].sort(), [students]);
  const filtered = useMemo(() => students.filter(row => (!yearFilter || String(row.year) === yearFilter) && (!sectionFilter || row.section === sectionFilter)), [students, yearFilter, sectionFilter]);
  const pageSize = 20;
  const pages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visibleRows = filtered.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const summary = [["Students",filtered.length,"users"],["Branches",new Set(filtered.map(row=>row.branch?.code).filter(Boolean)).size,"cap"],["Sections",new Set(filtered.map(row=>[row.branch?.code,row.year,row.section].join(":"))).size,"book"],["Active students",filtered.filter(row=>row.studentStatus === "active").length,"person"]];
  useEffect(() => { setPage(1); setSelectedId(null); }, [search, branchFilter, academicStatus, yearFilter, sectionFilter]);
  useEffect(() => { if (yearFilter && !years.includes(Number(yearFilter))) setYearFilter(""); if (sectionFilter && !sections.includes(sectionFilter)) setSectionFilter(""); }, [years, sections, yearFilter, sectionFilter]);

  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [resetting, setResetting] = useState(false);
  const { showToast } = useToast();

  const [lifecycleTarget, setLifecycleTarget] = useState(null);
  const [searchParams, setSearchParams] = useSearchParams();
  const [showImport, setShowImport] = useState(false);

  useEffect(() => {
    if (searchParams.get("import") !== "students") return;
    setShowImport(true);
    const next = new URLSearchParams(searchParams);
    next.delete("import");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);
  const [importFile, setImportFile] = useState(null);
  const [importing, setImporting] = useState(false);
  const [importResults, setImportResults] = useState(null);

  const loadBranches = async () => {
    try {
      const res = await api.get("/branches");
      setBranches(res.data.data);
    } catch {
      /* ignore, dropdown just stays empty */
    }
  };

  const loadStudents = async () => {
    setLoading(true);
    setError("");
    try {
      const params = {};
      if (search) params.search = search;
      if (branchFilter) params.branch = branchFilter;
      if (academicStatus) params.academicStatus = academicStatus;
      const res = await api.get("/students", { params });
      setStudents(res.data.data);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadBranches();
  }, []);

  useEffect(() => {
    const t = setTimeout(loadStudents, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, branchFilter, academicStatus]);

  const openCreate = () => {
    setEditing(null);
    setForm(emptyForm);
    setShowForm(true);
  };

  const generateRollNumber = async () => {
    if (!form.branch || !form.admissionYear) {
      showToast("Choose a branch and admission year first.", "error");
      return;
    }
    try {
      const response = await api.get("/students/next-roll-number", { params: { branch: form.branch, admissionYear: form.admissionYear } });
      setForm((current) => ({ ...current, rollNumber: response.data.data.rollNumber }));
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    }
  };

  const openEdit = (student) => {
    setEditing(student);
    setForm({
      name: student.user?.name || "",
      email: student.user?.email || "",
      phone: student.user?.phone || "",
      password: "",
      rollNumber: student.rollNumber,
      admissionYear: student.admissionYear || (String(student.rollNumber || "").match(/^(\d{2})[A-Z]/) ? 2000 + Number(String(student.rollNumber).slice(0, 2)) : ""),
      branch: student.branch?._id || "",
      year: student.year,
      semester: student.semester,
      section: student.section,
      status: student.user?.status || "active",
      fatherName: student.fatherName || "",
      motherName: student.motherName || "",
      parentPhone: student.parentPhone || "",
      residence: student.residence || "day_scholar",
      usesCollegeBus: Boolean(student.usesCollegeBus),
      reconcileServices: false,
    });
    setShowForm(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (editing) {
        const { password, ...rest } = form;
        const upd = await api.put(`/students/${editing._id}`, rest);
        showToast("Student updated", "success");
        (upd.data.warnings || []).forEach((w) => showToast(w, "error"));
      } else {
        const created = await api.post("/students", form);
        showToast("Student created", "success");
        (created.data.warnings || []).forEach((w) => showToast(w, "error"));
      }
      setShowForm(false);
      loadStudents();
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    try {
      await api.delete(`/students/${deleteTarget._id}`);
      showToast("Student deleted", "success");
      setDeleteTarget(null);
      loadStudents();
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setResetting(true);
    try {
      await api.put(`/students/${resetTarget._id}/reset-password`, { newPassword });
      showToast("Password reset", "success");
      setResetTarget(null);
      setNewPassword("");
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    } finally {
      setResetting(false);
    }
  };

  const openImport = () => {
    setImportFile(null);
    setImportResults(null);
    setShowImport(true);
  };

  const downloadTemplate = () => {
    const header = "Name,Email,Phone,RollNumber,AdmissionYear,BranchCode,Year,Semester,Section,FatherName,MotherName,ParentPhone,Residence,UsesBus";
    const example = "Priya Kumar,priya.kumar@example.com,9876543210,24CSE002,2024,CSE,1,1,A,Ramesh Kumar,Sunita Kumar,9876500000,Day Scholar,Yes";
    const csvContent = `${header}\n${example}\n`;
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "student_import_template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleImport = async (e) => {
    e.preventDefault();
    if (!importFile) {
      showToast("Please choose a file first", "error");
      return;
    }
    const fd = new FormData();
    fd.append("file", importFile);
    setImporting(true);
    setImportResults(null);
    try {
      const dryRun = e.nativeEvent.submitter?.dataset?.mode === "preview";
      const res = await api.post(`/students/bulk-import${dryRun ? "?dryRun=true" : ""}`, fd, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setImportResults(res.data.data);
      showToast(res.data.message, "success");
      if (!dryRun) loadStudents();
    } catch (err) {
      showToast(apiErrorMessage(err), "error");
    } finally {
      setImporting(false);
    }
  };

  const columns = [
    { key: "name", label: "Name", render: row => <button type="button" className="premium-student-cell" aria-pressed={selectedId === (row._id || row.id)} onClick={event=>{selectedTrigger.current=event.currentTarget;setSelectedId(row._id || row.id);}}><StudentAvatar name={row.user?.name}/><span><strong>{row.user?.name || "—"}</strong><small>{row.user?.email}</small></span></button> },
    { key: "rollNumber", label: "Roll number" },
    { key: "branch", label: "Branch", render: (row) => row.branch?.code },
    { key: "year", label: "Year" },
    { key: "semester", label: "Sem" },
    { key: "section", label: "Section" },
    { key: "residence", label: "Stay", render: row => <>{row.residence === "hosteller" ? "Hosteller" : "Day scholar"}{row.serviceWarnings?.length > 0 && <ul className="service-warning-list">{row.serviceWarnings.map(message=><li key={message}>{message}</li>)}</ul>}</> },
    { key: "usesCollegeBus", label: "Bus", render: (row) => (row.usesCollegeBus ? "Yes" : "No") },
    { key: "parentPhone", label: "Parent phone", render: (row) => row.parentPhone || "-" },
    {
      key: "studentStatus",
      label: "Academic status",
      render: (row) => ({ active: "Active", detained: "Detained", discontinued: "Discontinued", alumni: "Alumni" })[row.studentStatus] || "—",
    },
    {
      key: "status",
      label: "Login status",
      render: (row) => (
        <span className={`badge ${row.user?.status === "active" ? "badge-success" : "badge-danger"}`}>
          {row.user?.status}
        </span>
      ),
    },
    {
      key: "actions",
      label: "Actions",
      render: (row) => (
        <RowActions onEdit={()=>openEdit(row)} actions={[
          {label:"Lifecycle",run:()=>setLifecycleTarget(row)},
          {label:"Reset password",run:()=>setResetTarget(row)},
          {label:"Delete",danger:true,confirmationHandled:true,run:()=>setDeleteTarget(row)}
        ]}/>
      ),
    },
  ];

  const displayedColumns = allColumns ? columns : columns.filter(col => !["semester", "residence", "usesCollegeBus", "parentPhone", "status"].includes(col.key));

  return (
    <DashboardLayout title="Students">
      <div className="page-header">
        <div>
          <h2>Students</h2>
          <p>Add, edit, and manage every student account.</p>
        </div>
        <div className="header-actions">
          <button className="btn btn-secondary" onClick={openImport}><WorkspaceIcon name="upload" size={16}/> <LocalizedText>Import from Excel</LocalizedText></button>
          <button className="btn btn-primary" onClick={openCreate}><WorkspaceIcon name="plus" size={16}/> <LocalizedText>Add student</LocalizedText></button>
        </div>
      </div>

      <div className="premium-directory-toolbar">
        <label><LocalizedText>Search</LocalizedText><input placeholder={label("Search by name, email, roll no...")} value={search} onChange={e=>setSearch(e.target.value)}/></label>
        <label><LocalizedText>Branch</LocalizedText><select value={branchFilter} onChange={e=>setBranchFilter(e.target.value)}><option value="">{label("All branches")}</option>{branches.map(b=><option key={b._id} value={b._id}>{b.code}</option>)}</select></label>
        <label><LocalizedText>Year</LocalizedText><select value={yearFilter} onChange={e=>setYearFilter(e.target.value)}><option value="">{label("All years")}</option>{years.map(year=><option key={year} value={year}>{year}</option>)}</select></label>
        <label><LocalizedText>Section</LocalizedText><select value={sectionFilter} onChange={e=>setSectionFilter(e.target.value)}><option value="">{label("All sections")}</option>{sections.map(section=><option key={section} value={section}>{section}</option>)}</select></label>
        <label><LocalizedText>Academic status</LocalizedText><select value={academicStatus} onChange={e=>setAcademicStatus(e.target.value)}><option value="">{label("All academic statuses")}</option>{[["active","Active"],["detained","Detained"],["discontinued","Discontinued"],["alumni","Alumni"]].map(([value,text])=><option key={value} value={value}>{label(text)}</option>)}</select></label>
      </div>
      <section className="premium-directory-summary" aria-label={label("Students")}>
        {summary.map(([text,value,icon])=><div className="card campus-kpi" key={text}><span className="campus-icon-tile"><WorkspaceIcon name={icon} size={20}/></span><div><strong>{loading || error ? "—" : value.toLocaleString("en-IN")}</strong><span><LocalizedText>{text}</LocalizedText></span></div></div>)}
      </section>
      <div className={`premium-directory-body${selected && !loading && !error && filtered.includes(selected) ? " has-profile" : ""}`}>
        <div className="premium-directory-list">
          <div className="premium-directory-list-tools"><span><LocalizedText>Student directory</LocalizedText></span><button type="button" className="btn btn-secondary btn-sm" aria-pressed={allColumns} onClick={()=>setAllColumns(value=>!value)}><LocalizedText>{allColumns ? "Compact view" : "Show all columns"}</LocalizedText></button></div>
          <DataTable columns={displayedColumns} rows={visibleRows} loading={loading} error={error} rowClassName={row=>selectedId === (row._id || row.id) ? "is-selected" : undefined}/>
          {!loading && !error && filtered.length > 0 && <div className="premium-directory-pagination"><span><LocalizedText>Showing</LocalizedText> {(currentPage-1)*pageSize+1}–{Math.min(currentPage*pageSize,filtered.length)} / {filtered.length}</span><div><button type="button" className="btn btn-secondary btn-sm" disabled={currentPage===1} onClick={()=>{setPage(currentPage-1);setSelectedId(null);}}><LocalizedText>Previous</LocalizedText></button><span>{currentPage} / {pages}</span><button type="button" className="btn btn-secondary btn-sm" disabled={currentPage===pages} onClick={()=>{setPage(currentPage+1);setSelectedId(null);}}><LocalizedText>Next</LocalizedText></button></div></div>}
        </div>
        {selected && !loading && !error && filtered.includes(selected) && <StudentProfilePanel key={selectedId} student={selected} onClose={closeProfile} onEdit={openEdit}/>}
      </div>

      {lifecycleTarget && <StudentLifecycle student={lifecycleTarget} onClose={() => setLifecycleTarget(null)} onChanged={loadStudents} />}
      {showForm && (
        <Modal title={editing ? "Edit student" : "Add student"} onClose={() => setShowForm(false)}>
          <form onSubmit={handleSubmit}>
            <div className="form-grid">
              <div className="field">
                <label>Full name</label>
                <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="field">
                <label>Email</label>
                <input
                  type="email"
                  required
                  value={form.email}
                  onChange={(e) => setForm({ ...form, email: e.target.value })}
                />
              </div>
              <div className="field">
                <label>Phone</label>
                <input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
              {!editing && (
                <div className="field">
                  <label>Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </div>
              )}
              <div className="field">
                <label>Roll number</label>
                <div className="roll-number-input"><input required placeholder="24CSE002" value={form.rollNumber} onChange={(e) => {
                  const rollNumber = e.target.value.toUpperCase();
                  const inferred = rollNumber.match(/^(\d{2})[A-Z]/);
                  setForm({ ...form, rollNumber, ...(inferred ? { admissionYear: 2000 + Number(inferred[1]) } : {}) });
                }} />
                {!editing && <button type="button" className="btn btn-secondary btn-sm" onClick={generateRollNumber}>Generate</button>}</div>
                <small>Format: two-digit admission year + branch code + sequence, e.g. 24CSE002.</small>
              </div>
              <div className="field">
                <label>Admission year</label>
                <input type="number" min="2000" max="2100" required={!editing} value={form.admissionYear} onChange={(e) => setForm({ ...form, admissionYear: e.target.value })} />
              </div>
              <div className="field">
                <label>Branch</label>
                <select required value={form.branch} onChange={(e) => setForm({ ...form, branch: e.target.value })}>
                  <option value="">Select branch</option>
                  {branches.map((b) => (
                    <option key={b._id} value={b._id}>
                      {b.code} — {b.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label>Year</label>
                <input
                  type="number"
                  min="1"
                  max={branches.find((branch) => branch._id === form.branch)?.totalYears || 5}
                  required
                  value={form.year}
                  onChange={(e) => setForm({ ...form, year: Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>Semester</label>
                <input
                  type="number"
                  min="1"
                  max="8"
                  required
                  value={form.semester}
                  onChange={(e) => setForm({ ...form, semester: Number(e.target.value) })}
                />
              </div>
              <div className="field">
                <label>Section</label>
                <input value={form.section} onChange={(e) => setForm({ ...form, section: e.target.value })} />
              </div>
              <div className="field">
                <label>Stay</label>
                <select value={form.residence} onChange={(e) => setForm({ ...form, residence: e.target.value })}>
                  <option value="day_scholar">Day scholar</option>
                  <option value="hosteller">Hosteller (stays in the college hostel)</option>
                </select>
              </div>
              <div className="field">
                <label>College bus</label>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 400 }}>
                  <input type="checkbox" checked={form.usesCollegeBus} onChange={(e) => setForm({ ...form, usesCollegeBus: e.target.checked })} />
                  Uses the college bus
                </label>
              </div>
              {editing && <div className="field"><label>Service corrections</label><label><input type="checkbox" checked={form.reconcileServices} onChange={e=>setForm({...form,reconcileServices:e.target.checked})}/> Apply selected residence and bus settings to existing allocations and current fee charges</label><small>Paid or committed charges are retained for review.</small></div>}
              <div className="field">
                <label>Father's name</label>
                <input value={form.fatherName} maxLength={100} onChange={(e) => setForm({ ...form, fatherName: e.target.value })} />
              </div>
              <div className="field">
                <label>Mother's name</label>
                <input value={form.motherName} maxLength={100} onChange={(e) => setForm({ ...form, motherName: e.target.value })} />
              </div>
              <div className="field">
                <label>Parent / guardian phone</label>
                <input type="tel" value={form.parentPhone} maxLength={20} placeholder="e.g. 9876543210" onChange={(e) => setForm({ ...form, parentPhone: e.target.value })} />
              </div>
              <div className="field">
                <label>Status</label>
                <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </select>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 12 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowForm(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={submitting}>
                {submitting ? "Saving..." : editing ? "Save changes" : "Create student"}
              </button>
            </div>
          </form>
        </Modal>
      )}

      {showImport && (
        <Modal title="Import students from Excel" onClose={() => setShowImport(false)} width="560px">
          <p style={{ fontSize: 13.5, marginTop: 0 }}>
            Upload a .xlsx, .xls, or .csv file with one row per student. The first row must be
            exactly these column headers:
          </p>
          <pre
            style={{
              background: "var(--grey-100)",
              padding: "10px 12px",
              borderRadius: 6,
              fontSize: 12.5,
              overflowX: "auto",
            }}
          >
            Name, Email, Phone, RollNumber, AdmissionYear, BranchCode, Year, Semester, Section, FatherName, MotherName, ParentPhone, Residence, UsesBus (Password optional)
          </pre>
          <p style={{ fontSize: 12.5, marginTop: -4 }}>The last five columns are optional. ParentPhone needs 10 or more digits. Residence: Hosteller or Day Scholar (empty = Day Scholar). UsesBus: Yes or No (empty = No).</p>
          <button type="button" className="btn btn-secondary btn-sm" onClick={downloadTemplate} style={{ marginBottom: 16 }}>
            Download CSV template
          </button>

          <div style={{ background: "var(--grey-100)", padding: "10px 12px", borderRadius: 6, fontSize: 12.5, marginBottom: 16 }}>
            <strong>Important:</strong> Password is not needed. Any old Password column is ignored; each student gets a random private credential and must set a password from the time-limited email link before logging in. Before typing RollNumber, format
            those columns as <strong>Text</strong> in Excel (right-click the column → Format Cells → Text).
            Otherwise Excel can silently turn a value like <code>000456</code> into the number
            <code> 456</code> and drop leading zeros; the import preview will flag these rows.
          </div>

          <form onSubmit={handleImport}>
            <div className="field">
              <label>File</label>
              <input
                type="file"
                required
                accept=".xlsx,.xls,.csv"
                onChange={(e) => { setImportFile(e.target.files[0]); setImportResults(null); }}
              />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setShowImport(false)}>
                Close
              </button>
              <button type="submit" data-mode="preview" className="btn btn-secondary" disabled={importing}>{importing ? "Checking..." : "Preview import"}</button>
              <button type="submit" data-mode="import" className="btn btn-primary" disabled={importing || !importResults?.dryRun || importResults.errorCount > 0}>{importing ? "Importing..." : "Import"}</button>
            </div>
          </form>

          {importResults?.feeWarnings?.length > 0 && (
            <div role="note" style={{ margin: "10px 0", padding: "8px 12px", borderRadius: 8, fontSize: 13, background: "rgba(245,158,11,.12)", border: "1px solid rgba(245,158,11,.4)" }}>
              <strong>Students were saved, but some fees could not be set up:</strong>
              <ul style={{ margin: "4px 0 0", paddingLeft: 18 }}>{importResults.feeWarnings.map((w) => <li key={w}>{w}</li>)}</ul>
            </div>
          )}
          {importResults && (
            <div style={{ marginTop: 20, borderTop: "1px solid var(--paper-line)", paddingTop: 16 }}>
              <p style={{ fontSize: 14, fontWeight: 600, margin: "0 0 8px" }}>
                {importResults.dryRun ? `${importResults.successCount} valid, ${importResults.errorCount} rejected, ${importResults.total} total — preview only` : `${importResults.successCount} imported · ${importResults.errorCount} rejected · ${importResults.total} total`}
              </p>
              {importResults.invitedCount > 0 && <p>{importResults.invitedCount} student password setup invitations emailed.</p>}
              {importResults.errors.length > 0 && (
                <div style={{ maxHeight: 200, overflowY: "auto" }}>
                  <button type="button" className="btn btn-secondary btn-sm" onClick={() => {
                    const quote = (v) => `"${String(v).replaceAll('"', '""')}"`;
                    const csv = ["Row,RollNumber,Error", ...importResults.errors.map((r) => [r.row, r.rollNumber, r.message].map(quote).join(","))].join("\n");
                    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); const a = document.createElement("a"); a.href = url; a.download = "student-import-rejected-rows.csv"; a.click(); URL.revokeObjectURL(url);
                  }}>Download rejected rows CSV</button>
                  {importResults.errors.map((e, idx) => (
                    <div
                      key={idx}
                      style={{
                        fontSize: 12.5,
                        padding: "6px 0",
                        borderBottom: "1px solid var(--paper-line)",
                        color: "var(--danger)",
                      }}
                    >
                      Row {e.row} ({e.rollNumber}): {e.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </Modal>
      )}

      {resetTarget && (
        <Modal title={`Reset password - ${resetTarget.user?.name} (${resetTarget.rollNumber})`} onClose={() => setResetTarget(null)} width="400px">
          <p style={{ fontSize: 13.5, marginTop: 0 }}>
            Use this if a bulk-imported password doesn't work (a common cause: Excel silently
            turned a numeric password into a number and dropped leading zeros).
          </p>
          <form onSubmit={handleResetPassword}>
            <div className="field">
              <label>New password</label>
              <input type="password" required minLength={6} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 10, marginTop: 16 }}>
              <button type="button" className="btn btn-ghost" onClick={() => setResetTarget(null)}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={resetting}>{resetting ? "Resetting..." : "Reset"}</button>
            </div>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          message={`Delete ${deleteTarget.user?.name} (${deleteTarget.rollNumber})? This removes their login too.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleteTarget(null)}
        />
      )}
    </DashboardLayout>
  );
};

export default AdminStudents;
