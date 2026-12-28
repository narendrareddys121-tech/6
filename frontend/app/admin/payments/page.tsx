"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "../../../services/api";
import AdminNav from "../AdminNav";

type Payment = { id?: string; bookingId: string; status: string; amount: number; currency: string };
export default function PaymentAnalyticsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [message, setMessage] = useState("Loading payments…");
  useEffect(() => {
    apiFetch("/admin/payments").then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Admin authentication required");
      setPayments(data.payments);
      setMessage("");
    }).catch((error: Error) => setMessage(error.message));
  }, []);
  const paid = payments.filter((payment) => payment.status === "PAID").reduce((sum, payment) => sum + payment.amount, 0);
  const pending = payments.filter((payment) => payment.status !== "PAID").reduce((sum, payment) => sum + payment.amount, 0);
  return <main className="lab"><span className="eyebrow">ADMIN · PAYMENTS</span><h1>Payment analytics</h1><AdminNav />{message && <div role="status">{message}</div>}<div className="lab-grid"><article className="lab-card"><h3>Captured</h3><strong>₹{paid / 100}</strong></article><article className="lab-card"><h3>Pending</h3><strong>₹{pending / 100}</strong></article><article className="lab-card"><h3>Records</h3><strong>{payments.length}</strong></article></div></main>;
}
