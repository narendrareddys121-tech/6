import React from "react";

export const dynamic = "force-dynamic";

type IntegrationStatuses = Record<string, string>;

export default async function StatusPage() {
  const renderedAt = new Date().toISOString();
  let apiStatus = "Checking";
  let integrations: IntegrationStatuses | null = null;
  try {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1";
    const [healthResponse, integrationResponse] = await Promise.all([
      fetch(`${apiBase}/health`, { cache: "no-store" }),
      fetch(`${apiBase}/system/integrations`, { cache: "no-store" })
    ]);
    apiStatus = healthResponse.ok ? "Healthy" : "Degraded";
    if (integrationResponse.ok) integrations = await integrationResponse.json() as IntegrationStatuses;
  } catch {
    apiStatus = "Unavailable";
  }
  const statusLabel = (value: string) => {
    if (["CONNECTED", "CREDENTIALS_PRESENT"].includes(value)) return "Configured";
    if (["UNAVAILABLE", "NOT_CONFIGURED", "SANDBOX", "DEMO", "IN_MEMORY_DEMO"].includes(value)) return value.replace(/_/g, " ").toLowerCase();
    return value;
  };
  return (
    <main className="lab">
      <span className="eyebrow">LIVE PLATFORM SNAPSHOT</span>
      <h1>System status</h1>
      <p>Server-rendered health and integration configuration, checked on each request.</p>
      <p>Rendered by the server at <time dateTime={renderedAt}>{renderedAt}</time>.</p>
      <div className="lab-grid status-grid">
        <article className="lab-card"><span className="eyebrow">API</span><h3>Application server</h3><span className={`status-pill ${apiStatus === "Healthy" ? "is-ready" : "is-warning"}`}><i />{apiStatus}</span></article>
        {integrations && Object.entries(integrations).map(([name, value]) => (
          <article className="lab-card" key={name}>
            <span className="eyebrow">INTEGRATION</span>
            <h3>{name.replace(/([A-Z])/g, " $1").replace(/^./, (letter) => letter.toUpperCase())}</h3>
            <span className={`status-pill ${["CONNECTED", "CREDENTIALS_PRESENT"].includes(value) ? "is-ready" : "is-warning"}`}><i />{statusLabel(value)}</span>
          </article>
        ))}
        {!integrations && <article className="lab-card"><span className="eyebrow">INTEGRATIONS</span><h3>Configuration unavailable</h3><p>Could not retrieve integration status from the API.</p></article>}
      </div>
      <p className="status-disclaimer">“Configured” indicates credentials or a connection are present; it does not guarantee external provider health. Demo and sandbox modes are labeled explicitly.</p>
    </main>
  );
}
