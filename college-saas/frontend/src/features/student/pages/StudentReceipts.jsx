import { useLanguage, translate } from "../../../components/ui/LocalizedText";
import LocalizedText from "../../../components/ui/LocalizedText";
import React, { useEffect, useState } from "react";
import DashboardLayout from "../../../layouts/DashboardLayout";
import api, { apiErrorMessage, openReceipt } from "../../../services/api";
import { useToast } from "../../../context/ToastContext";
import ReceiptCard from "../../../components/billing/ReceiptCard";

const StudentReceipts = () => {
  useLanguage();
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const { showToast } = useToast();

  useEffect(() => {
    api.get("/fees/mine/payments").then((res) => setPayments(res.data.data)).catch((err) => showToast(apiErrorMessage(err), "error")).finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (loading) return <DashboardLayout title={translate("Receipts")}><div className="loading-state"><span className="spinner" /></div></DashboardLayout>;

  return (
    <DashboardLayout title={translate("Receipts")}>
      <div className="page-header"><div><h2><LocalizedText>My Receipts</LocalizedText></h2></div></div>
      {payments.length === 0 ? <p><LocalizedText>No payments recorded yet.</LocalizedText></p> : (
        <div className="receipt-list">
          {payments.map((p) => (
            <ReceiptCard
              key={p._id}
              payment={p}
              onOpen={() => openReceipt(p._id).catch((err) => showToast(apiErrorMessage(err), "error"))}
            />
          ))}
        </div>
      )}
    </DashboardLayout>
  );
};

export default StudentReceipts;
