"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "../../../services/api";
import AdminNav from "../AdminNav";

type Customer = { id: string; name: string; email: string; role: string };
export default function CustomerManagementPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [message, setMessage] = useState("Loading customers…");
  useEffect(() => {
    apiFetch("/admin/users?role=CUSTOMER").then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Admin authentication required");
      setCustomers(data.users);
      setMessage("");
    }).catch((error: Error) => setMessage(error.message));
  }, []);
  return <main className="lab"><span className="eyebrow">ADMIN · CUSTOMERS</span><h1>Customer management</h1><AdminNav />{message && <div role="status">{message}</div>}{customers.length > 0 && <div className="lab-grid">{customers.map((customer) => <article className="lab-card" key={customer.id}><h3>{customer.name}</h3><p>{customer.email}</p><small>{customer.id}</small></article>)}</div>}</main>;
}
