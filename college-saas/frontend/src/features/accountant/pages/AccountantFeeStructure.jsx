import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";

// Read-only: the fee structure (heads + default amounts) is configured by
// Admin under Academic Management. Accountant just needs to see it here.
const AccountantFeeStructure = () => {
  useLanguage();
  const [heads, setHeads] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  useEffect(() => {
    api.get("/fee-heads").then((res) => setHeads(res.data.data)).catch((err) => showToast(apiErrorMessage(err), "error")).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <DashboardLayout title={translate("Fee Structure")}><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  return (
    <DashboardLayout title={translate("Fee Structure")}>
      <div className="page-header"><div><h2>{<LocalizedText>Fee Structure</LocalizedText>}</h2><p><LocalizedText>Configured by Admin under Academic Management.</LocalizedText></p></div></div>
      <div className="table-wrap"><table className="data-table">
        <thead><tr><th><LocalizedText>Fee Head</LocalizedText></th><th><LocalizedText>Academic Year</LocalizedText></th><th><LocalizedText>Default Amount</LocalizedText></th></tr></thead>
        <tbody>
          {heads.map((h) => <tr key={h._id}><td>{h.name}</td><td>{h.academicYear}</td><td>₹{h.defaultAmount}</td></tr>)}
          {heads.length === 0 && <tr><td colSpan={3} style={{ textAlign: "center", padding: 20 }}><LocalizedText>No fee heads configured yet.</LocalizedText></td></tr>}
        </tbody>
      </table></div>
    </DashboardLayout>
  );
};

export default AccountantFeeStructure;
