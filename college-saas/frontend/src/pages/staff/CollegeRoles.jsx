import { useEffect, useState } from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../services/api";
import "../../styles/campus-facilities.css";

const endpoint = "/college-roles";
const label = (key) => key.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

function useRemote(path) {
  const [result, setResult] = useState(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [offset, setOffset] = useState(0);
  const [revision, refresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    api.get(path, { params: { offset }, signal: controller.signal })
      .then(({ data }) => setResult(data.data))
      .catch((error) => { if (!controller.signal.aborted) setStatus(apiErrorMessage(error)); });
    return () => controller.abort();
  }, [path, offset, revision]);
  async function save(method, url, data, onSaved) {
    setBusy(true);
    setStatus("");
    try {
      const response = await api[method](url, data);
      setStatus(response.data.message);
      refresh((value) => value + 1);
      onSaved?.(response.data.data);
    } catch (error) {
      setStatus(apiErrorMessage(error));
    } finally { setBusy(false); }
  }
  return { result, status, busy, offset, setOffset, save };
}

function Pages({ records }) {
  return (records.offset > 0 || records.result?.hasMore) &&
    <div className="campus-actions">
      <button className="btn btn-secondary" disabled={!records.offset || records.busy} onClick={() => records.setOffset(records.offset - 25)}>Previous</button>
      <button className="btn btn-secondary" disabled={!records.result?.hasMore || records.busy} onClick={() => records.setOffset(records.offset + 25)}>Next</button>
    </div>;
}

export default function CollegeRoles() {
  const records = useRemote(endpoint);
  const [selected, select] = useState(null);
  const [copyFrom, setCopyFrom] = useState(null);
  const current = records.result?.items.find((row) => row.id === selected);
  return <DashboardLayout title="Custom College Roles"><div className="campus-facility">
    <h2>Custom college roles</h2>
    <p>Build roles from existing workspaces and leadership permissions. Employees keep any permissions assigned directly or through another role.</p>
    {records.status && <p role="status">{records.status}</p>}
    {records.result && <>
      <section><h3>Roles</h3><div className="campus-actions">
        <button className="btn btn-primary" onClick={() => { setCopyFrom(null); select(null); }}>New role</button>
        {records.result.items.map((row) => <button className="btn btn-secondary" key={row.id}
          onClick={() => { setCopyFrom(null); select(row.id); }} aria-pressed={row.id === selected}>{row.name} ({row._count.members})</button>)}
      </div><Pages records={records} /></section>
      {current && <button type="button" className="btn btn-secondary" disabled={records.busy}
        onClick={() => { setCopyFrom(current); select(null); }}>Duplicate role</button>}
      <RoleEditor key={current?.id || copyFrom?.id + "/copy"} role={current} source={copyFrom} records={records} onSaved={(row) => {
        if (current) return;
        records.setOffset(0);
        setCopyFrom(null);
        if (row) select(row.id);
      }} />
      {current && <Members key={current.id} role={current} />}
    </>}
  </div></DashboardLayout>;
}

function RoleEditor({ role, source, records, onSaved }) {
  const [name, setName] = useState(role?.name || (source ? `${source.name.slice(0, 90)} copy` : ""));
  const [grants, setGrants] = useState(() => Object.fromEntries(((role || source)?.workspaces || []).map((row) => [row.workspace, row.permissions])));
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
  return <section><h3>{role ? "Edit role" : source ? "Copy role permissions" : "New role"}</h3>
    {source && <p>The new role starts with the source role’s permissions and has no members.</p>}
    <form onSubmit={(event) => {
      event.preventDefault();
      records.save(role ? "put" : "post", role ? `${endpoint}/${role.id}` : endpoint,
        { name, workspaces: Object.entries(grants).map(([workspace, permissions]) => ({ workspace, permissions })) }, onSaved);
    }}>
      <label>Role name<input required maxLength={100} value={name} onChange={(event) => setName(event.target.value)} /></label>
      <fieldset><legend>Workspaces</legend>
        {records.result.catalog.map(({ key, permissions }) => <div className="campus-row" key={key}>
          <label><span><input type="checkbox" checked={Object.hasOwn(grants, key)} onChange={() => toggle(key)} /> {label(key)}</span></label>
          {grants[key] && permissions.map((permission) => <label key={permission}><span>
            <input type="checkbox" checked={grants[key].includes(permission)} onChange={() => togglePermission(key, permission)} /> {label(permission)}
          </span></label>)}
        </div>)}
      </fieldset>
      <button className="btn btn-primary" disabled={records.busy}>Save role</button>
    </form>
  </section>;
}

function Members({ role }) {
  const [search, setSearch] = useState("");
  return <section><h3>Assign {role.name}</h3>
    <label>Find staff<input type="search" value={search} maxLength={120} onChange={(event) => setSearch(event.target.value)} /></label>
    <MemberList key={search} role={role} search={search} />
  </section>;
}

function MemberList({ role, search }) {
  const path = `${endpoint}/${role.id}/members`;
  const records = useRemote(`${path}?search=${encodeURIComponent(search)}`);
  return <>
    {records.status && <p role="status">{records.status}</p>}
    {records.result?.items.map((row) => <label key={row.id}><span>
      <input type="checkbox" checked={row.member} disabled={records.busy || (!row.member && row.status !== "active")}
        onChange={(event) => records.save("put", `${path}/${row.id}`, { enabled: event.target.checked })} /> {row.name} · {row.email}
    </span></label>)}
    <Pages records={records} />
  </>;
}
