import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import DataTable from "../../../components/ui/DataTable";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import "../../../styles/student-class-groups.css";

const rollOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const yearLabel = (year) => ({ 1: "1st", 2: "2nd", 3: "3rd" }[Number(year)] || `${year}th`);

// Read-only: HOD monitors department students but doesn't create/edit them
// (that's Admin's job). The backend already restricts results to the HOD's
// own department regardless of any filter sent here.
const HodStudents = () => {
  const [students, setStudents] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.get("/students", { params: search ? { search } : {} });
      setStudents(res.data.data);
    } catch (err) { showToast(apiErrorMessage(err), "error"); } finally { setLoading(false); }
  };
  useEffect(() => { load(); }, [search]); // eslint-disable-line react-hooks/exhaustive-deps

  const columns = [
    { key: "rollNumber", label: "Roll No." },
    { key: "name", label: "Name", render: (r) => r.user?.name },
    { key: "branch", label: "Branch", render: (r) => r.branch?.code },
    { key: "year", label: "Year" },
    { key: "semester", label: "Semester" },
    { key: "section", label: "Section" },
    { key: "status", label: "Status", render: (r) => r.user?.status },
  ];
  const groups = Object.values(students.reduce((all, student) => {
    const key = `${student.branch?.code || ""}|${student.year}|${student.section || "A"}`;
    if (!all[key]) all[key] = { key, branch: student.branch?.code || "Branch", year: Number(student.year), section: student.section || "A", students: [] };
    all[key].students.push(student);
    return all;
  }, {})).sort((a, b) => a.branch.localeCompare(b.branch) || a.year - b.year || a.section.localeCompare(b.section, undefined, { numeric: true }));
  groups.forEach((group) => group.students.sort((a, b) => rollOrder.compare(a.rollNumber || "", b.rollNumber || "")));

  return (
    <DashboardLayout title="Students">
      <div className="page-header"><div><h2>Department Students</h2></div></div>
      <div className="toolbar"><input placeholder="Search name or roll number..." value={search} onChange={(e) => setSearch(e.target.value)} /></div>
      {loading ? <DataTable columns={columns} rows={[]} loading /> : groups.length ? <div className="student-class-groups">
        {groups.map((group) => <details className="card student-class-group" open key={group.key}>
          <summary><strong>{group.branch} · {yearLabel(group.year)} Year · Section {group.section}</strong><span>{group.students.length} students</span></summary>
          <DataTable columns={columns} rows={group.students} />
        </details>)}
      </div> : <div className="card" style={{ padding: 20 }}>No students found in this department.</div>}
    </DashboardLayout>
  );
};

export default HodStudents;
