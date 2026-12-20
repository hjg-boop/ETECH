import React, {useEffect, useState} from "react";
import {useLocation} from "react-router-dom";
import contract from "../config/api-contract.json";
import {checkApiHealth, isOfflinePublicPage} from "../services/apiHealth";
import {getTenantRef} from "../utils/tenant";
import {useLanguage} from "./LocalizedText";
import "../styles/api-health.css";

const messages = {
 pending: ["Checking portal availability…", "పోర్టల్ అందుబాటులో ఉందో పరిశీలిస్తున్నాము…"],
 missing: ["The API health route is missing. Ask your administrator to deploy the matching backend.", "API మార్గం అందుబాటులో లేదు. సరైన బ్యాక్‌ఎండ్‌ను డిప్లాయ్ చేయమని నిర్వాహకుడిని అడగండి."],
 mismatch: ["The portal and API releases do not match. Update both deployments before continuing.", "పోర్టల్ మరియు API విడుదలలు సరిపోలలేదు. రెండింటినీ నవీకరించిన తర్వాత కొనసాగించండి."],
 unready: ["The server database or migrations are not ready. Contact your administrator.", "సర్వర్ డేటాబేస్ లేదా మైగ్రేషన్లు సిద్ధంగా లేవు. నిర్వాహకుడిని సంప్రదించండి."],
 invalid: ["The configured API returned an unexpected response. Ask your administrator to check the API URL.", "API నుంచి ఊహించని ప్రతిస్పందన వచ్చింది. API URL తనిఖీ చేయమని నిర్వాహకుడిని అడగండి."],
 unreachable: ["The portal cannot reach the API. Check your connection or contact your administrator.", "పోర్టల్ APIకి కనెక్ట్ కాలేదు. కనెక్షన్‌ను తనిఖీ చేయండి లేదా నిర్వాహకుడిని సంప్రదించండి."],
 route: ["A requested feature is unavailable on this server. Reload the portal after your administrator checks the deployed routes.", "ఈ ఫీచర్ సర్వర్‌లో అందుబాటులో లేదు. నిర్వాహకుడు API మార్గాలను తనిఖీ చేసిన తర్వాత పోర్టల్‌ను మళ్లీ తెరవండి."]
};

// Gate data-dependent screens *before* tenant/auth providers make API calls.
// Marketing and the static demo remain available when the API is down.
export default function ApiHealthGate({children}) {
 const {pathname} = useLocation();
 const language = useLanguage();
 const te = language === "te";
 const [status, setStatus] = useState("pending");
 const [missingRoute, setMissingRoute] = useState(false);
 const [checking, setChecking] = useState(true);
 const [attempt, setAttempt] = useState(0);
 useEffect(() => {
  let active = true;
  const check = async () => {
   const result = await checkApiHealth(import.meta.env.VITE_API_URL || "http://localhost:5000/api", {
    ...contract, version: import.meta.env.VITE_EXPECTED_API_VERSION || contract.version
   });
   if (active) { setStatus(result); setChecking(false); }
  };
  const missing = () => {
   if (active) { setMissingRoute(true); setAttempt(n => n + 1); }
  };
  const online = () => { if (active) setAttempt(n => n + 1); };
  check();
  window.addEventListener("online", online);
  window.addEventListener("campus-api-missing-route", missing);
  return () => {
   active = false;
   window.removeEventListener("online", online);
   window.removeEventListener("campus-api-missing-route", missing);
  };
 }, [attempt]);
 const ready = status === "ready";
 const publicPage = !ready && isOfflinePublicPage(getTenantRef().isMarketing, pathname);
 const warning = ready ? (missingRoute ? "route" : null) : status;
 const retry = () => { setChecking(true); setAttempt(n => n + 1); };
 const banner = warning && (warning !== "pending" || !publicPage) ? (
  <div className={"api-health-banner" + (!ready && !publicPage ? " api-health-blocked" : "")}
       role={warning === "pending" ? "status" : "alert"}>
   <span>{messages[warning][te ? 1 : 0]}</span>
   {warning !== "pending" && (warning === "route" ?
    <button type="button" onClick={() => window.location.reload()}>{te ? "మళ్లీ తెరవండి" : "Reload portal"}</button> :
    <button type="button" onClick={retry} disabled={checking}>{checking ? (te ? "తనిఖీ చేస్తున్నాము…" : "Checking…") : (te ? "మళ్లీ ప్రయత్నించండి" : "Retry connection")}</button>)}
  </div>
 ) : null;
 return <>{banner}{(ready || publicPage) && children}</>;
}
