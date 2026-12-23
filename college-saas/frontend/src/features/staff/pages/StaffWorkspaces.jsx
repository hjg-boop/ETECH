import UiText, { useLanguage as useUiLocale, translate as uiTranslate, translateMessage as uiMessage } from "../../../components/ui/LocalizedText";
import { lazy as lazyPage } from "react";
import ConfirmDialog from "../../../components/ui/ConfirmDialog";
import StaffBulkImport from "../../../components/people/StaffBulkImport";
import { useEffect, useRef, useState } from "react";
import "../../../styles/staff-access.css";
import { Link, useParams } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { useAuth } from "../../../context/AuthContext";
const CreateStaffAccount = lazyPage(() => import("./CampusOperations").then(m => ({ default: m.CreateStaffAccount })));
const ExaminationCell = lazyPage(() => import("./CampusOperations").then(m => ({ default: m.ExaminationCell })));
const Maintenance = lazyPage(() => import("./CampusOperations").then(m => ({ default: m.Maintenance })));
const Placement = lazyPage(() => import("./CampusOperations").then(m => ({ default: m.Placement })));
const Receptionist = lazyPage(() => import("./CampusOperations").then(m => ({ default: m.Receptionist })));
import { useTenant } from "../../../context/TenantContext";
import api, { apiErrorMessage } from "../../../services/api";
import AdminEnquiries from "../../admin/pages/AdminEnquiries";
import AdminTransport from "../../admin/pages/AdminTransport";
import AdminWebsite from "../../admin/pages/AdminWebsite";
import LeadershipWorkspace, { leadershipPermissions } from "./LeadershipWorkspace";
import FacultyPayroll from "../../shared/pages/FacultyPayroll";
import { AdminHostel, AdminLibrary } from "../../shared/pages/CampusFacilities";

import CanteenPage from "../../shared/pages/CanteenPage";
const CanteenWorkspace=()=> <CanteenPage mode="staff" />;
const workspaces = {
  canteen_staff: {title:"Canteen Staff",path:"canteen",feature:"campusTools",description:"Orders, menu and counter sales",Page:CanteenWorkspace},
  examination_cell: { title: "Examination Cell", path: "examination", description: "Exam schedule and controlled mid-result publication", Page: ExaminationCell },
  placement_officer: { title: "Placement Officer", path: "placement", description: "Companies, drives, applications and interviews", Page: Placement },
  receptionist: { title: "Receptionist", path: "reception", description: "Appointments, visitors and check-in history", Page: Receptionist },
  maintenance_support: { title: "IT and Maintenance Support", path: "maintenance", description: "Prioritize, claim and resolve campus support tickets", Page: Maintenance },
  principal: { title: "Principal", path: "principal", description: "College performance, operations and approvals", Page: LeadershipWorkspace, leadership: true },
  vice_principal: { title: "Vice Principal", path: "vice-principal", description: "College reports and approvals assigned by the administrator", Page: LeadershipWorkspace, leadership: true },
  hr_manager: { title: "HR Manager", path: "hr", description: "Prepare monthly faculty salary drafts", Page: FacultyPayroll },
  hostel_warden: { title: "Hostel Warden", path: "hostel", feature: "hostel", description: "Rooms, allocations and student complaints", Page: AdminHostel },
  librarian: { title: "Librarian", path: "library", feature: "library", description: "Catalog, loans and returns", Page: AdminLibrary },
  transport_manager: { title: "Transport Manager", path: "transport", feature: "transport", description: "Buses, allocations and live trips", Page: AdminTransport },
  admission_officer: { title: "Admission Officer", path: "admissions", description: "Admission enquiries and follow-up", Page: AdminEnquiries },
  website_manager: { title: "College Website Manager", path: "website", description: "Publish website content and branding", Page: AdminWebsite },
};

