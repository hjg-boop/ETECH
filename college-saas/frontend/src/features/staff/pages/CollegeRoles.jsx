import { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import WorkspaceIcon from "../../../components/ui/WorkspaceIcon";
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/campus-facilities.css";
import "../../../styles/college-roles.css";

const endpoint = "/college-roles";
const label = (key) => key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase()).replace(/^Hr\b/, "HR");
const workspaceIcons = {
  principal: "cap", vice_principal: "cap", examination_cell: "file",
  placement_officer: "chart", admission_officer: "users", hr_manager: "users",
  librarian: "book", hostel_warden: "home", transport_manager: "calendar",
  canteen_staff: "wallet", receptionist: "person", website_manager: "file",
  maintenance_support: "file",
};

function useRemote(path) {
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { params: { offset }, signal: controller.signal })
      .then(({ data }) => setResult(data.data))
      .catch((error) => { if (!controller.signal.aborted) setStatus({ error: true, message: apiErrorMessage(error) }); });
    return () => controller.abort();
  }, [path, offset, revision]);
  async function save(method, url, data, onSaved) {
    setBusy(true);
    setStatus(null);
    try {
      const response = await api[method](url, data);
      setStatus({ message: response.data.message });
      refresh((value) => value + 1);
      onSaved?.(response.data.data);
    } catch (error) {
      setStatus({ error: true, message: apiErrorMessage(error) });
    } finally { setBusy(false); }
  }
  return { result, status, busy, offset, setOffset, save, refresh: () => refresh(value => value + 1) };
}

function Feedback({ status }) {
  return status && <p className={`roles-feedback ${status.error ? "roles-feedback-error" : "roles-feedback-success"}`} role={status.error ? "alert" : "status"}>{status.message}</p>;
}

function Pages({ records }) {
  return (records.offset > 0 || records.result?.hasMore) &&
    <div className="campus-actions roles-pagination">
      <button className="btn btn-secondary" disabled={!records.offset || records.busy} onClick={() => records.setOffset(Math.max(0, records.offset - 25))}>Previous</button>
      <button className="btn btn-secondary" disabled={!records.result?.hasMore || records.busy} onClick={() => records.setOffset(records.offset + 25)}>Next</button>
    </div>;
}

export default function CollegeRoles() {
  const records = useRemote(endpoint);
  const [selected, select] = useState(null);
  const [copyFrom, setCopyFrom] = useState(null);
  const [draft, setDraft] = useState(0);
  const current = records.result?.items.find((row) => row.id === selected);
  function newRole() {
    setCopyFrom(null);
    select(null);
    setDraft(value => value + 1);
  }
  return <DashboardLayout title="Custom College Roles"><div className="campus-facility college-roles">
    <header className="page-header roles-page-header">
      <div><h2>Custom college roles</h2><p>Create staff roles, choose their workspaces and assign individual permissions.</p></div>
      <button type="button" className="btn btn-primary" disabled={records.busy || !records.result} onClick={newRole}><WorkspaceIcon name="plus" size={18}/> New role</button>
    </header>
    {!records.result && <Feedback status={records.status}/>}
    {!records.result && !records.status?.error && <div className="roles-loading" role="status">Loading roles…</div>}
    {records.result && <div className="roles-layout">
      <section className="roles-directory">
        <h3>College roles</h3>
        <nav className="roles-list" aria-label="College roles">
          {records.result.items.map((row) => <button type="button" className="roles-list-item" key={row.id}
            disabled={records.busy} onClick={() => { setCopyFrom(null); select(row.id); }} aria-pressed={row.id === selected}>
            <span className="roles-list-icon"><WorkspaceIcon name="users" size={19}/></span>
            <span className="roles-list-copy"><strong>{row.name}</strong><small>{row._count.members} {row._count.members === 1 ? "member" : "members"}</small></span>
            <WorkspaceIcon name="next" size={16}/>
          </button>)}
        </nav>
        {!records.result.items.length && <p className="roles-muted">No custom roles created yet.</p>}
        <Pages records={records}/>
      </section>
      <div className="roles-main">
        <RoleEditor key={"editor/" + (current?.id || (copyFrom ? copyFrom.id + "/copy" : "new/" + draft))} role={current} source={copyFrom} records={records}
          onDuplicate={current ? () => { setCopyFrom(current); select(null); } : null}
          onSaved={(row) => {
            if (current) return;
            records.setOffset(0);
            setCopyFrom(null);
            if (row) select(row.id);
          }}/>
        {current && <Members key={"members/" + current.id} role={current} onChanged={records.refresh}/>}
      </div>
    </div>}
  </div></DashboardLayout>;
}

