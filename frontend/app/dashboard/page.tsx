import Link from "next/link";

export default function CustomerDashboard() {
  return (
    <main className="lab">
      <span className="eyebrow">CUSTOMER DASHBOARD</span>
      <h1>Good morning</h1>
      <div className="lab-grid">
        <article className="lab-card"><h3>New delivery</h3><p>Book a pickup across Bengaluru.</p><Link className="button" href="/booking">Create booking</Link></article>
        <article className="lab-card"><h3>Track delivery</h3><p>Follow the assigned partner live.</p><Link className="button" href="/tracking">Open tracking</Link></article>
        <article className="lab-card"><h3>AI assistant</h3><p>Prepare a route and booking with confirmation.</p><Link className="button" href="/assistant">Chat now</Link></article>
      </div>
    </main>
  );
}
