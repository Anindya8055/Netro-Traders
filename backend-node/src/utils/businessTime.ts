/**
 * The shop's business timezone. Every "day" the system reports on — today's
 * sales, a daily record, the date stamped on an invoice — means a day in this
 * zone, not a UTC day.
 *
 * This matters because the shop is six hours ahead of UTC: without it, anything
 * sold after 18:00 local falls into the next UTC day, and a report asking for
 * "today" answers with a window that is six hours out of step with the shop's
 * actual trading day.
 */
export const BUSINESS_TIMEZONE = "Asia/Dhaka";

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIMEZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

export interface BusinessParts {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
}

/** The wall-clock reading in the business timezone for a given instant. */
export function businessParts(date: Date): BusinessParts {
  const out: Record<string, number> = {};
  for (const p of partsFormatter.formatToParts(date)) {
    if (p.type !== "literal") out[p.type] = Number(p.value);
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour,
    minute: out.minute,
    second: out.second,
  };
}

/** How far the business timezone sits ahead of UTC at a given instant. */
function offsetMs(date: Date): number {
  const p = businessParts(date);
  const asIfUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  // Drop sub-second precision on both sides so the difference is a clean offset.
  return asIfUtc - Math.floor(date.getTime() / 1000) * 1000;
}

/** The instant at which the given business-local wall-clock time occurs. */
export function businessTimeToInstant(
  year: number,
  month: number, // 1-12
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0
): Date {
  const naive = Date.UTC(year, month - 1, day, hour, minute, second, ms);
  // Asia/Dhaka has no daylight saving, so a single correction is exact here.
  // Probing the offset (rather than hardcoding +6) keeps this honest if the
  // constant above is ever pointed at a zone that does observe DST.
  return new Date(naive - offsetMs(new Date(naive)));
}

/** First instant of the business day containing `date`. */
export function startOfBusinessDay(date: Date): Date {
  const p = businessParts(date);
  return businessTimeToInstant(p.year, p.month, p.day);
}

/** Last instant of the business day containing `date`. */
export function endOfBusinessDay(date: Date): Date {
  const p = businessParts(date);
  return businessTimeToInstant(p.year, p.month, p.day, 23, 59, 59, 999);
}

/** Parses a `YYYY-MM-DD` string as a business day, returning its bounds. */
export function parseBusinessDay(value: string): { start: Date; end: Date } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d] = m;
  const year = Number(y);
  const month = Number(mo);
  const day = Number(d);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const start = businessTimeToInstant(year, month, day);
  // Round-trip guard so "2026-02-31" is rejected rather than rolling into March.
  const back = businessParts(start);
  if (back.year !== year || back.month !== month || back.day !== day) return null;
  return { start, end: businessTimeToInstant(year, month, day, 23, 59, 59, 999) };
}

/** `YYYY-MM-DD` for the business day containing `date`. */
export function businessDateString(date: Date): string {
  const p = businessParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}

/** Human-readable timestamp in business local time, for documents and PDFs. */
export function formatBusinessDateTime(date: Date): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: BUSINESS_TIMEZONE,
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(date);
}

export type BusinessPeriod = "today" | "week" | "month" | "year";

/**
 * Inclusive bounds of a named period, anchored to the business day.
 * Weeks start Monday, matching how the shop reads a trading week.
 */
export function resolveBusinessPeriod(period: BusinessPeriod, now = new Date()): [Date, Date] {
  const p = businessParts(now);
  const end = businessTimeToInstant(p.year, p.month, p.day, 23, 59, 59, 999);

  switch (period) {
    case "week": {
      // Weekday of the business-local date. Treat the local Y/M/D as a UTC date
      // purely to read its day-of-week — using the real instant would return the
      // previous day's weekday, since local midnight is still the day before in UTC.
      // Sunday reads as 0 but closes the week that began the previous Monday.
      const dow = new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay();
      const backToMonday = dow === 0 ? 6 : dow - 1;
      return [businessTimeToInstant(p.year, p.month, p.day - backToMonday), end];
    }
    case "month":
      return [businessTimeToInstant(p.year, p.month, 1), end];
    case "year":
      return [businessTimeToInstant(p.year, 1, 1), end];
    case "today":
    default:
      return [businessTimeToInstant(p.year, p.month, p.day), end];
  }
}
