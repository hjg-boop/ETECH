import React from "react";

const money = (n) => `₹${Number(n || 0).toLocaleString("en-IN")}`;
const badge = (bg, color) => ({ display: "inline-block", padding: "3px 11px", borderRadius: 999, fontSize: 12.5, fontWeight: 600, background: bg, color });

/**
 * The student's details at the top of the accountant's fee screens: who they are, who to call, whether they stay in the
 * hostel and use the college bus, and therefore which fees apply (a day scholar without the bus: college fee only).
 */
const StudentFeeCard = ({ student, account }) => {
  if (!student) return null;
  const hosteller = student.residence === "hosteller" || Number(student._count?.hostelOccupancies || 0)>0;
  const bus = student.usesCollegeBus ?? Boolean(account?.transportOpted);
  const heads = account?.heads || [];
  const has = (cat) => heads.some((h) => h.category === cat);
  const parents = [student.fatherName, student.motherName].filter(Boolean).join(" / ");

  return (
    <div className="card" style={{ padding: 18, marginBottom: 16 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: 18, fontWeight: 700 }}>{student.user?.name}</div>
          <div style={{ fontSize: 13.5, opacity: 0.8 }}>{student.rollNumber} · {student.branch?.code} · Year {student.year} · Sem {student.semester} · Sec {student.section}</div>
        </div>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-start" }}>
          <span style={hosteller ? badge("rgba(217,119,6,.15)", "#b45309") : badge("rgba(22,163,74,.14)", "#15803d")}>{hosteller ? "Hosteller" : "Day scholar"}</span>
          <span style={bus ? badge("rgba(37,99,235,.14)", "#1d4ed8") : badge("rgba(107,114,128,.16)", "#4b5563")}>{bus ? "Uses college bus" : "No college bus"}</span>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 190px), 1fr))", gap: 10, marginTop: 12, fontSize: 13.5 }}>
        <div><span style={{ opacity: 0.65 }}>Student phone</span><div>{student.user?.phone ? <a href={`tel:${student.user.phone}`}>{student.user.phone}</a> : "-"}</div></div>
        <div><span style={{ opacity: 0.65 }}>Parent / guardian</span><div>{parents || "-"}</div></div>
        <div><span style={{ opacity: 0.65 }}>Parent phone</span><div>{student.parentPhone ? <a href={`tel:${student.parentPhone}`}>{student.parentPhone}</a> : "-"}</div></div>
      </div>

      {student.serviceWarnings?.length > 0 && <div className="form-error" role="status"><strong>Service record needs review</strong><ul>{student.serviceWarnings.map(message=><li key={message}>{message}</li>)}</ul></div>}
      {account && (
        <div style={{ marginTop: 12, fontSize: 13.5 }}>
          <span style={{ opacity: 0.65 }}>Fees on this account: </span>
          <strong>College fee</strong>
          {has("hostel") && <>, <strong>Hostel fee</strong></>}
          {has("transport") && <>, <strong>Transport fee</strong></>}
          {heads.some((h) => h.category === "other") && <>, other fees</>}
          {!has("hostel") && !has("transport") && !heads.some((h) => h.category === "other") && <span style={{ opacity: 0.7 }}> (college fee only: {money(account.totalAmount)})</span>}
        </div>
      )}
    </div>
  );
};

export default StudentFeeCard;
