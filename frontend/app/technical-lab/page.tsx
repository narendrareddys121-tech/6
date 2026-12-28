"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { apiFetch } from "../../services/api";

const demonstrations = [
  ["Closures", "JavaScript", "Run a closure-backed counter and inspect its retained state."],
  ["Event loop", "JavaScript", "Run synchronous work, a promise microtask, and a timer."],
  ["Hoisting", "JavaScript", "Call a function declaration before its source position."],
  ["Promises vs callbacks", "JavaScript", "Compare callback-style completion with Promise and async/await."],
  ["Embedding vs referencing relationships", "NoSQL (Mongo)", "Compare embedded snapshots with references to independently managed documents."],
  ["Input sanitization & injection awareness", "Auth & Security", "Normalize untrusted text and review the SQL/HTML context protections."],
  ["Responsive layout & styling competence", "Frontend", "Resize the viewport and inspect the responsive card layout."],
  ["Server-side rendering", "System & Integration", "Open the request-time status page rendered by a Next.js server component."],
  ["Git workflow", "Engineering Practices", "Review the branch, CI, test, commit, and merge workflow."],
  ["REST and validation", "Backend", "POST /api/v1/bookings validates pickup, destination, weight and parcel type."],
  ["HTTP statuses", "Backend", "200 success · 201 created · 400 validation · 401 auth · 403 role · 404 missing"],
  ["Prisma relations", "PostgreSQL", "Booking customerId and partnerId are foreign-key relationships."],
  ["MongoDB models", "MongoDB", "Chat messages and notifications use Mongoose when MongoDB is connected."],
  ["Redis caching", "Caching", "The fare-cache demo and shared rate-limit counters use Redis when available; local fallbacks are explicit."],
  ["WebSocket tracking", "Realtime", "Authenticated booking rooms support permission-based browser GPS; demo coordinates are labeled."],
  ["JWT and hashing", "Security", "15-minute access tokens and bcrypt password hashes."],
  ["Rate limiting", "Security", "Redis-backed 100 requests per minute; falls back to process-local limiting."],
  ["Payment sandbox", "Integration", "Create a payment order only after server configuration; sandbox mode is explicit."]
];

function demonstrateHoisting() {
  const message = hoistedMessage();
  function hoistedMessage() {
    return "Called the function declaration before its source position.";
  }
  return message;
}

export default function TechnicalLab() {
  const [active, setActive] = useState("");
  const [result, setResult] = useState("Choose a demonstration.");
  const [tick, setTick] = useState(0);
  const [viewportWidth, setViewportWidth] = useState(0);

  useEffect(() => {
    const updateViewport = () => setViewportWidth(window.innerWidth);
    updateViewport();
    window.addEventListener("resize", updateViewport);
    const timer = window.setInterval(() => setTick((value) => value + 1), 1000);
    return () => {
      window.removeEventListener("resize", updateViewport);
      window.clearInterval(timer);
    };
  }, []);

  async function run(title: string) {
    setActive(title);
    setResult("Running demonstration…");
    if (title === "Closures") {
      let count = 0;
      const increment = () => ++count;
      setResult(`Calls: ${increment()}, ${increment()}, ${increment()} · retained counter: ${count}`);
      return;
    }
    if (title === "Event loop") {
      const events = ["synchronous: start"];
      const microtask = Promise.resolve().then(() => events.push("microtask: Promise.then"));
      const macrotask = new Promise<void>((resolve) => {
        window.setTimeout(() => {
          events.push("macrotask: setTimeout");
          resolve();
        }, 0);
      });
      events.push("synchronous: end");
      await Promise.all([microtask, macrotask]);
      setResult(events.join(" → "));
      return;
    }
    if (title === "Hoisting") {
      setResult(demonstrateHoisting());
      return;
    }
    if (title === "Promises vs callbacks") {
      const callbackRead = (done: (value: string) => void) => {
        window.setTimeout(() => done("callback result"), 0);
      };
      const promiseRead = () => new Promise<string>((resolve) => {
        window.setTimeout(() => resolve("promise result"), 0);
      });
      const callbackResult = await new Promise<string>((resolve) => callbackRead(resolve));
      const promiseResult = await promiseRead();
      setResult(`Callback API: ${callbackResult} · Promise/await API: ${promiseResult}`);
      return;
    }
    if (title === "Embedding vs referencing relationships") {
      try {
        const response = await apiFetch("/technical-lab");
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || "Could not load relationship examples");
        setResult(JSON.stringify(data.relationshipPatterns, null, 2));
      } catch (error) {
        setResult(error instanceof Error ? error.message : "Could not load relationship examples");
      }
      return;
    }
    if (title === "Input sanitization & injection awareness") {
      try {
        const response = await apiFetch("/system/input-safety-demo");
        const data = await response.json();
        if (!response.ok) throw new Error(data.error?.message || "Could not load input safety example");
        setResult(`${data.inputPreview} → ${data.normalized} · ${data.sqlProtection} · ${data.htmlProtection}`);
      } catch (error) {
        setResult(error instanceof Error ? error.message : "Could not load input safety example");
      }
      return;
    }
    if (title === "Responsive layout & styling competence") {
      const columns = viewportWidth <= 720 ? 1 : viewportWidth <= 980 ? 2 : 3;
      setResult(`Current viewport: ${viewportWidth}px · Technical Lab cards: ${columns} column${columns === 1 ? "" : "s"} · Resize to see the layout adapt.`);
      return;
    }
    if (title === "Server-side rendering") {
      setResult("The System Status page is an async server component. Its no-store API requests and render timestamp are produced per request.");
      return;
    }
    if (title === "Git workflow") {
      setResult("Create a feature branch → implement and test → open a pull request → require CI checks → review and merge to main.");
      return;
    }
    setResult(demonstrations.find(([name]) => name === title)?.[2] || "No demo result");
  }

  return (
    <main className="lab">
      <span className="eyebrow">ASSESSOR DEMONSTRATION CENTER</span>
      <h1>Technical Lab</h1>
      <p>Local useEffect timer: {tick}s · Viewport: {viewportWidth || "measuring"}px · Active: {active || "none"}</p>
      <div className="lab-grid">
        {demonstrations.map(([title, category, description]) => (
          <article className="lab-card" key={title}>
            <span className="eyebrow">{category}</span>
            <h3>{title}</h3>
            <p>{description}</p>
            {title === "Server-side rendering" && <Link className="lab-demo-link" href="/status">Open server-rendered status →</Link>}
            <button onClick={() => void run(title)}>Run example</button>
            {active === title && <div className="result">{result}</div>}
          </article>
        ))}
      </div>
    </main>
  );
}
