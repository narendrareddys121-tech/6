"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "../../services/api";
import AdminNav from "./AdminNav";

export default function AdminDashboard() {
  const [data, setData] = useState<Record<string, number> | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    apiFetch("/admin/dashboard")
      .then(async (response) => { if (!response.ok) throw new Error("Admin authentication is required"); return response.json(); })
      .then(setData)
      .catch((caught: Error) => setError(caught.message));
  }, []);
  return (
    <main className="lab">
      <span className="eyebrow">ADMIN CONSOLE</span><h1>Platform overview</h1>
      <AdminNav />
      {error && <div className="result" role="alert">{error}</div>}
      {data ? <div className="lab-grid">{Object.entries(data).map(([key, value]) => <article className="lab-card" key={key}><h3>{key}</h3><strong>{value}</strong></article>)}</div> : !error && <p>Loading analytics...</p>}
    </main>
  );
}
