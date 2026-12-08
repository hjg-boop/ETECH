const format = new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR" });

export default function PayrollBreakdown({ calculation, showReferences = false }) {
  if (!calculation) return null;
  const { attendance, statutory, overtime } = calculation;
  return <>
    {attendance && <p>Paid shift days {attendance.paidDays} of {attendance.scheduledDays} · {attendance.attendedDays} attended · {attendance.creditedLeaveDays} paid leave</p>}
    {overtime && <p>Overtime {overtime.minutes} min · {format.format(overtime.amount)}{showReferences && ` · Approval ${overtime.reference}`}</p>}
    {!!statutory?.length && <ul>{statutory.map(({ label, amount, reference }) => <li key={label}>
      {label} {format.format(amount)}{showReferences && ` · Approval ${reference}`}
    </li>)}</ul>}
  </>;
}
