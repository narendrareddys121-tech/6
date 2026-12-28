"use client";

import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "../../services/api";

type NotificationItem = { _id?: string; id?: string; title: string; body: string; read: boolean; createdAt: string };

export default function NotificationsPage() {
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [message, setMessage] = useState("Loading notifications…");
  const load = useCallback(async () => {
    try {
      const response = await apiFetch("/notifications");
      const data = await response.json();
      if (!response.ok) throw new Error(data.error?.message || "Unable to load notifications");
      setNotifications(data.notifications);
      setMessage("");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Unable to load notifications"); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function markRead(item: NotificationItem) {
    const id = item._id || item.id;
    if (!id) return;
    const response = await apiFetch(`/notifications/${encodeURIComponent(id)}/read`, { method: "PATCH" });
    const data = await response.json();
    if (!response.ok) setMessage(data.error?.message || "Could not update notification");
    else await load();
  }

  return (
    <main className="lab">
      <span className="eyebrow">NOTIFICATIONS</span><h1>Updates</h1>
      {message && <div role="status">{message}</div>}
      {!message && notifications.length === 0 && <div className="lab-card"><h3>No notifications</h3><p>Booking and payment updates will appear here.</p></div>}
      <div className="lab-grid">{notifications.map((item) => <article className="lab-card" key={item._id || item.id}>
        <h3>{item.title}</h3><p>{item.body}</p><small>{new Date(item.createdAt).toLocaleString()} · {item.read ? "Read" : "Unread"}</small>
        {!item.read && <button onClick={() => void markRead(item)}>Mark read</button>}
      </article>)}</div>
    </main>
  );
}
