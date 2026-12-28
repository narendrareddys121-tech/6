"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

type Booking = { id: string; pickup: string; destination: string; status: string; price: number; createdAt?: string };

export default function HistoryPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch("/bookings");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not load booking history");
      setBookings(data.bookings);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load booking history");
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void loadBookings(); }, [loadBookings]);

  return (
    <main className="lab">
      <span className="eyebrow">BOOKING HISTORY</span><h1>Your deliveries</h1>
      {loading && <p>Loading booking history…</p>}
      {error && <div role="alert" className="result">{error} <button onClick={() => void loadBookings()}>Retry</button></div>}
      {!loading && !error && bookings.length === 0 && <div className="lab-card"><h3>No bookings yet</h3><p>Create a delivery to see status history and invoices.</p><Link className="button" href="/booking">Create booking</Link></div>}
      {!loading && !error && bookings.length > 0 && <div className="lab-grid">{bookings.map((booking) =>
        <article className="lab-card" key={booking.id}>
          <h3>{booking.id}</h3><p>{booking.pickup} → {booking.destination}</p>
          <p>Status: {booking.status} · ₹{booking.price}</p>
          <Link href={`/tracking?bookingId=${encodeURIComponent(booking.id)}`}>Track delivery</Link>
          <span> · </span>
          <Link href={`/payment?bookingId=${encodeURIComponent(booking.id)}`}>Payment</Link>
          <span> · </span>
          <Link href={`/invoice?bookingId=${encodeURIComponent(booking.id)}`}>Invoice</Link>
        </article>
      )}</div>}
    </main>
  );
}
