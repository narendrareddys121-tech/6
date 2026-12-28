"use client";

import { useEffect, useState } from "react";
import { io, Socket } from "socket.io-client";
import { apiFetch } from "../../services/api";

type TrackingUpdate = { latitude: number; longitude: number; simulated: boolean; timestamp: string };

export default function TrackingPage() {
  const [bookingId, setBookingId] = useState("");
  const [activeBookingId, setActiveBookingId] = useState("");
  const [connected, setConnected] = useState(false);
  const [bookingStatus, setBookingStatus] = useState("Enter a booking ID to track.");
  const [update, setUpdate] = useState<TrackingUpdate | null>(null);
  const [error, setError] = useState("");
  const markerPosition = update ? {
    left: `${Math.min(94, Math.max(6, ((update.longitude - 77.3) / 0.6) * 100))}%`,
    top: `${Math.min(92, Math.max(8, 100 - ((update.latitude - 12.7) / 0.6) * 100))}%`
  } : undefined;

  useEffect(() => {
    const queryId = new URLSearchParams(window.location.search).get("bookingId");
    if (queryId) {
      setBookingId(queryId);
      setActiveBookingId(queryId);
    }
  }, []);

  useEffect(() => {
    if (!activeBookingId) return;
    let socket: Socket | undefined;
    let cancelled = false;

    apiFetch(`/bookings/${encodeURIComponent(activeBookingId)}`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || "Unable to load booking");
        if (!cancelled) setBookingStatus(data.booking.status);
      })
      .catch((cause: Error) => {
        if (!cancelled) setError(cause.message);
      });

    const token = window.sessionStorage.getItem("pickup_access_token");
    if (!token) {
      setError("Sign in to track your booking.");
      return () => { cancelled = true; };
    }

    socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000", { auth: { token } });
    socket.on("connect", () => {
      setConnected(true);
      socket?.emit("join-tracking", activeBookingId);
    });
    socket.on("disconnect", () => setConnected(false));
    socket.on("connect_error", (cause) => setError(cause.message));
    socket.on("tracking-update", (tracking: TrackingUpdate) => setUpdate(tracking));
    return () => {
      cancelled = true;
      socket?.disconnect();
    };
  }, [activeBookingId]);

  return (
    <main className="lab">
      <span className="eyebrow">LIVE TRACKING</span><h1>Track your delivery</h1>
      <form className="lab-card" onSubmit={(event) => {
        event.preventDefault();
        setError("");
        setUpdate(null);
        setActiveBookingId(bookingId.trim());
      }} style={{ maxWidth: 700, display: "grid", gap: 12 }}>
        <label htmlFor="tracking-booking-id">Booking ID</label>
        <input id="tracking-booking-id" value={bookingId} onChange={(event) => setBookingId(event.target.value)} placeholder="e.g. PICK-1A2B3C4D" required />
        <button className="button">Track booking</button>
        {activeBookingId && <div className="tracking-summary"><span><small>BOOKING STATUS</small><strong>{bookingStatus}</strong></span><span className={`status-pill ${connected ? "is-ready" : "is-warning"}`}><i />{connected ? "Connected" : "Connecting"}</span></div>}
        {activeBookingId && (
          <div className="tracking-map" role="img" aria-label={update ? `Partner reported location in Bengaluru, ${update.latitude}, ${update.longitude}` : "Waiting for a partner location in Bengaluru"}>
            <span className="tracking-map-caption">BENGALURU AREA VIEW <i>·</i> APPROXIMATE COORDINATE POSITION</span>
            <span className="tracking-map-park park-left" /><span className="tracking-map-park park-right" />
            <span className="tracking-map-road road-a" /><span className="tracking-map-road road-b" />
            {update && <span className="tracking-marker" style={markerPosition}><i /></span>}
            {!update && <span className="tracking-map-empty">Waiting for the partner to share location</span>}
            {update && <span className="tracking-map-coordinate">{update.latitude.toFixed(5)}, {update.longitude.toFixed(5)} · {update.simulated ? "DEMO LOCATION" : "DEVICE LOCATION"}</span>}
          </div>
        )}
        {error && <div role="alert" className="result">{error}</div>}
        <small>Location is shared only after an authorized partner grants browser permission. This coordinate view is not a street map; configure a maps provider for road-level directions.</small>
      </form>
    </main>
  );
}
