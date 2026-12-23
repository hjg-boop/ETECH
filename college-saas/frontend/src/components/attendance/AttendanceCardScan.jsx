import React,{useState,useRef,useEffect} from "react";
import api from "../../services/api";
export default function AttendanceCardScan({slot,onMark}){
 const [value,setValue]=useState(""),[camera,setCamera]=useState(false),[message,setMessage]=useState("");
 const video=useRef(null),stream=useRef(null),timer=useRef(null);
 function stop(){clearInterval(timer.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;setCamera(false);}
 useEffect(()=>()=>{clearInterval(timer.current);stream.current?.getTracks().forEach(t=>t.stop());},[]);
 async function identify(raw){
  try {
   const match=String(raw).match(/\/verify-id\/student\/([a-f0-9]{24})\/([a-f0-9]{24})(?:$|[?#])/i);
   if(!match) throw Error("Enter a student ID card QR link.");
   const r=await api.post("/attendance/identify-card",{studentId:match[1],code:match[2],
    branch:slot.branch?._id||slot.branch,subject:slot.subject?._id||slot.subject,year:slot.year,semester:slot.semester,section:slot.section});
   onMark(r.data.data.id);setMessage("Marked present in draft. Save attendance to confirm.");setValue("");
  }catch(e){setMessage(e.response?.data?.message||e.message);}
 }
 async function start(){
  if(!("BarcodeDetector" in window)){setMessage("Camera scanning is unavailable in this browser. Paste the card link or use the roster.");return;}
  try{
   const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}});stream.current=media;setCamera(true);
   requestAnimationFrame(()=>{if(video.current){video.current.srcObject=media;video.current.play();}});
   const detector=new window.BarcodeDetector({formats:["qr_code"]});let scanning=false;
   timer.current=setInterval(async()=>{if(scanning||!video.current||video.current.readyState<2)return;scanning=true;
    try{const codes=await detector.detect(video.current);if(codes.length){stop();await identify(codes[0].rawValue);}}catch{}finally{scanning=false;}},500);
  }catch{stop();setMessage("Camera access unavailable. Use the roster or paste the card link.");}
 }
 return <section className="card"><h3>Scan student ID</h3>
 <button type="button" className="btn" onClick={camera?stop:start}>{camera?"Stop camera":"Open camera"}</button>
 {camera&&<video ref={video} muted playsInline style={{width:"100%",maxWidth:320}}/>}
 <form onSubmit={e=>{e.preventDefault();identify(value);}}><label>Card verification link<input value={value} onChange={e=>setValue(e.target.value)} required/></label><button className="btn">Mark present</button></form>
 {message&&<p role="status">{message}</p>}</section>;
}
