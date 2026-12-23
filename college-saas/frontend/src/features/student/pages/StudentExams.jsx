import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import DataTable from "../../../components/ui/DataTable";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

const StudentExams = () => {
  useLanguage();
  const [exams, setExams] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  useEffect(() => {
    api.get("/exams/mine").then((res) => setExams(res.data.data)).catch((err) => showToast(apiErrorMessage(err), "error")).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const columns = [
    { key: "name", label: "Name" },
    { key: "examType", label: "Type" },
    { key: "subject", label: "Subject", render: (r) => `${r.subject?.subjectCode} - ${r.subject?.subjectName}` },
    { key: "date", label: "Date", render: (r) => new Date(r.date).toLocaleDateString() },
    { key: "time", label: "Time" },
    { key: "room", label: "Room" },
  ];

  return (
    <DashboardLayout title={translate("Exams")}>
      <div className="page-header">
        <div><h2><LocalizedText>Upcoming Exams</LocalizedText></h2></div>
        <Link to="/student/online-exams" className="btn btn-secondary btn-sm"><LocalizedText>Online Exams</LocalizedText></Link>
      </div>
      <DataTable columns={columns} rows={exams} loading={loading} emptyMessage={translate("No upcoming exams scheduled.")} />
    </DashboardLayout>
  );
};

export default StudentExams;
