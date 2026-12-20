import React,{useEffect,useState} from "react";
import packageInfo from "../../package.json";
import {MISSING_API_MESSAGE} from "../services/browserSession";
export default function ApiHealthBanner(){
 const [warning,setWarning]=useState("");
 useEffect(()=>{
  let active=true;const check=async()=>{
   try{
    const base=import.meta.env.VITE_API_URL||"http://localhost:5000/api";
    const response=await fetch(base.replace(/\/$/,"")+"/health",{signal:AbortSignal.timeout(8000)});
    const data=await response.json();
    if(active)setWarning(response.status===404?MISSING_API_MESSAGE:!response.ok||!data.success?"The server database is not ready. Contact your administrator.":
      data.version!==(import.meta.env.VITE_EXPECTED_API_VERSION||packageInfo.version)?"The portal and API versions differ. Contact your administrator.":"");
   }catch{if(active)setWarning("The portal cannot reach the API. Check your connection or contact your administrator.");}
  };
  const missing=()=>{if(active)setWarning(MISSING_API_MESSAGE);};
  check();window.addEventListener("online",check);
  window.addEventListener("campus-api-missing-route",missing);
  return()=>{active=false;window.removeEventListener("online",check);window.removeEventListener("campus-api-missing-route",missing);};
 },[]);
 return warning?<div role="alert" className="api-health-banner">{warning}</div>:null;
}
