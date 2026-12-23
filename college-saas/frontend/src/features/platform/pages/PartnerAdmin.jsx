import TableActions from "../../../components/ui/TableActions";
import React,{useEffect,useState} from "react";
import platformApi from "../../../services/platformApi";
import {Link} from "react-router-dom";
import "../../../styles/erp-import.css";
export default function PartnerAdmin(){
 const [rows,setRows]=useState([]),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 function failed(e){setError(e.response?.data?.message||"Request failed");}
 async function load(){try{setRows((await platformApi.get("/platform/partners")).data.data);}catch(e){failed(e);}}
 useEffect(()=>{load();},[]);
 async function create(e){e.preventDefault();const form=e.currentTarget;setBusy(true);setError("");try{await platformApi.post("/platform/partners",Object.fromEntries(new FormData(form)));form.reset();await load();}catch(e){failed(e);}finally{setBusy(false);}}
 return <main className="dashboard-content"><header className="page-header"><h2>Reseller partners</h2><Link className="btn" to="/platform/dashboard">Platform console</Link></header><section className="card card-pad erp-import"><h3>Create partner account</h3><p>Partners use the platform sign-in with mandatory authenticator verification. They cannot access platform billing, support or other partners' colleges.</p><form className="erp-fields" onSubmit={create}><label>Name<input name="name" required maxLength={120}/></label><label>Email<input name="email" type="email" required/></label><label>Initial password<input name="password" type="password" autoComplete="new-password" minLength={12} required/></label><button className="btn btn-primary" disabled={busy}>Create partner</button></form>{error&&<p role="alert">{error}</p>}</section><section className="card card-pad"><h3>Partners</h3>{!rows.length?<p>No partners yet.</p>:<div className="table-wrap"><table className="data-table"><thead><tr><th>Name</th><th>Email</th><th>Colleges</th><th>Status</th><th>Action</th></tr></thead><tbody>{rows.map(r=><tr key={r.id}><td>{r.name}</td><td>{r.email}</td><td>{r._count.partnerColleges}</td><td>{r.disabled?"Disabled":"Active"}</td><td><TableActions><button className="btn" onClick={async()=>{if(!window.confirm(r.disabled?"Enable this partner?":"Disable this partner and revoke current sessions?"))return;try{await platformApi.patch("/platform/partners/"+r.id,{disabled:!r.disabled});await load();}catch(e){failed(e);}}}>{r.disabled?"Enable":"Disable"}</button></TableActions></td></tr>)}</tbody></table></div>}</section></main>;
}
