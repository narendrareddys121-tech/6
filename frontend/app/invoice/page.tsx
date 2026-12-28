"use client";

import { FormEvent, useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

type Invoice = {
  invoiceId: string;
  booking: { id: string; pickup: string; destination: string; status: string; createdAt?: string };
  lineItems: Array<{ description: string; amount: number }>;
  currency: string;
  paymentStatus: string;
  generatedAt: string;
};

export default function InvoicePage() {
  const [bookingId, setBookingId] = useState("");
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadInvoice = useCallback(async (id: string) => {
    if (!id.trim()) return;
    setLoading(true);
    setError("");
    setInvoice(null);
    try {
      const response = await apiFetch(`/bookings/${encodeURIComponent(id.trim())}/invoice`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not load this invoice");
      setInvoice(data as Invoice);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load this invoice");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const queryId = new URLSearchParams(window.location.search).get("bookingId");
    if (queryId) {
      setBookingId(queryId);
      void loadInvoice(queryId);
    }
  }, [loadInvoice]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadInvoice(bookingId);
  }

  return (
    <main className="lab invoice-page">
      <span className="eyebrow">BOOKING RECEIPT</span>
      <h1>Your delivery invoice</h1>
      <p>Enter a booking ID or open an invoice directly from your delivery history.</p>
      <form className="invoice-lookup" onSubmit={submit}>
        <label htmlFor="invoice-booking-id">Booking ID</label>
        <input id="invoice-booking-id" value={bookingId} onChange={(event) => setBookingId(event.target.value)} placeholder="e.g. PICK-1A2B3C4D" required />
        <button className="button" disabled={loading}>{loading ? "Loading invoice…" : "View invoice"}</button>
      </form>
      {error && <div className="result" role="alert">{error}</div>}
      {invoice && (
        <article className="invoice-sheet">
          <div className="invoice-heading">
            <div><span className="brand-mark" aria-hidden="true">P</span><strong>PICKUP</strong></div>
            <span className="invoice-status">{invoice.paymentStatus.replace(/_/g, " ")}</span>
          </div>
          <div className="invoice-meta"><span><small>INVOICE</small><strong>{invoice.invoiceId}</strong></span><span><small>BOOKING</small><strong>{invoice.booking.id}</strong></span><span><small>STATUS</small><strong>{invoice.booking.status}</strong></span></div>
          <div className="invoice-route"><span><small>PICKUP</small><strong>{invoice.booking.pickup}</strong></span><span aria-hidden="true">→</span><span><small>DELIVER TO</small><strong>{invoice.booking.destination}</strong></span></div>
          <div className="invoice-items">
            <div className="invoice-row invoice-row-header"><span>DESCRIPTION</span><span>AMOUNT</span></div>
            {invoice.lineItems.map((item, index) => <div className="invoice-row" key={`${item.description}-${index}`}><span>{item.description}</span><strong>{invoice.currency} {item.amount.toLocaleString("en-IN")}</strong></div>)}
            <div className="invoice-row invoice-total"><span>Total</span><strong>{invoice.currency} {invoice.lineItems.reduce((sum, item) => sum + item.amount, 0).toLocaleString("en-IN")}</strong></div>
          </div>
          <p className="invoice-footnote">Generated {new Date(invoice.generatedAt).toLocaleString("en-IN")} · Payment status: {invoice.paymentStatus.toLowerCase().replace(/_/g, " ")}</p>
          <button className="button invoice-print" type="button" onClick={() => window.print()}>Print or save as PDF <span aria-hidden="true">↗</span></button>
        </article>
      )}
    </main>
  );
}
