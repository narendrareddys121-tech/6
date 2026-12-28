"use client";
import { FormEvent, useState } from "react";

export default function FarePage() {
  const [fare, setFare] = useState<number | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch(`${process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1"}/fare/calculate`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ distanceKm: Number(form.get("distance")), weightKg: Number(form.get("weight")), parcelType: form.get("type") })
    });
    const data = await response.json();
    setFare(response.ok ? data.fare : null);
  }
  return <main className="lab"><span className="eyebrow">FARE CALCULATOR</span><h1>Estimate delivery price</h1><form className="lab-card" onSubmit={submit} style={{maxWidth:500,display:"grid",gap:12}}><input name="distance" type="number" min="0.1" step="0.1" placeholder="Distance (km)" required/><input name="weight" type="number" min="0.1" step="0.1" placeholder="Weight (kg)" required/><select name="type"><option>PACKAGE</option><option>DOCUMENT</option><option>FOOD</option><option>FRAGILE</option><option>OTHER</option></select><button className="button">Calculate</button>{fare !== null && <div className="result">Estimated fare: ₹{fare}</div>}</form></main>;
}
