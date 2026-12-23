import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import DataTable from "../../../components/ui/DataTable";
import api, { apiErrorMessage } from "../../../services/api";

const FacultySubjects = () => {
  useLanguage();
  const [subjects, setSubjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get("/subjects/mine");
        setSubjects(res.data.data);
      } catch (err) {
        setError(apiErrorMessage(err));
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  const columns = [
    { key: "subjectCode", label: "Code" },
    { key: "subjectName", label: "Subject" },
    { key: "branch", label: "Branch", render: (row) => row.branch?.code },
    { key: "semester", label: "Semester" },
    { key: "assignedClasses", label: "Assigned classes" },
    { key: "credits", label: "Credits" },
  ];
  const uniqueSubjects = Object.values(subjects.reduce((grouped, row) => {
    const key = `${row._id}:${row.classBranchId || row.branch?._id}:${row.classYear || row.year}:${row.classSemester || row.semester}`;
    if (!grouped[key]) grouped[key] = { ...row, assignedClasses: [] };
    if (row.classSection && !grouped[key].assignedClasses.includes(row.classSection)) grouped[key].assignedClasses.push(row.classSection);
    return grouped;
  }, {})).map((row) => ({ ...row, assignedClasses: row.assignedClasses.length ? row.assignedClasses.sort().map((section) => `Section ${section}`).join(", ") : "All sections" }));

  return (
    <DashboardLayout title={translate("My Subjects")}>
      <div className="page-header">
        <div>
          <h2><LocalizedText>My subjects</LocalizedText></h2>
          <p><LocalizedText>Subjects assigned to you by the admin.</LocalizedText></p>
        </div>
      </div>
      <DataTable
        columns={columns}
        rows={uniqueSubjects}
        loading={loading}
        error={error}
        emptyMessage={translate("No subjects have been assigned to you yet. Contact admin.")}
      />
    </DashboardLayout>
  );
};

export default FacultySubjects;
