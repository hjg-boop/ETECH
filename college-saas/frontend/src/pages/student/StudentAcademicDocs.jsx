import React from "react";
import DashboardLayout from "../../layouts/DashboardLayout";
import AcademicDocs from "../../components/AcademicDocs";

const StudentAcademicDocs = () => (
  <DashboardLayout title="Hall Ticket & Report Card">
    <div className="page-header"><div><h2>Hall Ticket &amp; Report Card</h2><p>Download your hall ticket before exams and your report card after results.</p></div></div>
    <AcademicDocs />
  </DashboardLayout>
);

export default StudentAcademicDocs;
