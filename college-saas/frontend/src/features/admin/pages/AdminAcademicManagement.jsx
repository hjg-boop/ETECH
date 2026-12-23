import TableActions from "../../../components/ui/TableActions";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import "../../../styles/fee-management.css";

const AdminAcademicManagement = () => {
  const [years, setYears] = useState([]);
  const [yearForm, setYearForm] = useState({ label: "", startDate: "", endDate: "" });
  const [heads, setHeads] = useState([]);
  const [branches, setBranches] = useState([]);
  const [headForm, setHeadForm] = useState({ name: "", category: "college", academicYear: "", defaultAmount: "", lateFinePerDay: "0", fineCap: "0", graceDays: "0", cohortAdmissionYear: "", cohortDurationYears: "4", branchId: "" });
  const [impact, setImpact] = useState(null);
  const [applyExisting, setApplyExisting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null); // { type: "year"|"head", id }
  const { showToast } = useToast();

  const load = async () => {
    try {
      const [y, h, b] = await Promise.all([api.get("/academic-years"), api.get("/fee-heads"), api.get("/branches")]);
      setYears(y.data.data);
      setHeads(h.data.data);
      setBranches(b.data.data);
      if (!headForm.academicYear && y.data.data[0]) setHeadForm((f) => ({ ...f, academicYear: y.data.data[0].label }));
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const addYear = async (e) => {
    e.preventDefault();
    try {
      await api.post("/academic-years", yearForm);
      showToast("Academic year added", "success");
      setYearForm({ label: "", startDate: "", endDate: "" });
      load();
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
  };

  const setCurrent = async (id) => {
    try {
      await api.put(`/academic-years/${id}/set-current`);
      showToast("Current academic year updated", "success");
      load();
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
  };

  const addHead = async (e) => {
    e.preventDefault();
    try {
      const payload = { ...headForm, applyToExisting: applyExisting, confirmImpact:applyExisting, impactFingerprint:impact?.fingerprint };
      if (!payload.cohortAdmissionYear) payload.cohortDurationYears = "";
      const res = await api.post("/fee-heads", payload);
      showToast(res.data.message || "Fee rule saved", "success");
      setHeadForm((form) => ({ ...form, name: "", defaultAmount: "" }));
      setImpact(null); setApplyExisting(false);
      load();
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
  };

  const previewImpact = async () => {
    try { const res = await api.post("/fee-heads/impact-preview", headForm); setImpact(res.data.data); setApplyExisting(false); }
    catch (err) { showToast(apiErrorMessage(err), "error"); }
  };

  const confirmDelete = async () => {
    try {
      if (deleteTarget.type === "year") await api.delete(`/academic-years/${deleteTarget.id}`);
      else await api.delete(`/fee-heads/${deleteTarget.id}`);
      showToast("Deleted", "success");
      setDeleteTarget(null);
      load();
    } catch (err) { showToast(apiErrorMessage(err), "error"); }
  };

  return (
    <DashboardLayout title="Academic Management">
      <div className="page-header"><div><h2>Academic Management</h2><p>Academic years and the college's fee structure configuration.</p></div></div>

      <div className="card" style={{ padding: 20, marginBottom: 24 }}>
        <h3 style={{ marginTop: 0 }}>Academic Years</h3>
        <form onSubmit={addYear} style={{ display: "flex", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
          <input required placeholder="2026-27" value={yearForm.label} onChange={(e) => setYearForm({ ...yearForm, label: e.target.value })} />
          <input type="date" value={yearForm.startDate} onChange={(e) => setYearForm({ ...yearForm, startDate: e.target.value })} />
          <input type="date" value={yearForm.endDate} onChange={(e) => setYearForm({ ...yearForm, endDate: e.target.value })} />
          <button type="submit" className="btn btn-primary btn-sm">Add</button>
        </form>
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Year</th><th>Current</th><th></th></tr></thead>
          <tbody>
            {years.map((y) => (
              <tr key={y._id}>
                <td>{y.label}</td>
                <td>{y.isCurrent ? <span className="badge badge-success">Current</span> : "-"}</td>
                <td style={{ display: "flex", gap: 8 }}><TableActions>
                  {!y.isCurrent && <button className="btn btn-secondary btn-sm" onClick={() => setCurrent(y._id)}>Set current</button>}
                  <button className="btn btn-danger btn-sm" data-confirmation-handled onClick={() => setDeleteTarget({ type: "year", id: y._id })}>Delete</button>
                </TableActions></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      <div className="card" style={{ padding: 20 }}>
        <h3 style={{ marginTop: 0 }}>Fee Structure (Fee Heads)</h3>
        <p style={{ fontSize: 13, color: "var(--grey-700)" }}>College fees are attached automatically when Student Fee Records are opened. Hostel and transport charges follow each student’s stay and bus settings. Cohort rules keep an entry batch’s fee rate for the duration you set; already-paid items are preserved.</p>
        <form onSubmit={addHead} className="fee-head-form">
          <label className="field"><span>Fee name</span><input required placeholder="e.g. College Fee" value={headForm.name} onChange={(e) => setHeadForm({ ...headForm, name: e.target.value })} /></label>
          <label className="field"><span>Fee type</span><select value={headForm.category} onChange={(e) => setHeadForm({ ...headForm, category: e.target.value })}>
            <option value="college">College fee (mandatory for every student)</option>
            <option value="hostel">Hostel fee (only if student opts in)</option>
            <option value="transport">Transport fee (only if student uses transport)</option>
            <option value="other">Other / special</option>
          </select></label>
          <label className="field"><span>Academic year</span><select required value={headForm.academicYear} onChange={(e) => setHeadForm({ ...headForm, academicYear: e.target.value })}>
            <option value="">Academic year...</option>
            {years.map((y) => <option key={y._id} value={y.label}>{y.label}</option>)}
          </select></label>
          <label className="field"><span>Default amount (₹)</span><input required type="number" min="0" step="0.01" placeholder="Amount" value={headForm.defaultAmount} onChange={(e) => setHeadForm({ ...headForm, defaultAmount: e.target.value })} /></label>
          <label className="field"><span>Late fine per day (₹)</span><input type="number" min="0" max="1000" step="0.01" value={headForm.lateFinePerDay} onChange={(e) => setHeadForm({ ...headForm, lateFinePerDay: e.target.value })} /></label>
          <label className="field"><span>Maximum fine (₹)</span><input type="number" min="0" max="100000" step="0.01" value={headForm.fineCap} onChange={(e) => setHeadForm({ ...headForm, fineCap: e.target.value })} /></label>
          <label className="field"><span>Grace days</span><input type="number" min="0" max="90" value={headForm.graceDays} onChange={(e) => setHeadForm({ ...headForm, graceDays: e.target.value })} /></label>
          <label className="fee-cohort-toggle"><input type="checkbox" checked={Boolean(headForm.cohortAdmissionYear)} onChange={(e) => setHeadForm({ ...headForm, cohortAdmissionYear: e.target.checked ? String(new Date().getFullYear()) : "", branchId: e.target.checked ? headForm.branchId : "" })} /><span>Apply to students by admission cohort for the full program duration</span></label>
          {Boolean(headForm.cohortAdmissionYear) && <>
            <label className="field"><span>Admission cohort start year</span><input required type="number" min="2000" max="2100" placeholder="2024" value={headForm.cohortAdmissionYear} onChange={(e) => setHeadForm({ ...headForm, cohortAdmissionYear: e.target.value })} /></label>
            <label className="field"><span>Program length (years)</span><input required type="number" min="1" max="10" value={headForm.cohortDurationYears} onChange={(e) => setHeadForm({ ...headForm, cohortDurationYears: e.target.value })} /></label>
            <label className="field"><span>Program / branch</span><select value={headForm.branchId} onChange={(e) => { const selected = branches.find((branch) => branch._id === e.target.value); setHeadForm({ ...headForm, branchId: e.target.value, cohortDurationYears: selected?.totalYears ? String(selected.totalYears) : headForm.cohortDurationYears }); }}>
              <option value="">All branches</option>{branches.map((branch) => <option key={branch._id} value={branch._id}>{branch.code} · {branch.name} ({branch.totalYears} years)</option>)}
            </select></label>
          </>}
          <button type="button" className="btn btn-secondary" onClick={previewImpact} disabled={!headForm.academicYear || !headForm.defaultAmount}>Preview impact</button>
          <button type="submit" className="btn btn-primary fee-head-submit" aria-label="Add fee head" title="Add fee head">+</button>
        </form>
        {impact && <div className="card" style={{ margin: "14px 0", padding: 14, borderLeft: "4px solid #2563eb" }}>
          <strong>Fee impact preview</strong>
          <p style={{ marginBottom: 8 }}>This fee would apply to <strong>{impact.eligibleStudents}</strong> active students; estimated total: <strong>₹{Number(impact.estimatedTotal).toLocaleString("en-IN")}</strong>.</p>
          <label style={{ display: "flex", gap: 8, alignItems: "center" }}><input type="checkbox" checked={applyExisting} onChange={(e) => setApplyExisting(e.target.checked)} /> Apply this fee to existing accounts now</label>
          
        </div>}
        <div className="table-wrap"><table className="data-table">
          <thead><tr><th>Name</th><th>Type</th><th>Applies to</th><th>Default Amount</th><th>Late fine policy</th><th></th></tr></thead>
          <tbody>
            {heads.map((h) => (
              <tr key={h._id}>
                <td>{h.name}</td><td>{h.category}</td><td>{h.cohortAdmissionYear ? `${h.cohortAdmissionYear}-${String(h.cohortAdmissionYear + 1).slice(-2)} intake · ${h.cohortDurationYears} years${h.branch ? ` · ${h.branch.code}` : " · all branches"}` : h.academicYear}</td><td>₹{h.defaultAmount}</td><td>₹{h.lateFinePerDay || 0}/day · max ₹{h.fineCap || 0} · {h.graceDays || 0} grace days</td>
                <td><TableActions><button className="btn btn-danger btn-sm" data-confirmation-handled onClick={() => setDeleteTarget({ type: "head", id: h._id })}>Delete</button></TableActions></td>
              </tr>
            ))}
          </tbody>
        </table></div>
      </div>

      {deleteTarget && <ConfirmDialog message="Delete this item?" onConfirm={confirmDelete} onCancel={() => setDeleteTarget(null)} />}
    </DashboardLayout>
  );
};

export default AdminAcademicManagement;
