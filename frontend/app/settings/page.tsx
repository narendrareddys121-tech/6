"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

type Preferences = {
  bookingNotifications: boolean;
  paymentNotifications: boolean;
  marketingMessages: boolean;
};

const defaultPreferences: Preferences = {
  bookingNotifications: true,
  paymentNotifications: true,
  marketingMessages: false
};

export default function SettingsPage() {
  const [preferences, setPreferences] = useState(defaultPreferences);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    apiFetch("/users/me/preferences")
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || "Could not load preferences");
        if (active) setPreferences(data.preferences);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Could not load preferences");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage("");
    setError("");
    try {
      const response = await apiFetch("/users/me/preferences", {
        method: "PUT",
        body: JSON.stringify(preferences)
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not save preferences");
      setPreferences(data.preferences);
      setMessage(data.mode === "IN_MEMORY_DEMO"
        ? "Saved for this server session. Connect PostgreSQL to keep preferences persistently."
        : "Your notification preferences are saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save preferences");
    } finally {
      setSaving(false);
    }
  }

  function updatePreference(name: keyof Preferences) {
    setPreferences((current) => ({ ...current, [name]: !current[name] }));
  }

  return (
    <main className="lab">
      <span className="eyebrow">YOUR ACCOUNT</span>
      <h1>Notification preferences</h1>
      <p>Choose the updates you would like to receive about your deliveries.</p>
      <form className="settings-form" onSubmit={save}>
        {([
          ["bookingNotifications", "Delivery updates", "Pickup, partner assignment, and delivery status."],
          ["paymentNotifications", "Payment updates", "Receipts and payment status for your bookings."],
          ["marketingMessages", "Product news", "Occasional feature updates and service announcements."]
        ] as const).map(([name, title, description]) => (
          <label className="settings-option" key={name}>
            <span><strong>{title}</strong><small>{description}</small></span>
            <input type="checkbox" checked={preferences[name]} onChange={() => updatePreference(name)} disabled={loading || saving} />
          </label>
        ))}
        {loading && <p role="status">Loading your preferences…</p>}
        {error && <div className="result" role="alert">{error}</div>}
        {message && <div className="result" role="status">{message}</div>}
        <button className="button" type="submit" disabled={loading || saving}>{saving ? "Saving…" : "Save preferences"} <span aria-hidden="true">→</span></button>
      </form>
    </main>
  );
}
