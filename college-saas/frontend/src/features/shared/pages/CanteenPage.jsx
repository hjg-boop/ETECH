import {tr} from "../../../utils/language";
import React,{useCallback,useEffect,useRef,useState,useSyncExternalStore} from "react";
import {useSearchParams} from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api,{apiErrorMessage} from "../../../services/api";
import "../../../styles/canteen.css";
import {checkout} from "../../../services/paymentCheckout";

const te={
 "Canteen":"క్యాంటీన్","Wallet":"వాలెట్","Balance":"నిల్వ","Top up":"నిల్వ జోడించండి","Amount":"మొత్తం",
 "Menu":"మెనూ","Orders":"ఆర్డర్లు","Place order":"ఆర్డర్ చేయండి","Cart":"కార్ట్","Quantity":"సంఖ్య",
 "History":"లావాదేవీలు","No records yet":"ఇంకా రికార్డులు లేవు","Loading":"లోడ్ అవుతోంది","Refresh":"మళ్లీ లోడ్ చేయండి",
 "Low balance":"తక్కువ నిల్వ","Child":"పిల్లవాడు / పిల్ల","Controls":"నియంత్రణలు","Daily limit":"రోజువారీ పరిమితి",
 "Blocked categories":"నిషేధించిన వర్గాలు","Parent alerts":"తల్లిదండ్రుల హెచ్చరికలు","Save":"సేవ్ చేయండి",
 "Pickup code":"పికప్ కోడ్","Cancel":"రద్దు","Receipt":"రసీదు","Reports":"నివేదికలు","Settings":"సెట్టింగులు",
 "Staff board":"సిబ్బంది బోర్డు","Counter sale":"కౌంటర్ అమ్మకం","Cash":"నగదు","UPI":"యూపీఐ",
 "Scan card":"కార్డు స్కాన్","Roll number":"రోల్ నంబరు","Identify":"గుర్తించండి","Name":"పేరు",
 "Category":"వర్గం","Price":"ధర","Stock":"స్టాక్","Available":"అందుబాటులో","Dietary":"ఆహార రకం",
 "Veg":"శాకాహారం","Non-veg":"మాంసాహారం","Unspecified":"తెలియదు","Add item":"వస్తువు జోడించండి",
 "Edit":"సవరించండి","Delete":"తొలగించండి","Reason":"కారణం","Image":"చిత్రం","Save image":"చిత్రం సేవ్",
 "Accept":"అంగీకరించండి","Prepare":"సిద్ధం చేయండి","Ready":"సిద్ధం","Collect":"అందజేయండి",
 "Refund":"రిఫండ్","Adjust wallet":"వాలెట్ సవరించండి","Wallet enabled":"వాలెట్ ప్రారంభం",
 "Minimum top-up":"కనీస టాప్ అప్","Maximum top-up":"గరిష్ఠ టాప్ అప్","Maximum daily spend":"రోజువారీ గరిష్ఠం",
 "Low balance threshold":"తక్కువ నిల్వ పరిమితి","Enable alerts":"హెచ్చరికలు ప్రారంభించండి",
 "Staff deductions":"సిబ్బంది జీతం కోతలు","Settlement":"రోజు ముగింపు","Counted cash":"లెక్కించిన నగదు",
 "Day":"రోజు","Approve":"ఆమోదించండి","Reconciliation":"చెల్లింపుల సరిపోలిక","Export CSV":"CSV ఎగుమతి",
 "Export PDF":"PDF ఎగుమతి","From":"నుండి","To":"వరకు","Sales":"అమ్మకాలు","Liability":"వాలెట్ బాధ్యత",
 "Slot":"సమయ స్లాట్","Label":"పేరు","Start":"ప్రారంభం","End":"ముగింపు","Capacity":"గరిష్ఠ సంఖ్య",
 "Add slot":"స్లాట్ జోడించండి","Next":"తదుపరి","Previous":"మునుపటి","Close":"మూసివేయండి",
 "placed":"ఆర్డర్ వచ్చింది","accepted":"అంగీకరించారు","preparing":"సిద్ధం చేస్తున్నారు","ready":"సిద్ధం",
 "collected":"అందజేశారు","cancelled":"రద్దయింది","refunded":"రిఫండ్ అయింది","wallet":"వాలెట్",
 "counter_cash":"కౌంటర్ నగదు","counter_upi":"కౌంటర్ యూపీఐ","staff_deduction":"జీతం కోత",
 "topup":"టాప్ అప్","purchase":"కొనుగోలు","refund":"రిఫండ్","adjustment":"సవరణ","reversal":"వెనక్కి",
 "Request failed":"అభ్యర్థన విఫలమైంది","Saved":"సేవ్ అయింది","Staff purchases":"సిబ్బంది కొనుగోళ్లు",
 "Payroll export":"జీతాల ఎగుమతి","Order":"ఆర్డర్","Status":"స్థితి","Sold out":"అయిపోయింది",
 "Reason required":"కారణం అవసరం","Confirm delete":"తొలగించాలా?","Scheduled slots":"సమయ స్లాట్లు",
 "Serving start (HH:MM)":"ప్రారంభ సమయం (HH:MM)","Serving end (HH:MM)":"ముగింపు సమయం (HH:MM)",
 "No limit":"పరిమితి లేదు","Confirm":"నిర్ధారించండి","Scan pickup":"పికప్ స్కాన్",
 "Payment pending":"చెల్లింపు పెండింగ్","Manual adjustment":"మాన్యువల్ సవరణ"
 ,"pending":"పెండింగ్","approved":"ఆమోదించారు","created":"సృష్టించబడింది",
 "credited":"నిల్వ జోడించబడింది","refund_pending":"రిఫండ్ పెండింగ్","No payments":"చెల్లింపులు లేవు",
 "Daily sales":"రోజువారీ అమ్మకాలు","Monthly sales":"నెలవారీ అమ్మకాలు","Peak hours":"రద్దీ సమయాలు",
 "Top-ups":"టాప్ అప్‌లు","Spending":"ఖర్చు","Wastage":"వృథా","Reconcile":"సరిపోల్చండి"
 ,"Device code":"పరికర కోడ్","Device token":"పరికర టోకెన్","RFID tag":"RFID ట్యాగ్",
 "Link card":"కార్డు లింక్","Unlink card":"కార్డు తొలగించండి","Wallet status":"వాలెట్ స్థితి",
 "active":"క్రియాశీలం","frozen":"నిలిపివేశారు","Record as wastage?":"వృథాగా నమోదు చేయాలా?"
 ,"failed":"విఫలమైంది","disputed":"వివాదంలో ఉంది","refund_failed":"రిఫండ్ విఫలమైంది",
 "Camera unavailable":"కెమెరా అందుబాటులో లేదు","Refunds":"రిఫండ్‌లు"
};
const subscribe=f=>{window.addEventListener("campus-language",f);window.addEventListener("storage",f);return()=>{window.removeEventListener("campus-language",f);window.removeEventListener("storage",f);};};
const key=()=>crypto.randomUUID();
const cash=p=>"₹"+(Number(p||0)/100).toLocaleString("en-IN",{minimumFractionDigits:2,maximumFractionDigits:2});
function paise(s){const m=String(s).trim().match(/^(\d{1,7})(?:\.(\d{1,2}))?$/);if(!m)throw Error("Enter a valid amount");return Number(m[1])*100+Number((m[2]||"").padEnd(2,"0"));}
const today=()=>new Date(Date.now()+330*60000).toISOString().slice(0,10);
const data=async(path,config)=> (await api.get("/canteen"+path,config)).data.data;
const post=async(path,body)=>(await api.post("/canteen"+path,body)).data.data;
async function download(path,name) {
 const r=await api.get("/canteen"+path,{responseType:"blob"}),url=URL.createObjectURL(r.data);
 const a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function Scan({onScan,t}) {
 const stream=useRef(null),timer=useRef(null),videoRef=useRef(null),[active,setActive]=useState(false),[msg,setMsg]=useState("");
 const stop=()=>{clearInterval(timer.current);stream.current?.getTracks().forEach(x=>x.stop());stream.current=null;setActive(false);};
 useEffect(()=>()=>{clearInterval(timer.current);stream.current?.getTracks().forEach(x=>x.stop());},[]);
 async function start(){
  if(!window.BarcodeDetector||!navigator.mediaDevices){setMsg(t("Scan card")+" — "+t("Roll number"));return;}
  try{
   const media=await navigator.mediaDevices.getUserMedia({video:{facingMode:"environment"}});stream.current=media;setMsg("");
   const video=videoRef.current;video.srcObject=media;setActive(true);await video.play();
   const detector=new window.BarcodeDetector({formats:["qr_code"]});let busy=false;
   timer.current=setInterval(async()=>{if(busy)return;busy=true;try{const codes=await detector.detect(video);if(codes[0]?.rawValue){stop();onScan(codes[0].rawValue);}}catch{}finally{busy=false;}},500);
  }catch{stop();setMsg(t("Camera unavailable"));}
 }
 return <div className="can-actions"><button type="button" onClick={active?stop:start}>{active?t("Close"):t("Scan card")}</button>{msg&&<small>{msg}</small>}
  <video ref={videoRef} muted playsInline hidden={!active} className="can-camera"/></div>;
}
export default function CanteenPage({mode="student",delegated=false}) {
 const lang=useSyncExternalStore(subscribe,()=>localStorage.getItem("cp_language")||"en",()=>"en");
 const t=s=>lang==="te"?(Object.hasOwn(te,s)?te[s]:tr(s,lang)):s;
 const manager=mode==="admin",finance=manager||mode==="accountant",staff=mode==="staff",purchase=mode==="purchase",parent=mode==="parent";
 const [searchParams,setSearchParams]=useSearchParams();
 const staffTabs={board:"Staff board",menu:"Menu",counter:"Counter sale",reports:"Reports",settlement:"Settlement"};
 const [tab,setTab]=useState(finance?"Reports":staff?"Staff board":purchase?"Menu":"Menu");
 useEffect(()=>{if(staff)setTab(staffTabs[searchParams.get("tab")]||"Staff board");},[staff,searchParams]);
 function selectTab(value) {
  setTab(value);setError("");setNotice("");
  if(staff){const key=Object.keys(staffTabs).find(k=>staffTabs[k]===value);if(key)setSearchParams({tab:key});}
 }
 const [child,setChild]=useState(""),[children,setChildren]=useState([]),[menu,setMenu]=useState([]),[cfg,setCfg]=useState(null);
 const [wallet,setWallet]=useState(null),[orders,setOrders]=useState([]),[slots,setSlots]=useState([]),[board,setBoard]=useState([]);
 const [qty,setQty]=useState({}),[slot,setSlot]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [page,setPage]=useState(1),[qr,setQr]=useState(null),[editing,setEditing]=useState(null),[identity,setIdentity]=useState(null);
 const [from,setFrom]=useState(today),[to,setTo]=useState(today),[report,setReport]=useState(null),[settlements,setSettlements]=useState([]),[recon,setRecon]=useState(null);
 const [matches,setMatches]=useState([]),[walletStudent,setWalletStudent]=useState(""),[financeWallet,setFinanceWallet]=useState(null);
 const requests=useRef({}),running=useRef(false);
 function requestKey(action,payload) {
  const hash=JSON.stringify(payload),old=requests.current[action];
  if(!old||old.hash!==hash) requests.current[action]={hash,key:key()};
  return requests.current[action].key;
 }
 const finishKey=action=>{delete requests.current[action];};
 const load=useCallback(async()=>{
  if(parent){
   const kids=await data("/children");setChildren(kids);
   if(!child&&kids.length){setChild(kids[0].id);return;}
  }
  if(!finance&&!staff&&!purchase){
   const [m,sl]=await Promise.all([data("/menu"),data("/slots")]);setMenu(m.items);setCfg(m.settings);setSlots(sl);
   if(!parent||child){
    const params={studentId:child||undefined,page};
    const [w,o]=await Promise.all([data("/wallet",{params}),data("/orders",{params})]);setWallet(w);setOrders(o);
   }
  }else if(purchase){setMenu(await data("/staff-menu"));}
  else{
   const m=await data("/menu");setMenu(m.items);setCfg(m.settings);
   if(staff||manager) setBoard(await data("/board"));
   if(finance) {if(manager)setCfg(await data("/settings"));setSettlements(await data("/settlements"));}
   if(staff) setSettlements(await data("/my-settlements"));
   if(finance&&walletStudent) setFinanceWallet(await data("/wallet",{params:{studentId:walletStudent}}));
  }
 },[parent,child,page,finance,staff,purchase,manager,walletStudent]);
 useEffect(()=>{load().catch(e=>setError(apiErrorMessage(e)));},[load]);
 useEffect(()=>{
  if(!(staff||manager)||tab!=="Staff board")return;
  const timer=setInterval(()=>data("/board").then(setBoard).catch(()=>{}),15000);return()=>clearInterval(timer);
 },[staff,manager,tab]);
 async function act(fn,ok=true) {
  if(running.current)return;running.current=true;setBusy(true);setError("");setNotice("");
  try{await fn();if(ok){await load();setNotice(t("Saved"));}}catch(e){setError(e.response?apiErrorMessage(e):e.message||t("Request failed"));}
  finally{running.current=false;setBusy(false);}
 }
 const items=()=>Object.entries(qty).filter(([,n])=>Number(n)>0).map(([productId,n])=>({productId,quantity:Number(n)}));
 const total=menu.reduce((n,p)=>n+paise(p.price)*Number(qty[p.id]||0),0);
 function order(modeOverride,studentOverride){
  const payload={items:items(),studentId:child||undefined,slotId:slot||undefined,...(modeOverride?{paymentMode:modeOverride}:{}),...studentOverride};
  if(!payload.items.length){setError(t("Cart"));return;}
  act(async()=>{
   payload.requestKey=requestKey("order",payload);
   if(modeOverride&&identity?.deviceToken&&studentOverride?.deviceCode)
    await api.post("/canteen/counter",payload,{headers:{"X-Device-Token":identity.deviceToken}});
   else await post(purchase?"/staff-purchases":modeOverride?"/counter":"/orders",payload);
   finishKey("order");setQty({});setSlot("");setIdentity(null);
  });
 }
 function topup(value){
  act(async()=>{
   const payload={studentId:child||undefined,amountPaise:paise(value)};
   payload.requestKey=requestKey("topup",payload);
   const o=await post("/topups",payload);
   if(o.status==="credited"){finishKey("topup");return;}
   const result=await checkout(o,async r=>{
    await post("/topups/verify",{orderId:r.razorpay_order_id,paymentId:r.razorpay_payment_id,signature:r.razorpay_signature});
    finishKey("topup");
   });
   if(result==="pending")setError("Complete checkout in the new tab. Refresh your wallet before retrying.");
  });
 }
 const form=(fn)=>e=>{e.preventDefault();const f=new FormData(e.currentTarget);fn(f,e.currentTarget);};
 const button=(label,fn,extra={})=><button type="button" disabled={busy} onClick={fn} {...extra}>{t(label)}</button>;
 const field=(label,name,props={})=><label>{t(label)}<input name={name} {...props}/></label>;
 const loadReport=()=>act(async()=>setReport(await data("/reports",{params:{from,to}})),false);
 const scan=raw=>{
  const m=String(raw).match(/\/verify-id\/student\/([a-f0-9]{24})\/([a-f0-9]{24})/i);
  if(m) act(async()=>setIdentity({...await post("/identify",{studentId:m[1],cardCode:m[2]}),payload:{studentId:m[1],cardCode:m[2]}}),false);
  else if(String(raw).startsWith("canteen:")){const [,id,code]=String(raw).split(":");act(()=>api.patch("/canteen/orders/"+id+"/status",{status:"collected",pickupCode:code}));}
  else setError(t("Request failed"));
 };
 const tabs=manager?["Staff board","Menu","Counter sale","Wallet","Reports","Settings","Settlement","Reconciliation"]:
  finance?["Reports","Wallet","Settlement","Reconciliation"]:staff?["Staff board","Menu","Counter sale","Reports","Settlement"]:
  purchase?["Menu"]:["Menu","Wallet","Orders",...(parent?["Controls"]:[])];
 return <DashboardLayout title={t("Canteen")}>
  <main className="canteen-page">
   <header className="can-head"><div><h2>{t("Canteen")}</h2><p>{t("Wallet")} · {t("Orders")}</p></div>{button("Refresh",()=>act(async()=>{},false).then(()=>load().catch(e=>setError(apiErrorMessage(e)))))}</header>
   {parent&&<label className="can-child">{t("Child")}<select value={child} onChange={e=>{setChild(e.target.value);setPage(1);}}><option value="">—</option>{children.map(c=><option key={c.id} value={c.id}>{c.user.name} · {c.rollNumber}</option>)}</select></label>}
   {error&&<p role="alert" className="can-error">{error}</p>}{notice&&<p role="status" className="can-ok">{notice}</p>}
   <nav className="can-tabs">{tabs.map(x=><button type="button" key={x} aria-current={tab===x?"page":undefined} onClick={()=>selectTab(x)}>{t(x)}</button>)}</nav>
   {(tab==="Menu"||tab==="Counter sale")&&<>
    {tab==="Menu"&&(manager||staff)&&<MenuEditor t={t} editing={editing} setEditing={setEditing} busy={busy} act={act}/>}
    {tab==="Counter sale"&&<section className="can-card"><h3>{t("Counter sale")}</h3>
     <Scan onScan={scan} t={t}/>
     <form className="can-form" onSubmit={form(f=>act(async()=>{setIdentity(null);setIdentity({...await post("/identify",{rollNumber:f.get("roll")}),payload:{rollNumber:f.get("roll")}});},false))}>
      {field("Roll number","roll",{required:true})}<button disabled={busy}>{t("Identify")}</button>
     </form>
     <form className="can-form" onSubmit={form((f,el)=>act(async()=>{
      setIdentity(null);
      const payload={deviceCode:f.get("device"),identifier:f.get("tag")},deviceToken=String(f.get("token"));
      const response=await api.post("/canteen/identify",payload,{headers:{"X-Device-Token":deviceToken}});
      setIdentity({...response.data.data,payload,deviceToken});el.reset();
     },false))}>
      {field("Device code","device",{required:true})}{field("Device token","token",{type:"password",required:true,autoComplete:"off"})}
      {field("RFID tag","tag",{required:true,autoComplete:"off"})}<button disabled={busy}>{t("Identify")}</button>
     </form>{identity&&<p className="can-ok">{identity.photo&&<img className="can-identity-photo" src={identity.photo} alt=""/>}{identity.name}</p>}
    </section>}
    {tab==="Menu"&&cfg?.walletEnabled&&wallet&&<section className="can-balance"><strong>{t("Balance")} · {cash(wallet.wallet.balancePaise)}</strong>
     {wallet.wallet.balancePaise<=wallet.wallet.lowBalancePaise&&<span>{t("Low balance")}</span>}
    </section>}
    {!menu.length&&<p className="can-card">{t("No records yet")}</p>}
    <div className="can-grid">{menu.map(p=><article className="can-card" key={p.id}>
     {p.imageUrl&&<img className="can-photo" src={p.imageUrl} alt=""/>}<h3>{p.name}</h3>
     <p>{p.category} · {cash(paise(p.price))} · {t(p.dietary==="veg"?"Veg":p.dietary==="non_veg"?"Non-veg":"Unspecified")}</p>
     {p.stock!==null&&p.stock<=p.lowStockThreshold&&<small className="can-warn">{t("Stock")}: {p.stock}</small>}
     {(tab==="Counter sale"||(!manager&&!staff))&&<div className="can-qty"><button type="button" onClick={()=>setQty({...qty,[p.id]:Math.max(0,Number(qty[p.id]||0)-1)})}>−</button>
      <span>{qty[p.id]||0}</span><button type="button" disabled={!p.available||p.stock===0} onClick={()=>setQty({...qty,[p.id]:Math.min(100,Number(qty[p.id]||0)+1)})}>+</button></div>}
     {tab==="Menu"&&(manager||staff)&&<div className="can-actions">{button("Edit",()=>setEditing(p))}
      <details className="can-more"><summary aria-label={t("More actions")}>•••</summary><div className="can-more-items">
      {button("Stock",()=>{const q=prompt(t("Quantity"));if(!q)return;const reason=prompt(t("Reason"));if(!reason)return;
       const kind=Number(q)<0&&confirm(t("Record as wastage?"))?"wastage":"adjustment";
       const payload={quantity:Number(q),reason,kind};payload.requestKey=requestKey("stock",payload);act(async()=>{await post("/products/"+p.id+"/stock-change",payload);finishKey("stock");});})}
      {button("Delete",()=>{if(confirm(t("Confirm delete")))act(()=>api.delete("/canteen/products/"+p.id));},{className:"can-danger"})}</div></details></div>}
    </article>)}</div>
    {(tab==="Counter sale"||(!manager&&!staff))&&<div className="can-cart"><strong>{t("Cart")} · {cash(total)}</strong>
     {!staff&&!purchase&&<select value={slot} onChange={e=>setSlot(e.target.value)}><option value="">{t("Slot")} —</option>{slots.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select>}
     {staff||manager?<><button disabled={busy||!items().length} onClick={()=>order("counter_cash",identity?.payload)}>{t("Cash")}</button>
      <button disabled={busy||!items().length} onClick={()=>order("counter_upi",identity?.payload)}>{t("UPI")}</button>
      <button disabled={busy||!identity||!items().length} onClick={()=>order("wallet",identity?.payload)}>{t("Wallet")}</button></>:
      <button disabled={busy||!items().length||(parent&&!child)} onClick={()=>order()}>{t(purchase?"Staff purchases":"Place order")}</button>}
    </div>}
   </>}
   {tab==="Wallet"&&<section className="can-card"><h3>{t("Wallet")}</h3>
    {finance?<><form className="can-form" onSubmit={form(f=>act(async()=>{setMatches(await data("/students",{params:{search:f.get("search")}}));setWalletStudent("");setFinanceWallet(null);},false))}>
     {field("Roll number","search",{required:true,minLength:2})}<button disabled={busy}>{t("Identify")}</button></form>
     <label>{t("Child")}<select value={walletStudent} onChange={e=>{setWalletStudent(e.target.value);setFinanceWallet(null);}}>
      <option value="">—</option>{matches.map(s=><option key={s.id} value={s.id}>{s.user.name} · {s.rollNumber}</option>)}</select></label>
     {financeWallet&&<><p className="can-balance">{t("Balance")} · {cash(financeWallet.wallet.balancePaise)}</p>
      {financeWallet.transactions.map(x=><div className="can-row" key={x.id}>{t(x.type)} · {cash(x.amountPaise)}</div>)}
      <form className="can-form" onSubmit={form((f,el)=>act(async()=>{
       const raw=String(f.get("amount")),negative=raw.startsWith("-"),p={studentId:walletStudent,amountPaise:(negative?-1:1)*paise(negative?raw.slice(1):raw),reason:f.get("reason")};
       p.requestKey=requestKey("adjust",p);await post("/wallet/adjust",p);finishKey("adjust");el.reset();
      }))}>{field("Amount","amount",{required:true})}{field("Reason","reason",{required:true})}<button disabled={busy}>{t("Adjust wallet")}</button></form>
      {manager&&<form className="can-form" onSubmit={form((f,el)=>act(async()=>{
       await api.put("/canteen/card-tags",{studentId:walletStudent,identifier:f.get("tag")});el.reset();
      }))}>{field("RFID tag","tag",{required:true,autoComplete:"off"})}<button disabled={busy}>{t("Link card")}</button>
       {button("Unlink card",()=>{if(confirm(t("Confirm")))act(()=>api.delete("/canteen/card-tags/"+walletStudent));})}</form>}
      <form className="can-form" onSubmit={form(f=>act(()=>api.put("/canteen/wallet/controls",{
       studentId:walletStudent,status:f.get("status"),dailyLimitPaise:f.get("daily")?paise(f.get("daily")):null,
       lowBalancePaise:f.get("low")==="0"?0:paise(f.get("low"))
      })))}>
       <label>{t("Wallet status")}<select name="status" defaultValue={financeWallet.wallet.status}>{["active","frozen"].map(v=><option value={v} key={v}>{t(v)}</option>)}</select></label>
       {field("Daily limit","daily",{defaultValue:financeWallet.wallet.dailyLimitPaise?financeWallet.wallet.dailyLimitPaise/100:""})}
       {field("Low balance threshold","low",{defaultValue:financeWallet.wallet.lowBalancePaise/100,required:true})}<button disabled={busy}>{t("Save")}</button>
      </form>
     </>}</>:
    !wallet?<p>{t("Loading")}</p>:<><p className="can-balance">{t("Balance")} · {cash(wallet.wallet.balancePaise)}</p>
     {cfg?.walletEnabled&&<form className="can-form" onSubmit={form(f=>topup(f.get("amount")))}>{field("Amount","amount",{required:true,inputMode:"decimal"})}<button disabled={busy}>{t("Top up")}</button></form>}
     <h3>{t("History")}</h3>{!wallet.transactions.length&&<p>{t("No records yet")}</p>}
     {wallet.transactions.map(x=><div className="can-row" key={x.id}><span>{t(x.type)} · {new Date(x.createdAt).toLocaleDateString("en-IN")}</span>
      <strong>{cash(x.amountPaise)}</strong>{x.type==="topup"&&button("Receipt",()=>act(()=>download("/topups/"+x.reference+"/receipt","canteen-receipt.pdf"),false))}</div>)}
     <div className="can-actions">{button("Previous",()=>setPage(Math.max(1,page-1)))}{button("Next",()=>setPage(page+1))}</div></>}
   </section>}
   {tab==="Orders"&&<section className="can-card"><h3>{t("Orders")}</h3>{!orders.length&&<p>{t("No records yet")}</p>}
    {orders.map(o=><article className="can-order" key={o.id}><strong>{o.orderNumber} · {cash(paise(o.total))}</strong>
     <p>{t(o.status)} · {(o.items||[]).map(x=>x.name+" × "+x.quantity).join(", ")}</p>
     <small>{new Date(o.createdAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</small>
     {["placed","accepted","preparing","ready","collected"].includes(o.status)&&<ol className="can-timeline" aria-label={t("Status")}>
      {["placed","accepted","preparing","ready","collected"].map((s,i)=><li key={s} aria-current={o.status===s?"step":undefined}
       className={i<=["placed","accepted","preparing","ready","collected"].indexOf(o.status)?"can-step-done":""}>{t(s)}</li>)}
     </ol>}
     <div className="can-actions">{["placed","accepted"].includes(o.status)&&button("Cancel",()=>act(()=>post("/orders/"+o.id+"/cancel",{studentId:child||undefined})))}
      {o.pickupCode&&["placed","accepted","preparing","ready"].includes(o.status)&&button("Pickup code",()=>act(async()=>setQr(await data("/orders/"+o.id+"/pickup-qr",{params:{studentId:child||undefined}})),false))}
     </div></article>)}
    {qr&&<div className="can-qr"><img src={qr.qr} alt={t("Pickup code")}/><strong>{qr.code}</strong>{button("Close",()=>setQr(null))}</div>}
    <div className="can-actions">{button("Previous",()=>setPage(Math.max(1,page-1)))}{button("Next",()=>setPage(page+1))}</div>
   </section>}
   {tab==="Controls"&&wallet&&<section className="can-card"><h3>{t("Controls")}</h3>
    <form className="can-form" onSubmit={form(f=>act(()=>api.put("/canteen/wallet/controls",{studentId:child,
     parentLimitPaise:f.get("limit")?paise(f.get("limit")):null,blockedCategories:String(f.get("blocked")||"").split(",").map(x=>x.trim()).filter(Boolean),parentAlerts:f.get("alerts")==="on"})))}>
     {field("Daily limit","limit",{defaultValue:wallet.wallet.parentLimitPaise?wallet.wallet.parentLimitPaise/100:""})}
     {field("Blocked categories","blocked",{defaultValue:(wallet.wallet.blockedCategories||[]).join(", ")})}
     <label><input type="checkbox" name="alerts" defaultChecked={wallet.wallet.parentAlerts}/>{t("Parent alerts")}</label><button disabled={busy}>{t("Save")}</button>
    </form></section>}
   {tab==="Staff board"&&<section className="can-card"><h3>{t("Staff board")}</h3><Scan onScan={scan} t={t}/>
    {!board.length&&<p>{t("No records yet")}</p>}{board.map(o=><article key={o.id} className="can-order">
     <strong>{o.orderNumber} · {cash(paise(o.total))}</strong><p>{t(o.status)} · {(o.items||[]).map(x=>x.name+" × "+x.quantity).join(", ")}</p>
     <div className="can-actions">{({placed:["Accept","accepted"],accepted:["Prepare","preparing"],preparing:["Ready","ready"]})[o.status]&&button(
      ({placed:"Accept",accepted:"Prepare",preparing:"Ready"})[o.status],()=>act(()=>api.patch("/canteen/orders/"+o.id+"/status",{status:({placed:"accepted",accepted:"preparing",preparing:"ready"})[o.status]})))}
      {o.status==="ready"&&button("Collect",()=>{const code=prompt(t("Pickup code"));if(code)act(()=>api.patch("/canteen/orders/"+o.id+"/status",{status:"collected",pickupCode:code}));})}
      {["placed","accepted"].includes(o.status)&&button("Cancel",()=>{const reason=prompt(t("Reason"));if(reason)act(()=>api.patch("/canteen/orders/"+o.id+"/status",{status:"cancelled",reason}));})}
      {o.status==="collected"&&button("Refund",()=>{const reason=prompt(t("Reason"));if(reason)act(()=>post("/orders/"+o.id+"/refund",{reason}));})}
     </div></article>)}</section>}
   {tab==="Settings"&&cfg&&<section className="can-card"><h3>{t("Settings")}</h3>
    <form className="can-form" onSubmit={form(f=>act(()=>api.put("/canteen/settings",{
     walletEnabled:f.get("wallet")==="on",alertsEnabled:f.get("alerts")==="on",staffDeductionEnabled:f.get("deduct")==="on",
     minTopupPaise:paise(f.get("min")),maxTopupPaise:paise(f.get("max")),maxDailyPaise:paise(f.get("daily")),
     lowBalancePaise:f.get("low")==="0"?0:paise(f.get("low"))
    })))}>
     {[["Wallet enabled","wallet",cfg.walletEnabled],["Enable alerts","alerts",cfg.alertsEnabled],["Staff deductions","deduct",cfg.staffDeductionEnabled]].map(([label,n,v])=><label key={n}><input type="checkbox" name={n} defaultChecked={v}/>{t(label)}</label>)}
     {field("Minimum top-up","min",{defaultValue:cfg.minTopupPaise/100,required:true})}{field("Maximum top-up","max",{defaultValue:cfg.maxTopupPaise/100,required:true})}
     {field("Maximum daily spend","daily",{defaultValue:cfg.maxDailyPaise/100,required:true})}{field("Low balance threshold","low",{defaultValue:cfg.lowBalancePaise/100,required:true})}<button disabled={busy}>{t("Save")}</button>
    </form>
    <h3>{t("Scheduled slots")}</h3><form className="can-form" onSubmit={form((f,el)=>act(async()=>{
     await api.put("/canteen/slots",{label:f.get("label"),startsAt:new Date(f.get("start")).toISOString(),endsAt:new Date(f.get("end")).toISOString(),capacity:Number(f.get("capacity"))});el.reset();
    }))}>{field("Label","label",{required:true})}{field("Start","start",{type:"datetime-local",required:true})}{field("End","end",{type:"datetime-local",required:true})}{field("Capacity","capacity",{type:"number",min:1,required:true})}<button disabled={busy}>{t("Add slot")}</button></form>
   </section>}
   {tab==="Reports"&&<section className="can-card"><h3>{t("Reports")}</h3><div className="can-form">
    <label>{t("From")}<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label>
    <label>{t("To")}<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label>
    {button("Refresh",()=>staff?act(async()=>setReport(await data("/staff-reports",{params:{from,to}})),false):loadReport())}
    {!staff&&["csv","pdf"].map(f=><button key={f} onClick={()=>act(()=>download("/reports/export?"+new URLSearchParams({from,to,format:f}),"canteen-report."+f),false)}>{t(f==="csv"?"Export CSV":"Export PDF")}</button>)}
    {finance&&cfg?.staffDeductionEnabled&&button("Payroll export",()=>act(()=>download("/payroll-export?"+new URLSearchParams({from,to}),"canteen-payroll.csv"),false))}
    </div>{report&&<><p>{t("Sales")} · {cash(report.salesPaise)} · {report.orders}</p>
     {report.walletLiabilityPaise!==null&&<p>{t("Liability")} · {cash(report.walletLiabilityPaise)}</p>}
     {report.topupPaise!==null&&<p>{t("Top-ups")} · {cash(report.topupPaise)} · {t("Spending")} · {cash(report.spendPaise)} · {t("Refunds")} · {cash(report.refundPaise)}</p>}
     {Object.entries(report.modes).map(([k,v])=><div className="can-row" key={k}>{t(k)} <strong>{cash(v)}</strong></div>)}
     {Object.entries(report.items).map(([k,v])=><div className="can-row" key={k}>{k} × {v.quantity}<strong>{cash(v.paise)}</strong></div>)}</>}
    {report&&[["Daily sales",report.daily],["Monthly sales",report.monthly]].map(([label,rows])=><section key={label}><h4>{t(label)}</h4>
     {Object.entries(rows).map(([k,v])=><div className="can-row" key={k}>{k}<strong>{cash(v)}</strong></div>)}</section>)}
    {report&&<section><h4>{t("Peak hours")}</h4>{Object.entries(report.peakHours).map(([k,v])=><div className="can-row" key={k}>{k}:00 · {v}</div>)}
     <h4>{t("Wastage")}</h4>{report.wastage.map((x,i)=><div className="can-row" key={i}>{x.reason} · {-x.quantity}</div>)}</section>}
   </section>}
   {tab==="Settlement"&&<section className="can-card"><h3>{t("Settlement")}</h3>
    {(staff||manager)&&<form className="can-form" onSubmit={form(f=>act(()=>post("/settlements",{day:f.get("day"),countedPaise:paise(f.get("cash")),note:f.get("note")})))}>
     {field("Day","day",{type:"date",defaultValue:today(),required:true})}{field("Counted cash","cash",{required:true})}{field("Reason","note")}<button disabled={busy}>{t("Save")}</button></form>}
    {settlements.map(x=><div className="can-row" key={x.id}>{x.day} · {cash(x.countedPaise)} / {cash(x.expectedPaise)} · {t(x.status)}
     {finance&&x.status==="pending"&&button("Approve",()=>act(()=>api.patch("/canteen/settlements/"+x.id+"/approve")))}</div>)}
   </section>}
   {tab==="Reconciliation"&&<section className="can-card"><h3>{t("Reconciliation")}</h3>
    {button("Refresh",()=>act(async()=>setRecon(await data("/topups/reconciliation")),false))}
    {recon?.items.map(x=><div className="can-row" key={x.id}>{cash(x.amountPaise)} · {t(x.status)} · {x.providerStatus} {x.mismatch?"⚠":""}
     {x.status==="created"&&x.mismatch&&button("Reconcile",()=>act(async()=>{await post("/topups/"+x.id+"/reconcile-credit",{});setRecon(await data("/topups/reconciliation"));},false))}
     {x.status==="refund_pending"&&button("Reconcile",()=>act(async()=>{await post("/topups/"+x.id+"/reconcile-refund",{});setRecon(await data("/topups/reconciliation"));},false))}
     {x.status==="credited"&&button("Refund",()=>{const reason=prompt(t("Reason"));if(reason)act(()=>post("/topups/"+x.id+"/refund-source",{reason}));})}</div>)}
   </section>}
  </main>
 </DashboardLayout>;
}
function MenuEditor({t,editing,setEditing,busy,act}) {
 const [version,setVersion]=useState(0);
 const val=editing||{};
 const time=n=>Number.isInteger(n)&&n<1440?String(Math.floor(n/60)).padStart(2,"0")+":"+String(n%60).padStart(2,"0"):"";
 const submit=e=>{e.preventDefault();const f=new FormData(e.currentTarget),body={name:f.get("name"),category:f.get("category"),
  pricePaise:paise(f.get("price")),stock:f.get("stock")===""?null:Number(f.get("stock")),dietary:f.get("dietary"),available:f.get("available")==="on"};
  if(editing) delete body.stock;
  const start=f.get("start"),end=f.get("end");
  if(start&&end){const mins=x=>{const [h,m]=x.split(":").map(Number);return h*60+m;};body.schedule=[{start:mins(start),end:mins(end)}];}
  else body.schedule=[];
  act(async()=>{if(editing)await api.patch("/canteen/products/"+editing.id,body);else await post("/products",body);setEditing(null);setVersion(v=>v+1);});
 };
 return <section className="can-card"><h3>{t(editing?"Edit":"Add item")}</h3>
  <form className="can-form" key={(editing?.id||"new")+version} onSubmit={submit}>
   {[[ "Name","name",val.name],[ "Category","category",val.category],[ "Price","price",val.price],[ "Stock","stock",val.stock]].map(([label,n,v])=>
    <label key={n}>{t(label)}<input name={n} defaultValue={v??""} required={n!=="stock"} type={n==="stock"?"number":"text"}/></label>)}
   <label>{t("Dietary")}<select name="dietary" defaultValue={val.dietary||"unspecified"}>{[["unspecified","Unspecified"],["veg","Veg"],["non_veg","Non-veg"]].map(([v,l])=><option key={v} value={v}>{t(l)}</option>)}</select></label>
   <label>{t("Serving start (HH:MM)")}<input name="start" type="time" defaultValue={time(val.schedule?.[0]?.start)}/></label><label>{t("Serving end (HH:MM)")}<input name="end" type="time" defaultValue={time(val.schedule?.[0]?.end)}/></label>
   <label><input name="available" type="checkbox" defaultChecked={val.available??true}/>{t("Available")}</label><button disabled={busy}>{t("Save")}</button>
   {editing&&<button type="button" onClick={()=>setEditing(null)}>{t("Close")}</button>}
  </form>
  {editing&&<form className="can-form" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);act(()=>api.post("/canteen/products/"+editing.id+"/image",f));}}>
   <label>{t("Image")}<input type="file" name="image" accept="image/*" required/></label><button disabled={busy}>{t("Save image")}</button></form>}
 </section>;
}
