"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

type Partner = {
  id: string;
  verified: boolean;
  available: boolean;
  user?: { name: string };
  name?: string;
  vehicleType?: string;
  vehicle?: string;
  distanceKm?: number;
  rating?: number;
};

export default function PartnersPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [mode, setMode] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadPartners = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await apiFetch("/partners/available?area=Bengaluru");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Could not load available partners");
      setPartners(data.partners);
      setMode(data.mode);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load available partners");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void loadPartners(); }, [loadPartners]);

  return (
    <main className="lab">
      <span className="eyebrow">LOCAL DELIVERY NETWORK</span>
      <h1>Available delivery partners</h1>
      <p>Partners accept requests based on their availability. Create a booking to get your delivery moving.</p>
      {mode === "LOCAL_DEMO" && <div className="demo-banner">DEMO DATA · These sample partners are illustrative and cannot accept a delivery.</div>}
      {loading && <p role="status">Finding available partners…</p>}
      {error && <div className="result" role="alert">{error} <button type="button" onClick={() => void loadPartners()}>Try again</button></div>}
      {!loading && !error && partners.length === 0 && (
        <div className="lab-card empty-state"><span className="empty-icon" aria-hidden="true">⌁</span><h3>No partners are online right now</h3><p>Try again soon. Your booking request can still be created while the network is quiet.</p><Link className="button" href="/booking">Create a delivery</Link></div>
      )}
      {!loading && !error && partners.length > 0 && (
        <div className="lab-grid">
          {partners.map((partner) => (
            <article className="lab-card partner-card" key={partner.id}>
              <span className="partner-avatar" aria-hidden="true">{(partner.user?.name || partner.name || "P").slice(0, 1).toUpperCase()}</span>
              <span className="partner-availability"><i /> Available</span>
              <h3>{partner.user?.name || partner.name || "Verified local partner"}</h3>
              <p>{(partner.vehicleType || partner.vehicle || "Delivery vehicle").replace(/_/g, " ")}{typeof partner.distanceKm === "number" ? ` · ${partner.distanceKm.toFixed(1)} km away` : ""}</p>
              {typeof partner.rating === "number" && <p className="partner-rating">★ {partner.rating.toFixed(1)} <span>·</span> Sample rating</p>}
              <Link className="button button-quiet partner-action" href="/booking">Create a delivery request <span aria-hidden="true">→</span></Link>
            </article>
          ))}
        </div>
      )}
    </main>
  );
}
