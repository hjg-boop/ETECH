import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useMemo, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import DataTable from "../../../components/ui/DataTable";
import api, { apiErrorMessage } from "../../../services/api";
import "../../../styles/student-class-groups.css";

const rollOrder = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });
const yearLabel = (year) => ({ 1: "1st", 2: "2nd", 3: "3rd" }[Number(year)] || `${year}th`);

const FacultyStudents = () => {
  useLanguage();
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [branchFilter, setBranchFilter] = useState("");
  const [semesterFilter, setSemesterFilter] = useState("");

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      setError("");
      try {
        const params = {};
        if (search) params.search = search;
        if (branchFilter) params.branch = branchFilter;
        if (semesterFilter) params.semester = semesterFilter;
        const res = await api.get("/students", { params });
        setStudents(res.data.data);
      } catch (err) {
        setError(apiErrorMessage(err));
      } finally {
        setLoading(false);
      }
    };
    const timer = setTimeout(load, 250);
    return () => clearTimeout(timer);
  }, [search, branchFilter, semesterFilter]);

  const branchOptions = useMemo(() => [...new Map(students.map((student) => [student.branch?._id, student.branch])).values()].filter(Boolean), [students]);
  const columns = [
    { key: "rollNumber", label: "Roll number" },
    { key: "name", label: "Name", render: (row) => row.user?.name },
    { key: "year", label: "Year" },
    { key: "semester", label: "Semester" },
    { key: "section", label: "Section" },
    { key: "email", label: "Email", render: (row) => row.user?.email },
  ];
  const groups = Object.values(students.reduce((all, student) => {
    const key = `${student.branch?._id || student.branch?.code}|${student.year}|${student.semester}|${student.section || "A"}`;
    if (!all[key]) all[key] = { key, branch: student.branch?.code || "Branch", year: Number(student.year), semester: Number(student.semester), section: student.section || "A", students: [] };
    all[key].students.push(student);
    return all;
  }, {})).sort((a, b) => a.branch.localeCompare(b.branch) || a.year - b.year || a.semester - b.semester || a.section.localeCompare(b.section, undefined, { numeric: true }));
  groups.forEach((group) => group.students.sort((a, b) => rollOrder.compare(a.rollNumber || "", b.rollNumber || "")));

  return (
    <DashboardLayout title={translate("Student Information")}>
      <div className="page-header">
        <div><h2><LocalizedText>Students in my classes</LocalizedText></h2><p><LocalizedText>Only students in classes you teach are shown. Student access is checked by the server.</LocalizedText></p></div>
      </div>
      <div className="toolbar">
        <input placeholder={translate("Search name, email or roll number")} value={search} onChange={(event) => setSearch(event.target.value)} />
        <select value={branchFilter} onChange={(event) => setBranchFilter(event.target.value)}>
          <option value=""><LocalizedText>All my branches</LocalizedText></option>
          {branchOptions.map((branch) => <option key={branch._id} value={branch._id}>{branch.code}</option>)}
        </select>
        <select value={semesterFilter} onChange={(event) => setSemesterFilter(event.target.value)}>
          <option value=""><LocalizedText>All my semesters</LocalizedText></option>
          {[...new Set(students.map((student) => student.semester))].sort((a, b) => a - b).map((semester) => <option key={semester} value={semester}><LocalizedText>Semester</LocalizedText>{" "}{semester}</option>)}
        </select>
      </div>
      {error ? <p className="form-error" role="alert">{error}</p> : loading ? <DataTable columns={columns} rows={[]} loading /> : groups.length ? <div className="student-class-groups">
        {groups.map((group) => <details className="card student-class-group" open key={group.key}>
          <summary><strong>{group.branch} · {yearLabel(group.year)}{" "}<LocalizedText>Year · Semester</LocalizedText>{" "}{group.semester}{" "}<LocalizedText>· Section</LocalizedText>{" "}{group.section}</strong><span>{group.students.length}{" "}<LocalizedText>students</LocalizedText></span></summary>
          <DataTable columns={columns} rows={group.students} />
        </details>)}
      </div> : <div className="card" style={{ padding: 20 }}><LocalizedText>No students are assigned to your classes yet.</LocalizedText></div>}
    </DashboardLayout>
  );
};

export default FacultyStudents;
