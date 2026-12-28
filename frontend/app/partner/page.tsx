"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { io, Socket } from "socket.io-client";
import { apiFetch } from "../../services/api";

type PartnerProfile = { verified: boolean; available: boolean };
type Booking = { id: string; pickup: string; destination: string; status: string; price: number };

const nextStatus: Record<string, string> = {
  ASSIGNED: "ACCEPTED",
  ACCEPTED: "PICKED_UP",
  PICKED_UP: "IN_TRANSIT",
  IN_TRANSIT: "DELIVERED"
};
const activeStatuses = ["ASSIGNED", "ACCEPTED", "PICKED_UP", "IN_TRANSIT"];

export default function PartnerDashboard() {
  const [partner, setPartner] = useState<PartnerProfile | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [earnings, setEarnings] = useState(0);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("Loading your delivery workspace…");
  const [busy, setBusy] = useState(false);
  const [selectedBookingId, setSelectedBookingId] = useState("");
  const [sharingLocation, setSharingLocation] = useState(false);
  const [locationMessage, setLocationMessage] = useState("");
  const locationSocket = useRef<Socket | null>(null);
  const locationWatch = useRef<number | null>(null);
  const lastLocationPersistedAt = useRef(0);

  const loadData = useCallback(async () => {
    try {
      const [profileResponse, bookingResponse, earningsResponse] = await Promise.all([
        apiFetch("/partners/me"),
        apiFetch("/bookings"),
        apiFetch("/partners/me/earnings")
      ]);
      const [profileData, bookingData, earningsData] = await Promise.all([
        profileResponse.json(), bookingResponse.json(), earningsResponse.json()
      ]);
      if (!profileResponse.ok) throw new Error(profileData.error?.message || "Partner authentication required");
      if (!bookingResponse.ok) throw new Error(bookingData.error?.message || "Could not load delivery requests");
      if (!earningsResponse.ok) throw new Error(earningsData.error?.message || "Could not load earnings");
      setPartner(profileData.partner);
      setBookings(bookingData.bookings);
      setEarnings(earningsData.partnerEarnings);
      setSelectedBookingId((current) => current || bookingData.bookings.find((booking: Booking) => activeStatuses.includes(booking.status))?.id || "");
      setError("");
      setNotice("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load workspace");
      setNotice("");
    }
  }, []);

  useEffect(() => { void loadData(); }, [loadData]);

  function stopLocationSharing(message = "Location sharing stopped.") {
    if (locationWatch.current !== null) {
      navigator.geolocation.clearWatch(locationWatch.current);
      locationWatch.current = null;
    }
    locationSocket.current?.disconnect();
    locationSocket.current = null;
    setSharingLocation(false);
    setLocationMessage(message);
  }

  useEffect(() => () => {
    if (locationWatch.current !== null) navigator.geolocation.clearWatch(locationWatch.current);
    locationSocket.current?.disconnect();
  }, []);

  function startLocationSharing() {
    if (!selectedBookingId) {
      setLocationMessage("Choose an assigned delivery before sharing location.");
      return;
    }
    if (!navigator.geolocation) {
      setLocationMessage("This browser does not support device location.");
      return;
    }
    const token = window.sessionStorage.getItem("pickup_access_token");
    if (!token) {
      setLocationMessage("Sign in again before sharing your location.");
      return;
    }
    try {
      setLocationMessage("Waiting for location permission…");
      const socket = io(process.env.NEXT_PUBLIC_SOCKET_URL || "http://localhost:4000", { auth: { token } });
      locationSocket.current = socket;
      setSharingLocation(true);
      socket.on("connect", () => setLocationMessage("Connected. Waiting for your device location…"));
      socket.on("connect_error", (cause) => setLocationMessage(`Location connection failed: ${cause.message}`));
      locationWatch.current = navigator.geolocation.watchPosition(
        ({ coords }) => {
          const location = {
            bookingId: selectedBookingId,
            latitude: coords.latitude,
            longitude: coords.longitude,
            source: "browser-geolocation"
          } as const;
          socket.emit("partner-location", location);
          if (Date.now() - lastLocationPersistedAt.current >= 30_000) {
            lastLocationPersistedAt.current = Date.now();
            void apiFetch(`/bookings/${encodeURIComponent(selectedBookingId)}/location`, {
              method: "POST",
              body: JSON.stringify(location)
            }).then(async (response) => {
              if (!response.ok) {
                const data = await response.json();
                throw new Error(data.error?.message || "Could not save your latest location");
              }
            }).catch((cause: unknown) => {
              setLocationMessage(cause instanceof Error ? cause.message : "Could not save your latest location");
            });
          }
          setSharingLocation(true);
          setLocationMessage("Sharing device location for this delivery.");
        },
        (cause) => stopLocationSharing(`Could not read device location: ${cause.message}`),
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
      );
    } catch (cause) {
      stopLocationSharing(cause instanceof Error ? cause.message : "Could not start location sharing");
    }
  }

  async function toggleAvailability() {
    if (!partner) return;
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch("/partners/me/availability", {
        method: "PATCH",
        body: JSON.stringify({ available: !partner.available })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not update availability");
      setPartner(data.partner);
      setNotice(data.partner.available ? "You are online and can receive delivery requests." : "You are now offline.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update availability");
    } finally { setBusy(false); }
  }

  async function acceptBooking(id: string) {
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch(`/bookings/${encodeURIComponent(id)}/assign`, { method: "POST" });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not accept delivery");
      setSelectedBookingId(id);
      setNotice(`Delivery ${id} is assigned to you.`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not accept delivery");
    } finally { setBusy(false); }
  }

  async function advanceBooking(booking: Booking) {
    const status = nextStatus[booking.status];
    if (!status) return;
    setBusy(true);
    setError("");
    try {
      const response = await apiFetch(`/bookings/${encodeURIComponent(booking.id)}/status`, {
        method: "POST",
        body: JSON.stringify({ status })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not update delivery status");
      setNotice(`Delivery ${booking.id} updated to ${status.replace(/_/g, " ").toLowerCase()}.`);
      await loadData();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update delivery status");
    } finally { setBusy(false); }
  }

  const requests = bookings.filter((booking) => booking.status === "PENDING" || booking.status === "SEARCHING");
  const assignedBookings = bookings.filter((booking) => activeStatuses.includes(booking.status));

  return (
    <main className="lab">
      <span className="eyebrow">PARTNER WORKSPACE</span>
      <h1>Your delivery day</h1>
      {notice && <div className="result" role="status">{notice}</div>}
      {error && <div className="result" role="alert">{error} <button type="button" onClick={() => void loadData()}>Retry</button></div>}
      {partner && <>
        <div className="lab-grid">
          <article className="lab-card">
            <span className="eyebrow">YOUR STATUS</span>
            <h3>{partner.available ? "You're online" : "You're offline"}</h3>
            <p>{partner.verified ? "Change your availability whenever you are ready." : "Verification must be approved before accepting deliveries."}</p>
            <button className="button" disabled={busy || !partner.verified} onClick={() => void toggleAvailability()}>
              {busy ? "Updating…" : partner.available ? "Go offline" : "Go online"}
            </button>
          </article>
          <article className="lab-card"><span className="eyebrow">EARNINGS</span><h3>Completed deliveries</h3><strong>₹{earnings.toLocaleString("en-IN")}</strong><p>Partner share after the 20% platform fee.</p></article>
        </div>

        <section className="partner-section">
          <div className="section-title-row"><div><span className="eyebrow">NEW REQUESTS</span><h2>Nearby deliveries</h2></div><span className="count-pill">{requests.length} open</span></div>
          {requests.length === 0
            ? <div className="lab-card empty-state"><h3>No new delivery requests</h3><p>Stay online and check back when another pickup is ready.</p></div>
            : <div className="lab-grid">{requests.map((booking) =>
              <article className="lab-card request-card" key={booking.id}>
                <span className="booking-id">{booking.id}</span>
                <h3>{booking.pickup} <span aria-hidden="true">→</span></h3>
                <p>Deliver to {booking.destination}</p><strong>₹{booking.price.toLocaleString("en-IN")}</strong>
                <button className="button" disabled={busy || !partner.available || !partner.verified} onClick={() => void acceptBooking(booking.id)}>Accept delivery</button>
              </article>
            )}</div>}
        </section>

        <section className="partner-section">
          <div className="section-title-row"><div><span className="eyebrow">IN PROGRESS</span><h2>Your active deliveries</h2></div></div>
          {assignedBookings.length === 0
            ? <div className="lab-card empty-state"><p>Accepted delivery requests will appear here.</p></div>
            : <div className="lab-grid">{assignedBookings.map((booking) => (
              <article className="lab-card request-card" key={booking.id}>
                <span className="booking-id">{booking.id} · {booking.status.replace(/_/g, " ")}</span>
                <h3>{booking.pickup} <span aria-hidden="true">→</span></h3><p>Deliver to {booking.destination}</p>
                <div className="partner-actions">
                  <button className="button" disabled={busy} onClick={() => void advanceBooking(booking)}>{nextStatus[booking.status] ? `Mark ${nextStatus[booking.status].replace(/_/g, " ").toLowerCase()}` : "Complete"}</button>
                  <Link href={`/tracking?bookingId=${encodeURIComponent(booking.id)}`}>Tracking view</Link>
                </div>
              </article>
            ))}</div>}
        </section>

        {assignedBookings.length > 0 && (
          <section className="partner-section location-panel">
            <div><span className="eyebrow">LIVE LOCATION</span><h2>Share your location</h2><p>Your browser asks permission before sharing. Only the customer and staff authorized for this delivery can join its tracking room.</p></div>
            <label htmlFor="location-booking">Active delivery</label>
            <select id="location-booking" value={selectedBookingId} onChange={(event) => setSelectedBookingId(event.target.value)} disabled={sharingLocation}>
              {assignedBookings.map((booking) => <option value={booking.id} key={booking.id}>{booking.id} · {booking.status.replace(/_/g, " ")}</option>)}
            </select>
            <button className="button" type="button" onClick={() => sharingLocation ? stopLocationSharing() : startLocationSharing()}>
              {sharingLocation ? "Stop sharing location" : "Share device location"}
            </button>
            {locationMessage && <p className="location-message" role="status">{locationMessage}</p>}
          </section>
        )}
      </>}
    </main>
  );
}
