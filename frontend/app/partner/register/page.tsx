"use client";

import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, saveSession } from "../../../services/api";

export default function PartnerRegistrationPage() {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const data = new FormData(formElement);
    setPending(true);
    setMessage("");
    try {
      const response = await apiFetch("/partners/register", {
        method: "POST",
        body: JSON.stringify({
          name: data.get("name"),
          email: data.get("email"),
          password: data.get("password"),
          vehicleType: data.get("vehicle")
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error?.message || "Partner registration failed");
      saveSession(result);
      const document = data.get("document");
      if (document instanceof File && document.size > 0) {
        const upload = new FormData();
        upload.append("document", document);
        upload.append("type", "IDENTITY");
        const uploadResponse = await apiFetch("/partners/documents", { method: "POST", body: upload });
        const uploadResult = await uploadResponse.json();
        if (!uploadResponse.ok) throw new Error(uploadResult.error?.message || "Partner registered, but document upload failed");
      }
      router.push("/partner");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Partner registration failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <main className="auth-layout">
      <aside className="auth-aside">
        <span className="eyebrow">DELIVER WITH PICKUP</span>
        <h1>Make every trip count.</h1>
        <p>Join a local network built around reliable service, clear requests, and work that fits your day.</p>
        <div className="auth-note"><span className="status-dot" /> Partner applications are reviewed before activation.</div>
      </aside>
      <section className="auth-panel">
        <span className="eyebrow">PARTNER APPLICATION</span>
        <h2>Let’s get started.</h2>
        <p>Tell us a little about you and your vehicle.</p>
        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="partner-name">Full name</label>
          <input id="partner-name" name="name" placeholder="Your name" autoComplete="name" minLength={2} required />
          <label htmlFor="partner-email">Email address</label>
          <input id="partner-email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
          <label htmlFor="partner-password">Password</label>
          <input id="partner-password" name="password" type="password" minLength={12} placeholder="At least 12 characters" autoComplete="new-password" required />
          <label htmlFor="partner-vehicle">Primary vehicle</label>
          <select id="partner-vehicle" name="vehicle" defaultValue="SCOOTER"><option value="SCOOTER">Scooter</option><option value="BIKE">Bike</option><option value="CAR">Car</option><option value="VAN">Van</option></select>
          <label htmlFor="partner-document">Identity document <span className="optional-label">Optional</span></label>
          <input id="partner-document" name="document" type="file" accept="image/jpeg,image/png,image/webp,application/pdf" />
          <small className="field-hint">JPEG, PNG, WebP or PDF · maximum 5 MB</small>
          {message && <p className="form-message" role="alert">{message}</p>}
          <button className="button auth-submit" disabled={pending}>{pending ? "Submitting application…" : "Submit application"} <span aria-hidden="true">→</span></button>
        </form>
        <p className="auth-switch">Sending as a customer? <Link href="/register">Create a customer account</Link></p>
      </section>
    </main>
  );
}
