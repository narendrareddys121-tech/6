import mongoose from "mongoose";
import { PersistedChatMessage } from "../models/mongo.js";
import { isPostgresConfigured, prisma } from "./database.js";

type ScheduledTask = {
  name: string;
  schedule: string;
  run: () => Promise<void>;
};

const scheduledTasks: ScheduledTask[] = [
  {
    name: "expire-refresh-tokens",
    schedule: "*/5 * * * *",
    run: async () => {
      if (!isPostgresConfigured()) return;
      const result = await prisma.refreshToken.deleteMany({ where: { expiresAt: { lt: new Date() } } });
      console.info(`Scheduled job expire-refresh-tokens deleted ${result.count} expired tokens.`);
    }
  },
  {
    name: "purge-old-chat-messages",
    schedule: "0 3 * * *",
    run: async () => {
      if (mongoose.connection.readyState !== 1) return;
      const cutoff = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
      const result = await PersistedChatMessage.deleteMany({ createdAt: { $lt: cutoff } });
      console.info(`Scheduled job purge-old-chat-messages deleted ${result.deletedCount} old messages.`);
    }
  }
];

function matchesCronField(field: string, value: number) {
  if (field === "*") return true;
  const interval = /^\*\/([1-9]\d*)$/.exec(field);
  if (interval) return value % Number(interval[1]) === 0;
  return /^\d+$/.test(field) && Number(field) === value;
}

export function matchesCronSchedule(schedule: string, date: Date) {
  const fields = schedule.trim().split(/\s+/);
  if (fields.length !== 5) throw new Error(`Invalid cron schedule: ${schedule}`);
  return matchesCronField(fields[0], date.getMinutes()) &&
    matchesCronField(fields[1], date.getHours()) &&
    matchesCronField(fields[2], date.getDate()) &&
    matchesCronField(fields[3], date.getMonth() + 1) &&
    matchesCronField(fields[4], date.getDay());
}

export function startScheduledJobs() {
  let lastMinute = "";
  const running = new Set<string>();
  const timer = setInterval(() => {
    const now = new Date();
    const minute = `${now.getFullYear()}-${now.getMonth()}-${now.getDate()}-${now.getHours()}-${now.getMinutes()}`;
    if (minute === lastMinute) return;
    lastMinute = minute;
    for (const task of scheduledTasks) {
      if (!matchesCronSchedule(task.schedule, now) || running.has(task.name)) continue;
      running.add(task.name);
      void task.run()
        .catch((error: unknown) => console.error(`Scheduled job ${task.name} failed:`, error))
        .finally(() => running.delete(task.name));
    }
  }, 1000);
  timer.unref();
  return () => clearInterval(timer);
}
