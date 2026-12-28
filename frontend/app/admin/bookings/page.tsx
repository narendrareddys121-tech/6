"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "../../../services/api";
import AdminNav from "../AdminNav";

type Booking = { id: string; pickup: string; destination: string; status: string; price: number };
export default function BookingManagementPage() {
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [message, setMessage] = useState("Loading bookings…");
  useEffect(() => {
    apiFetch("/admin/bookings").then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Admin authentication required");
      setBookings(data.bookings);
      setMessage("");
    }).catch((error: Error) => setMessage(error.message));
  }, []);
  return <main className="lab"><span className="eyebrow">ADMIN · BOOKINGS</span><h1>Booking operations</h1><AdminNav />{message && <div role="status">{message}</div>}{bookings.length > 0 && <div className="lab-grid">{bookings.map((booking) => <article className="lab-card" key={booking.id}><h3>{booking.id}</h3><p>{booking.pickup} → {booking.destination}</p><p>{booking.status} · ₹{booking.price}</p></article>)}</div>}</main>;
}