function RoleEditor({ role, source, records, onSaved, onDuplicate }) {
  const [name, setName] = useState(role?.name || (source ? `${source.name.slice(0, 90)} copy` : ""));
  const [grants, setGrants] = useState(() => Object.fromEntries(((role || source)?.workspaces || []).map((row) => [row.workspace, row.permissions])));
  const selectedCount = Object.keys(grants).length;
  const toggle = (key) => setGrants((value) => {
    const copy = { ...value };
    if (Object.hasOwn(copy, key)) delete copy[key];
    else copy[key] = [];
    return copy;
  });
  function togglePermission(key, permission) {
    setGrants((value) => ({
      ...value, [key]: value[key].includes(permission) ? value[key].filter((item) => item !== permission) : [...value[key], permission],
    }));
  }
  return <section className="roles-editor">
    <div className="roles-editor-heading">
      <div><h3>{role ? "Edit role" : source ? "Copy role permissions" : "New role"}</h3>
        <p className="roles-muted">{source ? "The copy starts with the original permissions and no members." : "Choose only the access this role needs."}</p></div>
      {onDuplicate && <button type="button" className="btn btn-secondary" disabled={records.busy} onClick={onDuplicate}>Duplicate role</button>}
    </div>
    <form className="roles-form" onSubmit={(event) => {
      event.preventDefault();
      records.save(role ? "put" : "post", role ? `${endpoint}/${role.id}` : endpoint,
        { name, workspaces: Object.entries(grants).map(([workspace, permissions]) => ({ workspace, permissions })) }, onSaved);
    }}>
      <label className="roles-name-field" htmlFor="role-name">Role name
        <input id="role-name" required maxLength={100} placeholder="e.g. Academic coordinator" value={name} disabled={records.busy} onChange={(event) => setName(event.target.value)} />
      </label>
      <fieldset className="roles-workspaces" disabled={records.busy}>
        <legend>Workspaces</legend>
        <div className="roles-workspace-heading"><p className="roles-muted">Select workspaces this role can access.</p><span className="roles-selection" aria-live="polite">{selectedCount} of {records.result.catalog.length} selected</span></div>
        <div className="roles-workspace-grid">
          {records.result.catalog.map(({ key, permissions }) => {
            const chosen = Object.hasOwn(grants, key);
            return <div className={`roles-workspace-card${chosen ? " is-selected" : ""}${chosen && permissions.length ? " has-permissions" : ""}`} key={key}>
              <label className="roles-choice">
                <span className="roles-workspace-icon"><WorkspaceIcon name={workspaceIcons[key] || "file"} size={20}/></span>
                <span className="roles-choice-copy"><strong>{label(key)}</strong>
                  {permissions.length > 0 && <small>{chosen ? `${grants[key].length} permissions selected` : "Configurable permissions"}</small>}
                </span>
                <input type="checkbox" aria-label={label(key)} checked={chosen} onChange={() => toggle(key)} />
              </label>
              {chosen && permissions.length > 0 && <div className="roles-permission-grid" role="group" aria-label={`${label(key)} permissions`}>
                {permissions.map((permission) => <label className="roles-permission-choice" key={permission}>
                  <input type="checkbox" checked={grants[key].includes(permission)} onChange={() => togglePermission(key, permission)} /> <span>{label(permission)}</span>
                </label>)}
              </div>}
            </div>;
          })}
        </div>
      </fieldset>
      <Feedback status={records.status}/>
      <div className="roles-save-bar">
        <p className="roles-muted">Direct permissions and permissions from other roles are not removed.</p>
        <button type="submit" className="btn btn-primary" disabled={records.busy}>{records.busy ? "Saving…" : "Save role"}</button>
      </div>
    </form>
  </section>;
}

function Members({ role, onChanged }) {
  const [search, setSearch] = useState("");
  return <section className="roles-members">
    <div className="roles-editor-heading"><div><h3>Assign {role.name}</h3><p className="roles-muted">Select staff who should receive this role.</p></div></div>
    <label className="roles-name-field" htmlFor="role-member-search">Find staff<input id="role-member-search" type="search" placeholder="Search by name or email" value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} /></label>
    <MemberList key={search} role={role} search={search} onChanged={onChanged}/>
  </section>;
}

function MemberList({ role, search, onChanged }) {
  const path = `${endpoint}/${role.id}/members`;
  const records = useRemote(`${path}?search=${encodeURIComponent(search)}`);
  return <>
    <Feedback status={records.status}/>
    {!records.result && !records.status?.error && <p role="status">Loading staff…</p>}
    {records.result?.items.length === 0 && <p className="roles-muted">No matching staff accounts.</p>}
    <div className="roles-member-list">
      {records.result?.items.map((row) => <label className="roles-member-row" key={row.id}>
        <span className="roles-list-icon"><WorkspaceIcon name="person" size={18}/></span>
        <span className="roles-member-copy"><strong>{row.name}</strong><small>{row.email}</small>{row.status !== "active" && <small>{label(row.status)}</small>}</span>
        <input type="checkbox" aria-label={`Assign role to ${row.name}`} checked={row.member} disabled={records.busy || (!row.member && row.status !== "active")}
          onChange={(event) => records.save("put", `${path}/${row.id}`, { enabled: event.target.checked }, onChanged)} />
      </label>)}
    </div>
    <Pages records={records} />
  </>;
}
