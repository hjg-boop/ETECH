import React,{useState} from "react";
import api from "../../services/api";
export default function ProgramPolicy({branches}){
 const [id,setId]=useState(""),[mode,setMode]=useState("percentage"),[pass,setPass]=useState(40),[backlogs,setBacklogs]=useState(0);
 const [bands,setBands]=useState("90,O,10\n80,A+,9\n70,A,8\n60,B+,7\n50,B,6\n40,C,5\n0,F,0"),[message,setMessage]=useState("");
 function select(v){
  setId(v);const p=branches.find(b=>b._id===v)?.gradingPolicy;
  if(p){setMode(p.mode);setPass(p.passPercent);setBacklogs(p.maxBacklogs);setBands(p.bands.map(b=>[b.min,b.grade,b.points].join(",")).join("\n"));}
 }
 return <form className="card" onSubmit={async e=>{
  e.preventDefault();try {
   const parsed=bands.trim().split("\n").map(line=>{const [min,grade,points]=line.split(",");return {min:Number(min),grade:grade?.trim(),points:Number(points)}});
   await api.put("/branches/"+id,{gradingPolicy:{mode,passPercent:Number(pass),maxBacklogs:Number(backlogs),bands:parsed}});
   setMessage("Policy saved for future mark entries.");
  }catch(err){setMessage(err.response?.data?.message||"Unable to save policy");}
 }}><h3>Program grading policy</h3>
 <label>Program<select required value={id} onChange={e=>select(e.target.value)}><option value="">Choose program</option>{branches.map(b=><option key={b._id} value={b._id}>{b.name}</option>)}</select></label>
 <label>Grading display<select value={mode} onChange={e=>setMode(e.target.value)}><option value="percentage">Percentage</option><option value="cgpa">CGPA</option></select></label>
 <label>Pass percentage<input type="number" min="0" max="100" value={pass} onChange={e=>setPass(e.target.value)}/></label>
 <label>Maximum backlogs<input type="number" min="0" max="50" value={backlogs} onChange={e=>setBacklogs(e.target.value)}/></label>
 <label>Grade bands, minimum, grade, points<textarea rows="8" value={bands} onChange={e=>setBands(e.target.value)}/></label>
 <button className="btn btn-primary">Save policy</button>{message&&<p role="status">{message}</p>}</form>;
}
