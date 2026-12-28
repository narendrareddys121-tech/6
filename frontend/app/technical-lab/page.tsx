"use client";

import { useEffect, useState } from "react";

const demonstrations = [
  ["Closures", "JavaScript", "Run a closure-backed counter and inspect its retained state."],
  ["Event loop", "JavaScript", "Run synchronous work, a promise microtask, and a timer."],
  ["Hoisting", "JavaScript", "Call a function declaration before its source position."],
  ["REST and validation", "Backend", "POST /api/v1/bookings validates pickup, destination, weight and parcel type."],
  ["HTTP statuses", "Backend", "200 success · 201 created · 400 validation · 401 auth · 403 role · 404 missing"],
  ["Prisma relations", "PostgreSQL", "Booking customerId and partnerId are foreign-key relationships."],
  ["MongoDB models", "MongoDB", "Chat messages and notifications use Mongoose when MongoDB is connected."],
  ["Redis caching", "Caching", "Fare estimates use Redis when connected; other cache keys are not implemented."],
  ["WebSocket tracking", "Realtime", "Socket.IO rooms are authenticated; location points are explicitly simulated."],
  ["JWT and hashing", "Security", "15-minute access tokens and bcrypt password hashes."],
  ["Rate limiting", "Security", "Redis-backed 100 requests per minute; falls back to process-local limiting."],
  ["Payment sandbox", "Integration", "Create a payment order only after server configuration; sandbox mode is explicit."]
];

export default function TechnicalLab() {
  const [active, setActive] = useState("");
  const [result, setResult] = useState("Choose a demonstration.");
  const [tick, setTick] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 1000);
    return () => window.clearInterval(timer);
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
      setResult(hoistedGreeting());
      return;
    }
    setResult(demonstrations.find(([name]) => name === title)?.[2] || "No demo result");
  }

  function hoistedGreeting() {
    return "This function declaration was called before its definition in the component.";
  }

  return (
    <main className="lab">
      <span className="eyebrow">ASSESSOR DEMONSTRATION CENTER</span>
      <h1>Technical Lab</h1>
      <p>Local useEffect timer: {tick}s · Active: {active || "none"}</p>
      <div className="lab-grid">
        {demonstrations.map(([title, category, description]) => (
          <article className="lab-card" key={title}>
            <span className="eyebrow">{category}</span>
            <h3>{title}</h3>
            <p>{description}</p>
            <button onClick={() => void run(title)}>Run example</button>
            {active === title && <div className="result">{result}</div>}
          </article>
        ))}
      </div>
    </main>
  );
}
