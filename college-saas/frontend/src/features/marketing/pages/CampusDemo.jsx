import React, { useState } from "react";
import { Link } from "react-router-dom";
import "./marketing.css";
import "./campus-demo.css";

const roster = [
  { roll: "DEMO001", name: "Asha Rao", balance: 0 },
  { roll: "DEMO002", name: "Ravi Kumar", balance: 3500 },
  { roll: "DEMO003", name: "Meera Shah", balance: 1200 },
  { roll: "DEMO004", name: "Arjun Das", balance: 0 },
];
const roles = ["Faculty", "Parent", "Principal"];
const inr = (value) => `₹${value.toLocaleString("en-IN")}`;

export default function CampusDemo() {
  const [role, setRole] = useState("Faculty");
  const [absent, setAbsent] = useState(["DEMO002"]);
  const [saved, setSaved] = useState(null);
  const [channel, setChannel] = useState("WhatsApp");
  const parentChild = roster[1];

  function toggle(roll) {
    setAbsent((current) => current.includes(roll) ? current.filter((id) => id !== roll) : [...current, roll]);
  }
  function reset() {
    setSaved(null);
    setAbsent(["DEMO002"]);
    setChannel("WhatsApp");
    setRole("Faculty");
  }

  return <div className="mk">
    <div className="mk-wrap campus-demo">
      <nav className="mk-nav" aria-label="Demo navigation">
        <Link to="/" className="mk-brand">Campus Cloud</Link>
        <Link to="/demo" className="mk-btn mk-btn-primary">Request a guided demo</Link>
      </nav>
      <header className="campus-demo-heading">
        <h1>Explore Meadowview Demo College</h1>
        <p>Use sample records to mark attendance as faculty, see a parent alert, and review the class as principal.</p>
      </header>
      <div className="campus-demo-controls" aria-label="Choose a demo role">
        {roles.map((name) => <button key={name} type="button" aria-pressed={name === role} className={name === role ? "mk-btn mk-btn-primary" : "mk-btn"} onClick={() => setRole(name)}>{name}</button>)}
        <button type="button" className="mk-btn" onClick={reset}>Reset demo</button>
      </div>
      {role === "Faculty" && <section className="mk-card">
        <h2>Today’s attendance</h2>
        <p>CSE · Year 1 · Section A · Programming Fundamentals</p>
        <ul className="campus-demo-list">
          {roster.map(({ roll, name }) => <li key={roll}><label>
            <input type="checkbox" checked={absent.includes(roll)} onChange={() => toggle(roll)} />
            <strong>{name}</strong><small>{roll}</small><span>{absent.includes(roll) ? "Absent" : "Present"}</span>
          </label></li>)}
        </ul>
        <div className="campus-demo-controls">
          <label>Alert channel <select value={channel} onChange={(event) => setChannel(event.target.value)}><option>WhatsApp</option><option>SMS</option></select></label>
          <button type="button" className="mk-btn mk-btn-primary" onClick={() => setSaved({ absent: [...absent], channel })}>Save sample attendance</button>
          <button type="button" className="mk-btn" onClick={() => setRole("Parent")}>View as parent</button>
        </div>
        {saved && <p role="status">{roster.length - saved.absent.length} present · {saved.absent.length} absent. Sample alerts updated.</p>}
      </section>}
      {role === "Parent" && <section className="mk-card">
        <h2>{parentChild.name}’s parent portal</h2>
        <p>Fee balance <strong>{inr(parentChild.balance)}</strong></p>
        <h3>Attendance alert</h3>
        <p>{!saved ? "Save attendance as faculty to see a sample alert here." : saved.absent.includes(parentChild.roll)
          ? `Simulated ${saved.channel} · An absence was recorded for Ravi Kumar in Programming Fundamentals today.`
          : "Ravi Kumar was marked present. No absence alert is needed."}</p>
        <button type="button" className="mk-btn" onClick={() => setRole("Principal")}>View as principal</button>
      </section>}
      {role === "Principal" && <section className="mk-card">
        <h2>Class overview</h2>
        <p>{saved ? `Today’s attendance: ${roster.length - saved.absent.length} present, ${saved.absent.length} absent` : "Waiting for faculty to save attendance."}</p>
        <h3>Students with sample fees due</h3>
        <ul className="campus-demo-list">
          {roster.filter((student) => student.balance > 0).map((student) => <li key={student.roll}><strong>{student.name}</strong> · {inr(student.balance)}</li>)}
        </ul>
      </section>}
      <p className="campus-demo-note">This demo uses fictional records and simulates delivery. Changes reset when you reload.</p>
    </div>
  </div>;
}
