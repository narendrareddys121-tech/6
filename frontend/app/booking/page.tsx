"use client";

import Link from "next/link";
import React, { FormEvent, useState } from "react";
import { apiFetch } from "../../services/api";

type ParcelType = "DOCUMENT" | "PACKAGE" | "FOOD" | "FRAGILE" | "OTHER";
type RouteEstimate = { distanceKm: number; duration: string | null; provider: string; fare: number };
type Booking = { id: string; status: string; price: number; distanceKm: number; routeProvider: string };

export default function BookingPage() {
  const [pickup, setPickup] = useState("");
  const [destination, setDestination] = useState("");
  const [parcelType, setParcelType] = useState<ParcelType>("PACKAGE");
  const [weightKg, setWeightKg] = useState("2");
  const [description, setDescription] = useState("");
  const [estimate, setEstimate] = useState<RouteEstimate | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [busy, setBusy] = useState<"estimate" | "booking" | null>(null);
  const [error, setError] = useState("");
  const [needsLogin, setNeedsLogin] = useState(false);

  function invalidateEstimate() {
    setEstimate(null);
    setBooking(null);
  }

  async function calculateEstimate() {
    setBusy("estimate");
    setError("");
    try {
      const routeResponse = await apiFetch("/maps/route", {
        method: "POST",
        body: JSON.stringify({ pickup, destination })
      });
      const routeData = await routeResponse.json();
      if (!routeResponse.ok) throw new Error(routeData.error?.message || "Could not estimate this route");

      const fareResponse = await apiFetch("/fare/calculate", {
        method: "POST",
        body: JSON.stringify({ distanceKm: routeData.distanceKm, weightKg: Number(weightKg), parcelType })
      });
      const fareData = await fareResponse.json();
      if (!fareResponse.ok) throw new Error(fareData.error?.message || "Could not calculate the delivery fare");
      setEstimate({
        distanceKm: routeData.distanceKm,
        duration: routeData.duration,
        provider: routeData.provider,
        fare: fareData.fare
      });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not estimate this delivery");
    } finally {
      setBusy(null);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy("booking");
    setError("");
    setNeedsLogin(false);
    setBooking(null);
    try {
      const response = await apiFetch("/bookings", {
        method: "POST",
        body: JSON.stringify({ pickup, destination, parcelType, weightKg: Number(weightKg), description })
      });
      const data = await response.json();
      if (response.status === 401) {
        setNeedsLogin(true);
        throw new Error("Sign in to confirm your delivery request.");
      }
      if (!response.ok) throw new Error(data.error?.message || "Could not create this delivery");
      setBooking(data.booking);
      setEstimate((current) => current && current.distanceKm === data.booking.distanceKm
        ? current
        : {
            distanceKm: data.booking.distanceKm,
            duration: data.booking.estimatedDuration,
            provider: data.booking.routeProvider,
            fare: data.booking.price
          });
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not create this delivery");
    } finally {
      setBusy(null);
    }
  }

  return (
    <main className="lab">
      <span className="eyebrow">NEW DELIVERY</span>
      <h1>Tell us where it’s going.</h1>
      <p>Enter the route and parcel details to see a price before you confirm.</p>
      <form className="booking-layout" onSubmit={(event) => void submit(event)}>
        <section className="booking-form">
          <div className="booking-step"><span>01</span><div><h2>Route details</h2><p>Where should we pick up and deliver?</p></div></div>
          <label htmlFor="booking-pickup">Pickup address</label>
          <input id="booking-pickup" value={pickup} onChange={(event) => { setPickup(event.target.value); invalidateEstimate(); }} minLength={3} maxLength={300} autoComplete="street-address" placeholder="Street, neighborhood, Bengaluru" required />
          <label htmlFor="booking-destination">Delivery address</label>
          <input id="booking-destination" value={destination} onChange={(event) => { setDestination(event.target.value); invalidateEstimate(); }} minLength={3} maxLength={300} placeholder="Destination address" required />

          <div className="booking-step booking-step-spaced"><span>02</span><div><h2>Parcel details</h2><p>Help us match the right delivery partner.</p></div></div>
          <label htmlFor="booking-parcel-type">Parcel category</label>
          <select id="booking-parcel-type" value={parcelType} onChange={(event) => {
            const value = event.currentTarget.value;
            if (value === "DOCUMENT" || value === "PACKAGE" || value === "FOOD" || value === "FRAGILE" || value === "OTHER") {
              setParcelType(value);
              invalidateEstimate();
            }
          }}>
            <option value="DOCUMENT">Document</option><option value="PACKAGE">Package</option><option value="FOOD">Food</option><option value="FRAGILE">Fragile</option><option value="OTHER">Other</option>
          </select>
          <label htmlFor="booking-weight">Parcel weight <span className="optional-label">kg</span></label>
          <input id="booking-weight" type="number" min="0.1" max="100" step="0.1" value={weightKg} onChange={(event) => { setWeightKg(event.target.value); invalidateEstimate(); }} required />
          <label htmlFor="booking-description">Delivery notes <span className="optional-label">Optional</span></label>
          <textarea id="booking-description" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={500} placeholder="Anything your delivery partner should know?" />
          {error && <div className="result" role="alert">{error}</div>}
          {needsLogin && <p className="booking-auth-links"><Link href="/login">Sign in</Link> or <Link href="/register">create an account</Link> to continue.</p>}
          {booking && <div className="result booking-success" role="status">
            <strong>Your delivery request is in.</strong>
            <p>{booking.id} · {booking.status} · ₹{booking.price}</p>
            <p>{booking.distanceKm} km · {booking.routeProvider === "LOCAL_DEMO" ? "Sample route estimate" : "Google Maps route"}</p>
            <div className="booking-links">
              <Link href={`/tracking?bookingId=${encodeURIComponent(booking.id)}`}>Track status</Link>
              <Link href={`/payment?bookingId=${encodeURIComponent(booking.id)}`}>Continue to payment</Link>
              <Link href={`/invoice?bookingId=${encodeURIComponent(booking.id)}`}>View invoice</Link>
            </div>
          </div>}
          <button className="button booking-submit" disabled={busy !== null}>{busy === "booking" ? "Creating your request…" : "Confirm delivery request"} <span aria-hidden="true">→</span></button>
        </section>

        <aside className="booking-summary">
          <span className="eyebrow">YOUR ESTIMATE</span>
          <h2>Know before you send.</h2>
          <p>Get a route and fare estimate before confirming your delivery.</p>
          <div className="booking-quote">
            <span><small>ROUTE DISTANCE</small><strong>{estimate ? `${estimate.distanceKm.toFixed(1)} km` : "Add your addresses"}</strong></span>
            <span><small>ESTIMATED FARE</small><strong>{estimate ? `₹${estimate.fare.toLocaleString("en-IN")}` : "—"}</strong></span>
            {estimate?.duration && <span><small>ESTIMATED TIME</small><strong>{estimate.duration}</strong></span>}
          </div>
          {estimate && <span className={`estimate-mode ${estimate.provider === "LOCAL_DEMO" ? "is-demo" : "is-live"}`}>
            {estimate.provider === "LOCAL_DEMO" ? "SAMPLE ROUTE · MAPS NOT CONFIGURED" : "GOOGLE MAPS ROUTE"}
          </span>}
          <button className="button button-quiet estimate-button" type="button" disabled={busy !== null || pickup.trim().length < 3 || destination.trim().length < 3} onClick={() => void calculateEstimate()}>
            {busy === "estimate" ? "Calculating…" : estimate ? "Refresh estimate" : "Calculate route and fare"}
          </button>
          <div className="booking-note"><strong>Nothing is booked yet.</strong><span>Your delivery is created only when you confirm the request.</span></div>
        </aside>
      </form>
    </main>
  );
}
