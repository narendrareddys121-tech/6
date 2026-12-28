export const scheduledJobs = [
  {
    name: "expire-stale-searches",
    schedule: "*/5 * * * *",
    action: "Move stale PENDING bookings to SEARCHING and append status history."
  },
  {
    name: "partner-payout-summary",
    schedule: "0 1 * * *",
    action: "Aggregate delivered bookings and create partner earnings summaries."
  },
  {
    name: "token-and-chat-cleanup",
    schedule: "0 3 * * *",
    action: "Revoke expired refresh tokens and remove old transient chat state."
  }
];
