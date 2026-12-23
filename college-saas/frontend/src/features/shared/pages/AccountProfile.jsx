import React from "react";
import { Link } from "react-router-dom";
import DashboardLayout from "../../../layouts/DashboardLayout";
import { useAuth } from "../../../context/AuthContext";
import { useTenant } from "../../../context/TenantContext";
import UiText from "../../../components/ui/LocalizedText";
import { SITE } from "../../../config/siteConfig";

export default function AccountProfile() {
  const { user } = useAuth();
  const { tenant } = useTenant();
  return <DashboardLayout title="My Profile">
    <div className="page-header"><h2><UiText>My Profile</UiText></h2></div>
    <section className="card card-pad">
      <h3>{user.name}</h3>
      <dl className="campus-detail-list">
        <div><dt><UiText>Email</UiText></dt><dd>{user.email || "—"}</dd></div>
        <div><dt><UiText>Role</UiText></dt><dd><UiText>{user.role === "admin" ? "College Admin" : "Parent"}</UiText></dd></div>
        <div><dt><UiText>College</UiText></dt><dd>{tenant?.name || SITE.shortName}</dd></div>
      </dl>
      <div className="header-actions">
        <Link className="btn btn-primary" to="/change-password"><UiText>Change password</UiText></Link>
        {user.role==="admin" && <Link className="btn" to="/admin/settings"><UiText>Settings</UiText></Link>}
      </div>
    </section>
  </DashboardLayout>;
}
