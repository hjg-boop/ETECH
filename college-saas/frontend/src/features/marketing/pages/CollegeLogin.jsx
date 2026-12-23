import React,{useState} from "react";
import {Link} from "react-router-dom";
import {rootDomain} from "../../../utils/tenant";
import {PLATFORM_NAME} from "./Landing";
import "./marketing.css";
export default function CollegeLogin(){
 const [code,setCode]=useState(""),[error,setError]=useState("");
 function submit(e){e.preventDefault();const slug=code.trim().toLowerCase();if(!/^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/.test(slug)||slug.includes("--")||["www","api","app","admin","platform","mail","email","support","help","billing","status","docs","blog","static","assets","cdn","login","signup","register","dashboard","demo","test","staging","root","ftp"].includes(slug)){setError("Enter the college code provided by your college.");return;}
 if(rootDomain){window.location.assign("https://"+slug+"."+rootDomain+"/login");}
 else{window.location.assign("/login?tenant="+encodeURIComponent(slug));}
 }
 return <div className="mk"><div className="mk-wrap"><nav className="mk-nav"><Link className="mk-brand" to="/">{PLATFORM_NAME}</Link></nav><main className="mk-section" style={{maxWidth:500,margin:"auto"}}><section className="mk-card" style={{padding:24}}><h1>Enter your college code</h1><p>Use the code provided by your college to open its secure login.</p><form onSubmit={submit}><label className="mk-field">College code<input required autoComplete="organization" maxLength={30} value={code} onChange={e=>{setCode(e.target.value);setError("");}} placeholder="e.g. nan"/></label>{error&&<p role="alert">{error}</p>}<button className="mk-btn mk-btn-primary" style={{minHeight:44,width:"100%",marginTop:16}}>Continue to college login</button></form></section></main></div></div>;
}
