"use client";
import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { apiFetch, saveSession } from "../../services/api";

export default function LoginPage() {
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    try {
      const response = await apiFetch("/auth/login", { method: "POST", body: JSON.stringify({ email: form.get("email"), password: form.get("password") }) });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Login failed");
      saveSession(data);
      router.push(data.user.role === "ADMIN" ? "/admin" : data.user.role === "PARTNER" ? "/partner" : "/dashboard");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Login failed");
    } finally {
      setPending(false);
    }
  }
  return (
    <main className="auth-layout">
      <aside className="auth-aside">
        <span className="eyebrow">YOUR DAY, IN MOTION</span>
        <h1>Good to have you back.</h1>
        <p>Your deliveries, updates, and trusted local partners are right where you left them.</p>
        <div className="auth-note"><span className="status-dot" /> A calmer way to get things moving.</div>
      </aside>
      <section className="auth-panel">
        <span className="eyebrow">ACCOUNT ACCESS</span>
        <h2>Welcome back</h2>
        <p>Sign in to pick up where you left off.</p>
        <form className="auth-form" onSubmit={submit}>
          <label htmlFor="login-email">Email address</label>
          <input id="login-email" name="email" type="email" placeholder="you@example.com" autoComplete="email" required />
          <label htmlFor="login-password">Password</label>
          <input id="login-password" name="password" type="password" placeholder="Your password" autoComplete="current-password" minLength={12} required />
          {message && <p className="form-message" role="alert">{message}</p>}
          <button className="button auth-submit" disabled={pending}>{pending ? "Signing you in…" : "Sign in"} <span aria-hidden="true">→</span></button>
        </form>
        <p className="auth-switch">New to PICKUP? <Link href="/register">Create an account</Link></p>
      </section>
    </main>
  );
}
