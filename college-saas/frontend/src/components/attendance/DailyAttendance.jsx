import React from "react";
import {translate,useLanguage} from "../ui/LocalizedText";
const labels={present:"Present",absent:"Absent",late:"Late arrival",partial:"Partial attendance",excused:"Excused leave"};
export default function DailyAttendance({days=[],openingBalances=[]}){
 useLanguage();
 if(!days.length&&!openingBalances.length)return null;
 return <section className="card card-pad">{openingBalances.length>0&&<><h3>{translate("Historical opening balances")}</h3><p>{translate("Historical totals do not create daily attendance marks.")}</p><div className="table-wrap"><table className="data-table"><thead><tr><th>{translate("Subject")}</th><th>{translate("Date")}</th><th>{translate("Present / Total")}</th></tr></thead><tbody>{openingBalances.map(b=><tr key={b.subject.id}><td>{b.subject.subjectName}</td><td>{b.rangeStart||translate("Opening balance")} – {b.rangeEnd}</td><td>{b.classesAttended} / {b.classesHeld}</td></tr>)}</tbody></table></div></>}<h3>{translate("Daily attendance")}</h3><div className="table-wrap"><table className="data-table"><thead><tr><th>{translate("Date")}</th><th>{translate("Status")}</th><th>{translate("Present / Total")}</th><th>{translate("Excused leave")}</th></tr></thead><tbody>{days.map(d=><tr key={d.date}><td>{d.date}{d.imported&&<small> · {translate("Imported")}</small>}</td><td>{translate(labels[d.status]||"Not marked")}</td><td>{d.present} / {d.held}</td><td>{d.excused}</td></tr>)}</tbody></table></div></section>;
}
