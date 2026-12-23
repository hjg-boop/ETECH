import React,{useState} from "react";
import api from "../../services/api";
export default function PrivacyControls(){
 const [report,setReport]=useState(null);
 const [id,setId]=useState(""),[channel,setChannel]=useState("sms"),[evidence,setEvidence]=useState(""),[message,setMessage]=useState("");
 const base="/privacy/students/"+encodeURIComponent(id.trim());
 async function run(fn){try{const response=await fn();setReport(response?.data?.data || null);setMessage(response?.data?.message || "Saved.");}catch(e){setMessage(e.response?.data?.message||"Request failed.");}}
 return <section className="card"><h3>Student privacy and consent</h3>
 <label>Student record ID<input value={id} onChange={e=>setId(e.target.value)} placeholder="Student ID"/></label>
 <label>Message channel<select value={channel} onChange={e=>setChannel(e.target.value)}><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option></select></label>
 <label>Consent evidence reference<input value={evidence} onChange={e=>setEvidence(e.target.value)} maxLength={300}/></label>
 <button disabled={!id||!evidence} className="btn" onClick={()=>run(()=>api.put(base+"/consent",{channel,granted:true,evidence}))}>Record consent</button>
 <button disabled={!id} className="btn" onClick={()=>run(()=>api.put(base+"/consent",{channel,granted:false}))}>Withdraw consent</button>
 <button disabled={!id} className="btn" onClick={()=>run(async()=>{
  const r=await api.get(base+"/export");const url=URL.createObjectURL(new Blob([JSON.stringify(r.data.data,null,2)],{type:"application/json"}));
  const a=document.createElement("a");a.href=url;a.download="student-data.json";a.click();URL.revokeObjectURL(url);
 })}>Export student data</button>
 <button disabled={!id} className="btn danger-action" onClick={()=>{if(window.confirm("Anonymise identity fields? This cannot be undone. Review retention obligations first."))run(()=>api.post(base+"/anonymise",{confirm:true}));}}>Anonymise identity</button>
 {report&&<details><summary>Verification report</summary><pre className="privacy-report">{JSON.stringify(report,null,2)}</pre></details>}{message&&<p role="status">{message}</p>}</section>;
}
