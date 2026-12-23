import TableActions from "../../../components/ui/TableActions";
import React, { useCallback, useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

// Spreadsheet formula guard for anything that came from user-entered data.
const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };

const AdminParents = () => {
  const { showToast } = useToast();
  const [data, setData] = useState({ items: [], total: 0 });
  const [q, setQ] = useState("");
  const [sms, setSms] = useState(false);
  const [busy, setBusy] = useState(false);
  const [creds, setCreds] = useState(null); // shown once

  const load = useCallback(async () => {
    try { const r = await api.get("/parents", { params: { q } }); setData(r.data.data); } catch (e) { showToast(apiErrorMessage(e), "error"); }
  }, [q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = setTimeout(load, q ? 300 : 0); return () => clearTimeout(t); }, [load, q]);

  const generate = async () => {
    setBusy(true);
    try {
      const r = await api.post("/parents/generate", { sendSms: sms });
      showToast(r.data.message, "success");
      setCreds(r.data.data);
      load();
    } catch (e) { showToast(apiErrorMessage(e), "error"); } finally { setBusy(false); }
  };
  const reset = async (p) => {
    if (!window.confirm(`Reset the password for ${p.name} (${p.phone})?`)) return;
    try { const r = await api.post(`/parents/${p._id}/reset-password`); setCreds({ created: [{ phone: r.data.data.phone, name: p.name, password: r.data.data.password, children: p.children.map((c) => c.name) }], single: true }); } catch (e) { showToast(apiErrorMessage(e), "error"); }
  };
  const remove = async (p) => {
    if (!window.confirm(`Remove the account of ${p.name} (${p.phone})? Their children's records are not affected.`)) return;
    try { await api.delete(`/parents/${p._id}`); load(); } catch (e) { showToast(apiErrorMessage(e), "error"); }
  };
  const csv = () => {
    const rows = [["Phone (login)", "Password", "Name", "Children"], ...creds.created.map((c) => [c.phone, c.password, c.name, c.children.join("; ")])];
    const url = URL.createObjectURL(new Blob(["\uFEFF" + rows.map((r) => r.map(cell).join(",")).join("\n")], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "parent-logins.csv"; a.click(); URL.revokeObjectURL(url);
  };

  return (
    <DashboardLayout title="Parent Accounts">
      <div className="page-header"><div><h2>Parent Accounts</h2><p>Give parents a login (their mobile number) to follow attendance, results, fees and the bus. Accounts are made from the Parent phone saved on each student.</p></div></div>

      <div className="card card-pad" style={{ marginBottom: 16 }}>
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <button className="btn btn-primary" onClick={generate} disabled={busy}>{busy ? "Working..." : "Create / update parent accounts"}</button>
          <label style={{ fontSize: 14 }}><input type="checkbox" checked={sms} onChange={(e) => setSms(e.target.checked)} /> Also SMS the login details to parents (uses your message allowance)</label>
        </div>
        <p style={{ fontSize: 13, opacity: 0.75, marginBottom: 0 }}>Students with the same parent phone share one account. Running this again only adds new parents and links new children; existing passwords are not changed.</p>
      </div>

      {creds && (
        <div className="card card-pad" style={{ marginBottom: 16, border: "2px solid var(--brass)" }}>
          <strong>{creds.single ? "New password" : `${creds.created.length} new login${creds.created.length === 1 ? "" : "s"}`}</strong>
          <p style={{ margin: "6px 0", fontSize: 14 }}><strong>Passwords are shown only now.</strong> Download the list and hand the details to parents. They can change their password after logging in.
            {creds.remaining > 0 && ` ${creds.remaining} more parents are waiting - run it again to create them.`}
            {creds.withoutValidPhone > 0 && ` ${creds.withoutValidPhone} student(s) have an invalid parent phone and were skipped.`}
            {creds.smsSent > 0 && ` Login SMS sent to ${creds.smsSent} parent(s).`}</p>
          {creds.created.length > 0 && (
            <>
              <div className="table-wrap" style={{ maxHeight: 260, overflow: "auto" }}>
                <table><thead><tr><th>Login (phone)</th><th>Password</th><th>Name</th><th>Children</th></tr></thead>
                  <tbody>{creds.created.map((c) => <tr key={c.phone}><td>{c.phone}</td><td><code>{c.password}</code></td><td>{c.name}</td><td>{c.children.join(", ")}</td></tr>)}</tbody></table>
              </div>
              <div style={{ marginTop: 10, display: "flex", gap: 8 }}><button className="btn btn-secondary btn-sm" onClick={csv}>Download CSV</button><button className="btn btn-ghost btn-sm" onClick={() => setCreds(null)}>Hide</button></div>
            </>
          )}
          {creds.created.length === 0 && <button className="btn btn-ghost btn-sm" onClick={() => setCreds(null)}>Close</button>}
        </div>
      )}

      <div style={{ marginBottom: 10 }}><input placeholder="Search name or phone" value={q} onChange={(e) => setQ(e.target.value)} style={{ minWidth: 240 }} /></div>
      <div className="table-wrap" style={{ overflowX: "auto" }}>
        <table><thead><tr><th>Parent</th><th>Phone (login)</th><th>Children</th><th>Last login</th><th /></tr></thead>
          <tbody>{data.items.map((p) => (
            <tr key={p._id}><td>{p.name}</td><td>{p.phone}</td><td>{p.children.map((c) => `${c.name || ""} (${c.rollNumber})`).join(", ")}</td><td>{p.lastLoginAt ? new Date(p.lastLoginAt).toLocaleDateString() : "never"}</td>
              <td style={{ whiteSpace: "nowrap" }}><TableActions><button className="btn btn-secondary btn-sm" onClick={() => reset(p)}>Reset password</button>{" "}<button className="btn btn-ghost btn-sm" data-confirmation-handled onClick={() => remove(p)}>Remove</button></TableActions></td></tr>
          ))}</tbody></table>
        {data.items.length === 0 && <div className="empty-state">No parent accounts yet.</div>}
      </div>
      <p style={{ fontSize: 13, opacity: 0.7 }}>{data.total} parent account{data.total === 1 ? "" : "s"}</p>
    </DashboardLayout>
  );
};

export default AdminParents;
