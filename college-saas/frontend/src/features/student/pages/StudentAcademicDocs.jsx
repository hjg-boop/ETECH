import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import AcademicDocs from "../../../components/academic/AcademicDocs";

const StudentAcademicDocs = () => (
  <DashboardLayout title={translate("Hall Ticket & Report Card")}>
    <div className="page-header"><div><h2><LocalizedText>Hall Ticket &amp; Report Card</LocalizedText></h2><p><LocalizedText>Download your hall ticket before exams and your report card after results.</LocalizedText></p></div></div>
    <AcademicDocs />
  </DashboardLayout>
);

export default StudentAcademicDocs;
