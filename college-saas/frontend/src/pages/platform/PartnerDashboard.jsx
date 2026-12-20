import TableActions from "../../components/TableActions";
import React,{useEffect,useState} from "react";
import {Link,useNavigate} from "react-router-dom";
import platformApi from "../../services/platformApi";
import "../../styles/erp-import.css";
export default function PartnerDashboard(){
 const nav=useNavigate(),[rows,setRows]=useState(null),[error,setError]=useState(""),[invite,setInvite]=useState(null),[busy,setBusy]=useState(false),[selected,setSelected]=useState(null),[notes,setNotes]=useState("");
 const fail=e=>setError(e.response?.data?.message||"Request failed");
 async function load(){try{setRows((await platformApi.get("/platform/partner/colleges")).data.data);}catch(e){if(e.response?.status===401)nav("/platform");else fail(e);}}
 useEffect(()=>{load();},[]);
 async function generate(){setBusy(true);setError("");try{setInvite((await platformApi.post("/platform/partner/invites")).data.data);}catch(e){fail(e);}finally{setBusy(false);}}
 async function save(e){e.preventDefault();setBusy(true);try{await platformApi.patch("/platform/partner/colleges/"+selected.id,{notes});setSelected(null);await load();}catch(e){fail(e);}finally{setBusy(false);}}
 return <main className="dashboard-content"><header className="page-header"><div><h2>Partner workspace</h2><p>Invite colleges and manage your own onboarding portfolio.</p></div><button className="btn" onClick={async()=>{await platformApi.post("/platform/logout");sessionStorage.removeItem("platformSignedIn");nav("/platform");}}>Sign out</button></header>
 <section className="card card-pad erp-import"><h3>Invite a college</h3><p>Give the college owner a one-time invitation code. They create their own account, choose their password and accept the terms.</p><button className="btn btn-primary" disabled={busy} onClick={generate}>Create invitation</button>{invite&&<div><label>One-time invitation code<input readOnly value={invite.code}/></label><p>Expires {new Date(invite.expiresAt).toLocaleString()}. Send securely; the owner enters it in the signup form.</p><button className="btn" onClick={()=>navigator.clipboard?.writeText(invite.code)}>Copy code</button><Link className="btn" to="/signup" target="_blank">Open signup</Link></div>}</section>
 {error&&<p role="alert" className="form-error">{error}</p>}
 <section className="card card-pad"><h3>My colleges</h3>{!rows?<p>Loading…</p>:!rows.length?<p>No colleges have used your invitations yet.</p>:<div className="table-wrap"><table className="data-table"><thead><tr><th>College</th><th>Plan</th><th>Status</th><th>Onboarding notes</th><th>Actions</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.name}</td><td>{r.plan}</td><td>{r.status}</td><td>{r.partnerNotes||"—"}</td><td><TableActions><button className="btn" onClick={()=>{setSelected(r);setNotes(r.partnerNotes||"");}}>Edit</button> <a className="btn" href={r.portalUrl} target="_blank" rel="noreferrer">Login</a></TableActions></td></tr>)}</tbody></table></div>}</section>
 {selected&&<form className="card card-pad erp-import" onSubmit={save}><h3>Onboarding notes — {selected.name}</h3><textarea value={notes} maxLength={500} onChange={e=>setNotes(e.target.value)}/><button className="btn btn-primary" disabled={busy}>Save notes</button><button className="btn" type="button" onClick={()=>setSelected(null)}>Cancel</button></form>}
 </main>;
}
