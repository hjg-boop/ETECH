import TableActions from "../../../components/ui/TableActions";
import React,{useEffect,useState} from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import {useLanguage,translate} from "../../../components/ui/LocalizedText";
import api,{apiErrorMessage} from "../../../services/api";
import {useToast} from "../../../context/ToastContext";
import "./attendance-import.css";
const saveBlob=(blob,name)=>{const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
const csvCell=value=>{let s=String(value??"");if(/^[\s]*[=+@-]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"';};
export default function AdminAttendanceImport(){
 useLanguage();
 const {showToast}=useToast(),[kind,setKind]=useState("detailed"),[file,setFile]=useState(null),[replace,setReplace]=useState(false),[preview,setPreview]=useState(null),[history,setHistory]=useState([]),[result,setResult]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const load=()=>api.get("/attendance/imports").then(r=>setHistory(r.data.data)).catch(e=>setError(apiErrorMessage(e)));
 useEffect(()=>{load()},[]);
 const reset=()=>{setPreview(null);setResult(null);setError("");};
 const perform=async fn=>{setBusy(true);setError("");try{await fn();}catch(e){setError(apiErrorMessage(e));}finally{setBusy(false);}};
 const template=format=>perform(async()=>{const r=await api.get("/attendance/imports/template",{params:{kind,format},responseType:"blob"});saveBlob(r.data,"attendance-"+kind+"."+format);});
 const dryRun=()=>perform(async()=>{const fd=new FormData();fd.append("file",file);fd.append("kind",kind);fd.append("replaceLive",String(replace));const r=await api.post("/attendance/imports/preview",fd);setPreview(r.data.data);setResult(null);});
 const commit=()=>{if(!preview?.batchId||preview.rejected||preview.alreadyImported)return;if(!window.confirm(translate("Import every validated row?")))return;perform(async()=>{const r=await api.post("/attendance/imports/"+preview.batchId+"/commit");setResult(r.data.data);setPreview(null);await load();showToast(translate("Attendance import committed"),"success");});};
 const undo=b=>{if(!window.confirm(translate("Undo this entire attendance batch?")))return;perform(async()=>{await api.post("/attendance/imports/"+b.id+"/undo");await load();showToast(translate("Attendance import undone"),"success");});};
 const downloadErrors=()=>{const columns=[...new Set(preview.errors.flatMap(e=>Object.keys(e.values)))];const lines=[["Row",...columns,"Reason"],...preview.errors.map(e=>[e.row,...columns.map(c=>e.values[c]),e.reason])];saveBlob(new Blob(["\uFEFF"+lines.map(row=>row.map(csvCell).join(",")).join("\r\n")],{type:"text/csv;charset=utf-8"}),"attendance-rejected.csv");};
 return <DashboardLayout title={translate("Import past attendance")}>
   <div className="page-header"><div><h2>{translate("Import past attendance")}</h2><p>{translate("Import verified historical records without sending parent alerts.")}</p></div></div>
   {error&&<p className="form-error" role="alert">{error}</p>}
   <div className="card card-pad attendance-import-panel">
    <label>{translate("Import type")}<select value={kind} disabled={busy} onChange={e=>{setKind(e.target.value);setFile(null);setReplace(false);reset()}}><option value="detailed">{translate("Detailed period records")}</option><option value="summary">{translate("Opening balance by subject")}</option></select></label>
    <p>{kind==="detailed"?translate("Roll number, date, period, subject code and P/A/L status. Past dates only."):translate("Roll number, subject, year, semester, held and attended. Optional date range; no artificial daily records.")}</p>
    <p>{translate("Use current enrollment and text-formatted roll numbers. Maximum 5 MB and 5,000 rows.")}</p>
    <div className="attendance-import-actions"><button className="btn btn-secondary" disabled={busy} onClick={()=>template("xlsx")}>{translate("Excel template")}</button><button className="btn btn-secondary" disabled={busy} onClick={()=>template("csv")}>{translate("CSV template")}</button></div>
    {kind==="detailed"&&<label className="attendance-import-check"><input type="checkbox" checked={replace} disabled={busy} onChange={e=>{setReplace(e.target.checked);reset()}}/>{translate("Explicitly replace existing live sessions (all previously recorded students required).")}</label>}
    <label>{translate("Choose spreadsheet")}<input key={kind} type="file" accept=".xlsx,.xls,.csv" disabled={busy} onChange={e=>{setFile(e.target.files?.[0]||null);reset()}}/></label>
    <button className="btn btn-primary" onClick={dryRun} disabled={!file||busy}>{busy?translate("Working…"):translate("Preview import")}</button>
   </div>
   {preview&&<section className="card card-pad attendance-import-panel">
     <h3>{translate("Import preview")}</h3>
     <div className="attendance-import-metrics">{[[translate("Total"),preview.total],[translate("Valid rows"),preview.accepted],[translate("Rejected rows"),preview.rejected],[translate("Live replacements"),preview.replacements||0]].map(([label,value])=><div key={label}><span>{label}</span><strong>{value}</strong></div>)}</div>
     {preview.alreadyImported?<p role="status">{translate("This file was already imported. No duplicate records were added.")}</p>:preview.rejected?<>
       <p className="form-error">{translate("Fix all rejected rows and preview again. Nothing has been imported.")}</p>
       <button className="btn btn-secondary" onClick={downloadErrors}>{translate("Download rejected rows")}</button>
       <div className="table-wrap"><table className="data-table"><thead><tr><th>{translate("Row")}</th><th>{translate("Roll number")}</th><th>{translate("Reason")}</th></tr></thead><tbody>{preview.errors.map(e=><tr key={e.row}><td>{e.row}</td><td>{e.values.rollnumber}</td><td>{e.reason}</td></tr>)}</tbody></table></div>
     </>:<><p>{translate("All rows validated. Confirm to commit the complete batch.")}</p>{preview.samples?.length>0&&<div className="table-wrap"><table className="data-table"><thead><tr>{Object.keys(preview.samples[0]).map(c=><th key={c}>{c}</th>)}</tr></thead><tbody>{preview.samples.map((r,i)=><tr key={i}>{Object.keys(preview.samples[0]).map(c=><td key={c}>{r[c]}</td>)}</tr>)}</tbody></table></div>}<button className="btn btn-primary" onClick={commit} disabled={busy}>{translate("Confirm and import")}</button></>}
   </section>}
   {result&&<section className="card card-pad" role="status"><h3>{translate("Attendance import committed")}</h3><p>{translate("Imported")}: {result.imported} / {result.total} · {translate("Rejected rows")}: {result.rejected}</p></section>}
   <section className="card card-pad attendance-import-panel"><h3>{translate("Import history")}</h3><div className="table-wrap"><table className="data-table"><thead><tr><th>{translate("Import type")}</th><th>{translate("Imported")}</th><th>{translate("Total")}</th><th>{translate("Status")}</th><th>{translate("Action")}</th></tr></thead><tbody>{history.map(b=><tr key={b.id}><td>{translate(b.kind==="detailed"?"Detailed period records":"Opening balance by subject")}</td><td>{b.importedAt?new Date(b.importedAt).toLocaleString():"—"}</td><td>{b.rowCount}</td><td>{translate(b.status==="committed"?"Committed":"Undone")}</td><td><TableActions>{b.status==="committed"&&<button className="btn btn-danger btn-sm" disabled={busy} data-confirmation-handled onClick={()=>undo(b)}>{translate("Undo batch")}</button>}</TableActions></td></tr>)}{!history.length&&<tr><td colSpan="5">{translate("No imports yet.")}</td></tr>}</tbody></table></div></section>
 </DashboardLayout>;
}
