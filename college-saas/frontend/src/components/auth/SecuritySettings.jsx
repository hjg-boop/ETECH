import React,{useState} from "react";
import api from "../../services/api";
import {useAuth} from "../../context/AuthContext";
import MfaVerification from "./MfaVerification";
export default function SecuritySettings(){
 const [password,setPassword]=useState(""),[mfa,setMfa]=useState(null),[codes,setCodes]=useState(null),[message,setMessage]=useState("");
 const [days,setDays]=useState(7),[email,setEmail]=useState(""),[ip,setIp]=useState("");
 const {completeMfa,logout}=useAuth();
 return <section className="card"><h3>Account security</h3>
 {mfa?<MfaVerification client={api} base="/auth" challenge={mfa} setupRequired onComplete={d=>{
  completeMfa(d);setMfa(null);setCodes(d.recoveryCodes);setPassword("");
 }}/>:<form onSubmit={async e=>{e.preventDefault();try {const r=await api.post("/auth/mfa/enroll",{password});setMfa(r.data.data.challenge);}
 catch(err){setMessage(err.response?.data?.message||"Could not start setup");}}}>
 <label>Current password<input type="password" autoComplete="current-password" required value={password} onChange={e=>setPassword(e.target.value)}/></label>
 <button className="btn">Set up authenticator</button></form>}
 {codes&&<><p>Save these single-use recovery codes securely.</p><pre>{codes.join("\n")}</pre></>}
 <label>Grace period in days<input type="number" min="0" max="30" value={days} onChange={e=>setDays(Number(e.target.value))}/></label>
 <button className="btn" onClick={async()=>{try{await api.put("/auth/mfa-policy",{required:true,graceDays:days});setMessage("Authenticator required for college admins.");}catch(e){setMessage(e.response?.data?.message||"Enable your authenticator first.");}}}>Require MFA for college admins</button>
 <button className="btn" onClick={async()=>{try{await api.put("/auth/mfa-policy",{required:false});setMessage("Policy updated.");}catch(e){setMessage(e.response?.data?.message||"Unable to update policy.");}}}>Remove MFA requirement</button>
 <button className="btn" onClick={async()=>{try{await api.post("/auth/logout-everywhere");logout();}catch(e){setMessage(e.response?.data?.message||"Unable to revoke sessions.");}}}>Log out everywhere</button>
 <form onSubmit={async e=>{e.preventDefault();try{await api.post("/auth/unlock",{email,ip});setMessage("Unlock request processed.");}catch(err){setMessage(err.response?.data?.message || "Unlock failed.");}}}>
 <label>Account email<input required type="email" value={email} onChange={e=>setEmail(e.target.value)}/></label>
 <label>IP address (optional)<input value={ip} onChange={e=>setIp(e.target.value)}/></label>
 <button className="btn">Unlock account</button></form>
 {message&&<p role="status">{message}</p>}</section>;
}
