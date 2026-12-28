"use client";

import { FormEvent, useState } from "react";
import { apiFetch } from "../../services/api";

export default function AssistantPage() {
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("Tell me about a parcel pickup.");
  const [pendingBooking, setPendingBooking] = useState<{
    pickup: string;
    destination: string;
    parcelType: "DOCUMENT" | "PACKAGE" | "FOOD" | "FRAGILE" | "OTHER";
    weightKg: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  async function sendChat(confirmedBooking?: typeof pendingBooking) {
    setLoading(true);
    try {
      const response = await apiFetch("/ai/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message, confirmed: Boolean(confirmedBooking), confirmedBooking: confirmedBooking || undefined })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Assistant request failed");
      setReply(data.reply || "No response");
      if (data.booking) {
        setPendingBooking(null);
      } else {
        const details = data.structured;
        const pickup = details?.pickupLocation || details?.pickup;
        const destination = details?.destination;
        const parcelType = details?.parcelType;
        const weightKg = details?.weightKg;
        setPendingBooking(
          pickup && destination && parcelType && typeof weightKg === "number"
            ? { pickup, destination, parcelType, weightKg }
            : null
        );
      }
    } catch (error) {
      setReply(error instanceof Error ? error.message : "Assistant request failed");
    } finally {
      setLoading(false);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setPendingBooking(null);
    await sendChat();
  }
  return (
    <main className="lab">
      <span className="eyebrow">PICKUP AI</span><h1>Booking assistant</h1>
      <form className="lab-card" onSubmit={submit} style={{maxWidth:700,display:"grid",gap:12}}>
        <textarea value={message} onChange={(event) => { setMessage(event.target.value); setPendingBooking(null); }} placeholder="I want to send a parcel from Koramangala to Whitefield." required />
        <button className="button" disabled={loading}>{loading ? "Sending…" : "Send"}</button>
        <div className="result" role="status">{reply}</div>
        {pendingBooking && <section className="result" aria-label="Booking details for confirmation">
          <strong>Confirm these exact details to create a booking</strong>
          <p>{pendingBooking.pickup} → {pendingBooking.destination}</p>
          <p>{pendingBooking.parcelType}, {pendingBooking.weightKg} kg</p>
          <button className="button" type="button" disabled={loading} onClick={() => void sendChat(pendingBooking)}>
            {loading ? "Creating…" : "Confirm and create booking"}
          </button>
        </section>}
      </form>
    </main>
  );
}
