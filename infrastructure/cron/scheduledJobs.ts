export const scheduledJobs = [
  {
    name: "expire-refresh-tokens",
    schedule: "*/5 * * * *",
    action: "Delete expired PostgreSQL refresh-token records."
  },
  {
    name: "purge-old-chat-messages",
    schedule: "0 3 * * *",
    action: "Delete MongoDB chat messages older than 90 days."
  }
];
