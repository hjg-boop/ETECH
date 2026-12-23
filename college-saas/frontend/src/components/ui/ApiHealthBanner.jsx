import React, {useEffect, useRef, useState} from "react";
import {useLocation} from "react-router-dom";
import contract from "../../config/api-contract.json";
import {checkApiHealth, createHealthMonitor, isOfflinePublicPage} from "../../services/apiHealth";
import {getTenantRef} from "../../utils/tenant";
import {useLanguage} from "./LocalizedText";
import "../../styles/api-health.css";

const messages = {
 pending: ["Checking portal availability…", "పోర్టల్ అందుబాటులో ఉందో పరిశీలిస్తున్నాము…"],
 missing: ["The API health route is missing. Ask your administrator to deploy the matching backend.", "API మార్గం అందుబాటులో లేదు. సరైన బ్యాక్‌ఎండ్‌ను డిప్లాయ్ చేయమని నిర్వాహకుడిని అడగండి."],
 mismatch: ["The portal and API releases do not match. Update both deployments before continuing.", "పోర్టల్ మరియు API విడుదలలు సరిపోలలేదు. రెండింటినీ నవీకరించిన తర్వాత కొనసాగించండి."],
 unready: ["The server database or migrations are not ready. Contact your administrator.", "సర్వర్ డేటాబేస్ లేదా మైగ్రేషన్లు సిద్ధంగా లేవు. నిర్వాహకుడిని సంప్రదించండి."],
 invalid: ["The configured API returned an unexpected response. Ask your administrator to check the API URL.", "API నుంచి ఊహించని ప్రతిస్పందన వచ్చింది. API URL తనిఖీ చేయమని నిర్వాహకుడిని అడగండి."],
 unreachable: ["The college server may be starting, or your connection may be unavailable.", "కాలేజీ సర్వర్ ప్రారంభమవుతుండవచ్చు లేదా మీ కనెక్షన్ అందుబాటులో లేకపోవచ్చు."],
 route: ["A requested feature is unavailable on this server. Reload the portal after your administrator checks the deployed routes.", "ఈ ఫీచర్ సర్వర్‌లో అందుబాటులో లేదు. నిర్వాహకుడు API మార్గాలను తనిఖీ చేసిన తర్వాత పోర్టల్‌ను మళ్లీ తెరవండి."]
};

// Gate data-dependent screens *before* tenant/auth providers make API calls.
// Marketing and the static demo remain available when the API is down.
export default function ApiHealthGate({children}) {
 const {pathname} = useLocation();
 const language = useLanguage();
 const te = language === "te";
 const [health, setHealth] = useState({status:"pending", checking:true, failures:0, nextDelayMs:null, everReady:false});
 const [missingRoute, setMissingRoute] = useState(false);
 const monitorRef = useRef(null);
 useEffect(() => {
  const monitor = createHealthMonitor({
   check: signal => checkApiHealth(import.meta.env.VITE_API_URL || "http://localhost:5000/api", {
    ...contract, version: import.meta.env.VITE_EXPECTED_API_VERSION || contract.version
   }, {signal}),
   onState: update => {
    setHealth(previous => ({...update, everReady:previous.everReady || update.status === "ready"}));
    if (update.recovered) window.dispatchEvent(new Event("campus-api-recovered"));
   }
  });
  monitorRef.current = monitor;
  const missing = () => { setMissingRoute(true); void monitor.retryNow(); };
  const online = () => { void monitor.retryNow(); };
  const visible = () => { if (!document.hidden) monitor.resume(); };
  window.addEventListener("online", online);
  document.addEventListener("visibilitychange", visible);
  window.addEventListener("campus-api-missing-route", missing);
  void monitor.retryNow();
  return () => {
   monitor.stop();
   monitorRef.current = null;
   window.removeEventListener("online", online);
   document.removeEventListener("visibilitychange", visible);
   window.removeEventListener("campus-api-missing-route", missing);
  };
 }, []);
 const {status, checking, failures, nextDelayMs, everReady} = health;
 const ready = status === "ready";
 const publicPage = isOfflinePublicPage(getTenantRef().isMarketing, pathname);
 // Keep an already-open page mounted during a temporary connectivity problem;
 // incompatible or unready backends still block data-dependent operations.
 const showChildren = ready || publicPage || (everReady && status === "unreachable");
 const warning = ready ? (missingRoute ? "route" : null) : status;
 const blocked = !showChildren;
 const title = warning === "pending" || (warning === "unreachable" && failures < 3)
  ? (te ? "మీ పోర్టల్ సిద్ధమవుతోంది" : "Getting your portal ready")
  : (te ? "పోర్టల్ కనెక్షన్ కోసం వేచి ఉన్నాం" : "Waiting for the portal connection");
 const autoText = checking
  ? (te ? "సర్వర్‌ను తనిఖీ చేస్తున్నాము…" : "Connecting to the server…")
  : (te ? `మళ్లీ ${Math.ceil(nextDelayMs/1000)} సెకన్లలో తనిఖీ చేస్తాము.` : `Automatically retrying in ${Math.ceil(nextDelayMs/1000)} seconds.`);
 const banner = warning && (warning !== "pending" || blocked) ? (
  <div className={blocked ? "api-health-screen" : "api-health-inline"} role="status" aria-live="polite">
   <div className={"api-health-banner" + (blocked ? " api-health-blocked" : "")}>
    {blocked && <><span className="api-health-spinner" aria-hidden="true" /><h2>{title}</h2></>}
    <p>{messages[warning][te ? 1 : 0]}</p>
    {warning === "route" ?
     <button type="button" onClick={() => window.location.reload()}>{te ? "మళ్లీ తెరవండి" : "Reload portal"}</button> :
     <div className="api-health-retry">
      <span>{autoText} {blocked && (te ? "సిద్ధమైన వెంటనే ఈ పేజీ తెరుచుకుంటుంది." : "This page will open when the server is ready.")}</span>
      {!checking && <button type="button" onClick={() => void monitorRef.current?.retryNow()}>{te ? "ఇప్పుడే ప్రయత్నించండి" : "Retry now"}</button>}
     </div>}
   </div>
  </div>
 ) : null;
 return <>{banner}{showChildren && children}</>;
}
