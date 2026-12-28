"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, saveSession } from "../../services/api";

export default function RegisterPage() {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    try {
      const response = await apiFetch("/auth/register", { method: "POST", body: JSON.stringify({ name: form.get("name"), email: form.get("email"), password: form.get("password") }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Registration failed");
      saveSession(data);
      router.push("/dashboard");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Registration failed");
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="auth-layout">
      <aside className="auth-aside">
        <span className="eyebrow">WELCOME TO PICKUP</span>
        <h1>A little more ease in every delivery.</h1>
        <p>One account for the pickups, drop-offs, and small moments that keep your day moving.</p>
        <div className="auth-note"><span className="status-dot" /> Clear updates. Thoughtful delivery.</div>
      </aside>
      <section className="auth-panel">
        <span className="eyebrow">CREATE YOUR ACCOUNT</span>
        <h2>Let’s get you moving.</h2>
        <p>Start with the basics. You can update your profile anytime.</p>
        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="register-name">Full name</label>
          <input id="register-name" name="name" placeholder="Your name" autoComplete="name" minLength={2} required />
          <label htmlFor="register-email">Email address</label>
          <input id="register-email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
          <label htmlFor="register-password">Password</label>
          <input id="register-password" name="password" type="password" placeholder="At least 12 characters" autoComplete="new-password" minLength={12} required />
          <small className="field-hint">Use at least 12 characters to keep your account secure.</small>
          {message && <p className="form-message" role="alert">{message}</p>}
          <button className="button auth-submit" disabled={pending}>{pending ? "Creating your account…" : "Create account"} <span aria-hidden="true">→</span></button>
        </form>
        <p className="auth-switch">Already have an account? <Link href="/login">Sign in</Link></p>
        <Link className="partner-link" href="/partner/register">Deliver with PICKUP <span aria-hidden="true">↗</span></Link>
      </section>
    </main>
  );
}
