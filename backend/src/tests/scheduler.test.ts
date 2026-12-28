import { describe, expect, it } from "vitest";
import { matchesCronSchedule } from "../services/scheduler.js";

describe("Scheduled job cron matching", () => {
  it("matches interval and daily schedules at minute precision", () => {
    expect(matchesCronSchedule("*/5 * * * *", new Date("2026-12-28T13:15:00"))).toBe(true);
    expect(matchesCronSchedule("*/5 * * * *", new Date("2026-12-28T13:16:00"))).toBe(false);
    expect(matchesCronSchedule("0 3 * * *", new Date("2026-12-28T03:00:00"))).toBe(true);
  });

  it("rejects malformed cron expressions instead of silently skipping jobs", () => {
    expect(() => matchesCronSchedule("0 3 * *", new Date())).toThrow("Invalid cron schedule");
  });
});
