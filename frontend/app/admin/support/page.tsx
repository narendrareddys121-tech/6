"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../../services/api";
import AdminNav from "../AdminNav";

type Ticket = { id: string; userId: string; subject: string; message: string; status: string; priority: string; createdAt: string };

export default function AdminSupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch("/support/tickets");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Administrator access is required");
      setTickets(data.tickets);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load support requests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadTickets(); }, [loadTickets]);

  async function updateStatus(ticket: Ticket, status: "IN_PROGRESS" | "RESOLVED") {
    setError("");
    try {
      const response = await apiFetch(`/support/tickets/${encodeURIComponent(ticket.id)}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not update support request");
      setTickets((current) => current.map((item) => item.id === ticket.id ? data.ticket : item));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update support request");
    }
  }

  return (
    <main className="lab">
      <span className="eyebrow">ADMIN · CUSTOMER CARE</span>
      <h1>Support requests</h1>
      <AdminNav />
      <p>Review incoming customer requests and their priority.</p>
      {loading && <p role="status">Loading support requests…</p>}
      {error && <div className="result" role="alert">{error} <button type="button" onClick={() => void loadTickets()}>Retry</button></div>}
      {!loading && !error && tickets.length === 0 && <div className="lab-card empty-state"><h3>All caught up</h3><p>There are no open support requests.</p></div>}
      {!loading && !error && tickets.length > 0 && <div className="lab-grid">{tickets.map((ticket) => (
        <article className="lab-card" key={ticket.id}>
          <span className="booking-id">{ticket.priority} PRIORITY · {ticket.status}</span>
          <h3>{ticket.subject}</h3>
          <p>{ticket.message}</p>
          <small>Customer {ticket.userId} · {new Date(ticket.createdAt).toLocaleString("en-IN")}</small>
          <div className="partner-actions">
            {ticket.status === "OPEN" && <button className="button button-small" onClick={() => void updateStatus(ticket, "IN_PROGRESS")}>Start reviewing</button>}
            {!["RESOLVED", "CLOSED"].includes(ticket.status) && <button className="button button-small button-quiet" onClick={() => void updateStatus(ticket, "RESOLVED")}>Resolve request</button>}
          </div>
        </article>
      ))}</div>}
    </main>
  );
}
