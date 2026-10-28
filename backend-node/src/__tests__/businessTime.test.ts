import { resolveBusinessPeriod, businessDateString, parseBusinessDay, formatBusinessDateTime } from "../utils/businessTime";

// No DB needed — these are pure functions. Times are picked deliberately to
// straddle the UTC/Asia-Dhaka (+6h) boundary, which is exactly where the
// original bug lived: "today" and "yesterday" collided for six hours a day.

describe("businessTime", () => {
  it("resolves the business day forward of the UTC date in the evening gap", () => {
    // 21:00 UTC on Aug 24 is 03:00 on Aug 25 in Dhaka.
    const instant = new Date("2026-08-24T21:00:00Z");
    expect(businessDateString(instant)).toBe("2026-08-25");
  });

  it("keeps 'today' and 'yesterday' distinct across the boundary hour", () => {
    // This is the headline bug: resolving "today" in UTC and the previous
    // period in local time made the two collide for part of the day.
    const earlyMorningDhaka = new Date("2026-08-24T21:00:00Z"); // 03:00 Dhaka, Aug 25
    const [todayStart] = resolveBusinessPeriod("today", earlyMorningDhaka);
    const yesterday = new Date(todayStart.getTime() - 1); // last millisecond of the prior business day
    expect(businessDateString(todayStart)).toBe("2026-08-25");
    expect(businessDateString(yesterday)).toBe("2026-08-24");
    expect(businessDateString(todayStart)).not.toBe(businessDateString(yesterday));
  });

  it("resolves a business week starting Monday", () => {
    // Wednesday 26 Aug 2026 -> week should start Monday 24 Aug.
    const wednesday = new Date("2026-08-26T10:00:00Z");
    const [weekStart] = resolveBusinessPeriod("week", wednesday);
    expect(businessDateString(weekStart)).toBe("2026-08-24");
  });

  it("resolves a business week starting Monday even from a Sunday", () => {
    // Sunday belongs to the week that began the previous Monday, not a new one.
    const sunday = new Date("2026-08-30T10:00:00Z");
    const [weekStart] = resolveBusinessPeriod("week", sunday);
    expect(businessDateString(weekStart)).toBe("2026-08-24");
  });

  it("resolves month and year starts", () => {
    const mid = new Date("2026-08-15T10:00:00Z");
    const [monthStart] = resolveBusinessPeriod("month", mid);
    expect(businessDateString(monthStart)).toBe("2026-08-01");
    const [yearStart] = resolveBusinessPeriod("year", mid);
    expect(businessDateString(yearStart)).toBe("2026-01-01");
  });

  it("parses a YYYY-MM-DD as the full business day, start to end", () => {
    const day = parseBusinessDay("2026-08-25");
    expect(day).not.toBeNull();
    expect(businessDateString(day!.start)).toBe("2026-08-25");
    expect(businessDateString(day!.end)).toBe("2026-08-25");
    expect(day!.end.getTime() - day!.start.getTime()).toBe(24 * 60 * 60 * 1000 - 1);
  });

  it("rejects a calendar date that doesn't exist", () => {
    expect(parseBusinessDay("2026-02-31")).toBeNull();
    expect(parseBusinessDay("not-a-date")).toBeNull();
  });

  it("formats a document timestamp in business local time, not UTC", () => {
    // 21:00 UTC on Aug 24 is 03:00 on Aug 25 in Dhaka — a PDF printed at this
    // instant must show Aug 25, not the UTC calendar date of Aug 24.
    const instant = new Date("2026-08-24T21:00:00Z");
    expect(formatBusinessDateTime(instant)).toContain("Aug 25, 2026");
  });
});