function useWorkspaceAccess() {
  const [assigned, setAssigned] = useState(null);
  const [error, setError] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    api.get("/staff-access/mine", { signal: controller.signal })
      .then(({ data }) => setAssigned(data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, []);
  return { assigned, error };
}

export function MyWorkspaces() {
  const { user } = useAuth();
  const title = user.role === "staff" ? "Non-Teaching Staff" : "My Workspaces";
  const { assigned, error } = useWorkspaceAccess();
  const { hasFeature } = useTenant();
  return <DashboardLayout title={title}>
    <div className="page-header"><h2>{title}</h2><Link className="btn btn-secondary" to="/staff/requests"><UiText>My Requests</UiText></Link></div>
    {user.role === "staff" && <section className="card card-pad"><h3><UiText>Employee profile</UiText></h3><strong>{user.name}</strong><p>{user.email}</p></section>}
    {error && <p role="alert">{error}</p>}
    {!error && !assigned && <p role="status"><UiText>Loading workspaces…</UiText></p>}
    {assigned?.length === 0 && <p><UiText>Your college administrator has not assigned any additional workspaces.</UiText></p>}
    <div className="grid-2">
      {assigned?.map((key) => {
        const workspace = workspaces[key];
        if (!workspace) return null;
        const available = !workspace.feature || hasFeature(workspace.feature);
        return <section key={key} className="card card-pad">
          <h3>{workspace.title}</h3>
          <p>{workspace.description}</p>
          {available
            ? <Link className="btn btn-primary" to={workspace.path}><UiText>Open</UiText>{" "}{workspace.title}</Link>
            : <p><UiText>Unavailable on the current subscription plan.</UiText></p>}
        </section>;
      })}
    </div>
  </DashboardLayout>;
}

export function StaffWorkspace({ workspace }) {
  useUiLocale();
  const { assigned, error } = useWorkspaceAccess();
  const { hasFeature } = useTenant();
  const { title, feature, Page } = workspaces[workspace];
  if (assigned?.includes(workspace) && (!feature || hasFeature(feature))) return <Page key={workspace} delegated title={title} workspace={workspace} />;
  return <DashboardLayout title={title}>
    <p role={error || assigned ? "alert" : "status"}>
      {error || (assigned ? uiTranslate("This workspace is unavailable for your account or subscription.") : uiTranslate("Checking workspace access…"))}
    </p>
    <Link to="/staff"><UiText>My Workspaces</UiText></Link>
  </DashboardLayout>;
}

export function StaffWorkspaceByPath() {
  useUiLocale();
  const { workspacePath } = useParams();
  const workspace = Object.keys(workspaces).find(key => workspaces[key].path === workspacePath);
  if (!workspace) return <DashboardLayout title={uiTranslate("Workspaces")}><p><UiText>Workspace not found.</UiText></p><Link to="/staff"><UiText>My Workspaces</UiText></Link></DashboardLayout>;
  return <StaffWorkspace workspace={workspace} />;
}

export function ManageStaffAccess() {
  useUiLocale();
  const [search, setSearch] = useState("");
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [managementId, setManagementId] = useState("");
  const [selected, setSelected] = useState([]);
  const [newStatus, setNewStatus] = useState("");
  const management = useRef(null);
  const [offset, setOffset] = useState(0);
  const [revision, setRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setResult(null);
    setSelected([]);
    setError("");
    api.get("/staff-access/staff", { params: { search, type, status, offset }, signal: controller.signal })
      .then(({ data }) => setResult(data.data))
      .catch((err) => { if (!controller.signal.aborted) setError(apiErrorMessage(err)); });
    return () => controller.abort();
  }, [search, type, status, offset, revision]);

  async function exportDirectory() {
    setError("");
    try {
      const { data } = await api.get("/staff-access/staff/export", { params: { search, type, status }, responseType: "blob" });
      const url = URL.createObjectURL(data);
      const link = document.createElement("a");
      link.href = url;
      link.download = "staff-directory.csv";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (failure) {
      let message = apiErrorMessage(failure);
      try { message = JSON.parse(await failure.response.data.text()).message || message; } catch { /* Keep the request error */ }
      setError(message);
    }
  }

  async function updateSelected() {
    if (busy || !newStatus || !selected.length) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const accounts = result.staff.filter(({ id }) => selected.includes(id)).map(({ id, status }) => ({ id, status }));
      const { data } = await api.patch("/staff-access/staff/status", { accounts, status: newStatus });
      setMessage(`${data.data.changed} accounts updated.`);
      setRevision((value) => value + 1);
    } catch (failure) { setError(apiErrorMessage(failure)); }
    finally { setBusy(false); setNewStatus(""); }
  }

  async function save(employee, workspace, enabled) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.put(`/staff-access/staff/${employee.id}/${workspace}`, { enabled });
      setResult((current) => ({
        ...current,
        staff: current.staff.map((person) => person.id === employee.id ? {
          ...person,
          workspaceGrants: [
            ...person.workspaceGrants.filter((grant) => grant.workspace !== workspace),
            ...(enabled ? [{ workspace, permissions: [] }] : []),
          ],
        } : person),
      }));
      setMessage(`${workspaces[workspace].title} access ${enabled ? "granted to" : "revoked from"} ${employee.name}.`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function savePermission(employee, workspace, permission, enabled) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const { data } = await api.put(`/staff-access/staff/${employee.id}/${workspace}/permissions/${permission}`, { enabled });
      setResult((current) => ({
        ...current,
        staff: current.staff.map((person) => person.id === employee.id ? {
          ...person,
          workspaceGrants: person.workspaceGrants.map((grant) => grant.workspace === workspace
            ? { ...grant, permissions: data.data }
            : grant),
        } : person),
      }));
      setMessage(`${workspaces[workspace].title} permissions updated for ${employee.name}.`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  async function setStaffStatus(employee) {
    const status = employee.status === "active" ? "inactive" : "active";
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await api.put(`/users/staff/${employee.id}/status`, { status });
      setResult((current) => ({ ...current, staff: current.staff.map((person) => person.id === employee.id ? { ...person, status } : person) }));
      setMessage(`${employee.name} is now ${status}.`);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  const employee = result?.staff.find(({ id }) => id === managementId);

  useEffect(() => {
    const dialog = management.current;
    if (employee && dialog && !dialog.open) dialog.showModal();
  }, [employee]);

  return <DashboardLayout title={uiTranslate("Staff Access")}>
    <div className="page-header"><div><h2><UiText>Staff Access</UiText></h2><p><UiText>Find a staff member and choose Manage access to assign workspaces.</UiText></p></div></div>
    <StaffBulkImport onImported={() => { setOffset(0); setRevision((value) => value + 1); }} />
    <details className="card card-pad staff-create"><summary><UiText>Create a non-teaching staff account</UiText></summary>
      <CreateStaffAccount onCreated={() => setRevision((value) => value + 1)} />
    </details>
    <section className="card card-pad" aria-labelledby="staff-directory-heading">
      <h3 id="staff-directory-heading"><UiText>Staff directory</UiText></h3>
      <div className="staff-filters">
        <label><UiText>Search staff</UiText><input type="search" value={search} disabled={busy} placeholder={uiTranslate("Name, email, employee ID or department")}
          onChange={(event) => { setSearch(event.target.value); setOffset(0); }} /></label>
        <label><UiText>Staff type</UiText><select value={type} disabled={busy} onChange={(event) => { setType(event.target.value); setOffset(0); }}>
          <option value="all">{uiTranslate("All staff")}</option><option value="teaching">{uiTranslate("Teaching")}</option><option value="non_teaching">{uiTranslate("Non-teaching")}</option>
        </select></label>
        <label><UiText>Account status</UiText><select value={status} disabled={busy} onChange={(event) => { setStatus(event.target.value); setOffset(0); }}>
          <option value="all">{uiTranslate("All statuses")}</option><option value="active">{uiTranslate("Active")}</option><option value="inactive">{uiTranslate("Inactive")}</option>
        </select></label>
      </div>
      <div className="campus-actions">
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={exportDirectory}><UiText>Export filtered CSV</UiText></button>
        <button type="button" className="btn btn-secondary" disabled={busy || !selected.length} onClick={() => setNewStatus("active")}><UiText>Activate selected</UiText></button>
        <button type="button" className="btn btn-secondary" disabled={busy || !selected.length} onClick={() => setNewStatus("inactive")}><UiText>Deactivate selected</UiText></button>
      </div>
      {error && !employee && <p className="form-error" role="alert">{error}</p>}
      {message && !employee && <p role="status">{message}</p>}
      {!result && !error && <p role="status"><UiText>Loading staff…</UiText></p>}
      {result?.staff.length === 0 && <p><UiText>No staff match these filters.</UiText></p>}
      {!!result?.staff.length && <ul className="staff-directory-list">
        {result.staff.map((person) => <li key={person.id}>
          <div>
            <label><input type="checkbox" checked={selected.includes(person.id)} disabled={busy} aria-label={uiMessage("Select {0}",[person.name])}
              onChange={(event) => setSelected(event.target.checked ? [...selected, person.id] : selected.filter((id) => id !== person.id))} />{" "}<UiText>Select account</UiText></label>
            <strong>{person.name}</strong><span>{person.email}</span>
            <small>{[person.faculty?.employeeId, person.faculty?.department?.name || person.department?.name,
              person.faculty?.designation, person.status === "active" ? "Active" : "Inactive"].filter(Boolean).join(" · ")}</small>
          </div>
          <div className="staff-directory-action">
            <span>{person.workspaceGrants.length}{" "}<UiText>direct</UiText>{" "}{person.workspaceGrants.length === 1 ? uiTranslate("workspace") : uiTranslate("workspaces")}</span>
            <button type="button" className="btn btn-secondary" disabled={busy} aria-label={uiMessage("Manage access for {0}",[person.name])}
              onClick={() => { setMessage(""); setError(""); setManagementId(person.id); }}><UiText>Manage access</UiText></button>
          </div>
        </li>)}
      </ul>}
      {result && (offset > 0 || result.hasMore) && <div className="campus-actions">
        <button type="button" className="btn btn-secondary" disabled={busy || offset === 0} onClick={() => setOffset(offset - 25)}><UiText>Previous</UiText></button>
        <button type="button" className="btn btn-secondary" disabled={busy || !result.hasMore} onClick={() => setOffset(offset + 25)}><UiText>Next</UiText></button>
      </div>}
    </section>
    {newStatus && <ConfirmDialog title={newStatus === "active" ? uiTranslate("Activate selected accounts?") : uiTranslate("Deactivate selected accounts?")}
      message={uiMessage("This changes login access for {0} selected staff accounts.",[selected.length])} danger={newStatus === "inactive"}
      confirmLabel={newStatus === "active" ? "Activate accounts" : "Deactivate accounts"} onConfirm={updateSelected}
      onCancel={() => { if (!busy) setNewStatus(""); }} />}
    {employee && <dialog ref={management} className="staff-access-dialog" aria-labelledby="manage-access-title"
      onClose={() => setManagementId("")} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <header>
        <div><h3 id="manage-access-title"><UiText>Manage access for</UiText>{" "}{employee.name}</h3><p>{employee.email}</p></div>
        <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => management.current?.close()}><UiText>Close</UiText></button>
      </header>
      {error && <p className="form-error" role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
      <p><UiText>Changes save as you select them. Permissions from assigned custom roles are managed in</UiText>{" "}<Link to="/admin/custom-roles" onClick={() => management.current?.close()}><UiText>Custom Roles</UiText></Link>.</p>
      {employee.role === "staff" && <p><button className="btn btn-secondary" disabled={busy} type="button"
        onClick={() => {
          if (employee.status !== "active" || window.confirm(`Deactivate ${employee.name}’s account?`)) setStaffStatus(employee);
        }}>{employee.status === "active" ? uiTranslate("Deactivate account") : uiTranslate("Activate account")}</button></p>}
      <div className="staff-workspace-list">
        {Object.entries(workspaces).map(([key, { title, leadership, description }]) => {
          const grant = employee.workspaceGrants.find(({ workspace }) => workspace === key);
          return <fieldset key={key}>
            <legend>{title}</legend>
            <label><input type="checkbox" checked={Boolean(grant)} disabled={busy || (!grant && employee.status !== "active")}
              onChange={(event) => save(employee, key, event.target.checked)} />{" "}<UiText>Assign</UiText>{" "}{title}</label>
            <small>{description}</small>
            {leadership && grant && <details>
              <summary>{title}{" "}<UiText>permissions (</UiText>{grant.permissions.length}{" "}<UiText>enabled)</UiText></summary>
              {Object.entries(leadershipPermissions).map(([permission, label]) => {
                const enabled = grant.permissions.includes(permission);
                return <label key={permission}><input type="checkbox" checked={enabled}
                  disabled={busy || (!enabled && employee.status !== "active")}
                  onChange={(event) => savePermission(employee, key, permission, event.target.checked)} /> {label}</label>;
              })}
            </details>}
          </fieldset>;
        })}
      </div>
    </dialog>}
  </DashboardLayout>;
}
