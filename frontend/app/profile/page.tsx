"use client";

import { FormEvent, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

export default function ProfilePage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("Loading profile…");
  useEffect(() => {
    apiFetch("/users/me").then(async (response) => {
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Unable to load profile");
      setName(data.user.name);
      setEmail(data.user.email);
      setMessage("");
    }).catch((error: Error) => setMessage(error.message));
  }, []);

  async function save(event: FormEvent) {
    event.preventDefault();
    const response = await apiFetch("/users/me", { method: "PATCH", body: JSON.stringify({ name }) });
    const data = await response.json();
    setMessage(response.ok ? "Profile saved." : data.error?.message || "Could not save profile");
  }

  return (
    <main className="lab">
      <span className="eyebrow">PROFILE</span><h1>Account settings</h1>
      <form className="lab-card" onSubmit={save} style={{ maxWidth: 500, display: "grid", gap: 12 }}>
        <input name="name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Full name" required minLength={2} />
        <input name="email" type="email" value={email} readOnly aria-label="Email address" />
        <button className="button">Save profile</button>
        <div role="status">{message}</div>
      </form>
    </main>
  );
}
