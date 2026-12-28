"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

type Ticket = { id: string; subject: string; message: string; status: string; priority: string; createdAt: string };

export default function SupportPage() {
  const [tickets, setTickets] = useState<Ticket[]>([]);
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [priority, setPriority] = useState<"LOW" | "NORMAL" | "HIGH">("NORMAL");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadTickets = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch("/support/tickets/mine");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not load your support requests");
      setTickets(data.tickets);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your support requests");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadTickets(); }, [loadTickets]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const response = await apiFetch("/support/tickets", {
        method: "POST",
        body: JSON.stringify({ subject, message, priority })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not submit your request");
      setTickets((current) => [data.ticket, ...current]);
      setSubject("");
      setMessage("");
      setPriority("NORMAL");
      setNotice(`Request ${data.ticket.id} was submitted.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not submit your request");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="lab">
      <span className="eyebrow">CUSTOMER CARE</span>
      <h1>How can we help?</h1>
      <p>Send our team a message and keep track of your requests here.</p>
      <form className="support-form" onSubmit={submit}>
        <label htmlFor="support-subject">Subject</label>
        <input id="support-subject" value={subject} onChange={(event) => setSubject(event.target.value)} minLength={3} maxLength={150} placeholder="What do you need help with?" required />
        <label htmlFor="support-priority">Priority</label>
        <select id="support-priority" value={priority} onChange={(event) => {
          const value = event.currentTarget.value;
          if (value === "LOW" || value === "NORMAL" || value === "HIGH") setPriority(value);
        }}>
          <option value="LOW">Low</option><option value="NORMAL">Normal</option><option value="HIGH">High</option>
        </select>
        <label htmlFor="support-message">Message</label>
        <textarea id="support-message" value={message} onChange={(event) => setMessage(event.target.value)} minLength={10} maxLength={3000} placeholder="Share the details that will help us resolve this…" required />
        {error && <div className="result" role="alert">{error}</div>}
        {notice && <div className="result" role="status">{notice}</div>}
        <button className="button" disabled={saving}>{saving ? "Submitting…" : "Submit request"} <span aria-hidden="true">→</span></button>
      </form>

      <section className="partner-section">
        <div className="section-title-row"><div><span className="eyebrow">YOUR REQUESTS</span><h2>Support history</h2></div></div>
        {loading && <p role="status">Loading your support history…</p>}
        {!loading && !error && tickets.length === 0 && <div className="lab-card empty-state"><h3>No requests yet</h3><p>Your submitted requests will show up here.</p></div>}
        {!loading && tickets.length > 0 && <div className="lab-grid">{tickets.map((ticket) => (
          <article className="lab-card" key={ticket.id}>
            <span className="booking-id">{ticket.priority} PRIORITY · {ticket.status}</span>
            <h3>{ticket.subject}</h3>
            <p>{ticket.message}</p>
            <small>{new Date(ticket.createdAt).toLocaleString("en-IN")}</small>
          </article>
        ))}</div>}
      </section>
    </main>
  );
}
