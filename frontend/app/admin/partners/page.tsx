"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../../services/api";
import AdminNav from "../AdminNav";

type Partner = { id: string; userId?: string; verified?: boolean; available?: boolean; user?: { id: string; name: string; email: string } };
export default function PartnerManagementPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [message, setMessage] = useState("Loading delivery partners…");
  const load = useCallback(async () => {
    try {
      const response = await apiFetch("/admin/users?role=PARTNER");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Admin authentication required");
      const profiles = await Promise.all(data.users.map(async (user: Partner) => {
        const detailResponse = await apiFetch(`/admin/partners/${encodeURIComponent(user.id)}`);
        const detail = await detailResponse.json();
        return detailResponse.ok ? { ...user, ...detail.partner, user } : user;
      }));
      setPartners(profiles);
      setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not load partners"); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  async function approve(userId: string) {
    const response = await apiFetch(`/admin/partners/${encodeURIComponent(userId)}/approve`, { method: "POST" });
    const data = await response.json();
    if (!response.ok) setMessage(data.error?.message || "Approval failed");
    else await load();
  }
  return <main className="lab"><span className="eyebrow">ADMIN · PARTNERS</span><h1>Partner verification</h1><AdminNav />{message && <div role="status">{message}</div>}{partners.length > 0 && <div className="lab-grid">{partners.map((partner) => <article className="lab-card" key={partner.id}><h3>{partner.user?.name || partner.userId}</h3><p>{partner.user?.email}</p><p>{partner.verified ? "Verified" : "Pending verification"}</p>{!partner.verified && partner.userId && <button className="button" onClick={() => void approve(partner.userId!)}>Approve partner</button>}</article>)}</div>}</main>;
}
