/**
 * Frontend mirror of the backend's `businessTime` helper. Every "day" the app
 * reports on is a day in the shop's timezone, not in the browser's — otherwise
 * a user travelling, or simply on a machine set to another zone, sees trend
 * baselines drawn from windows the server never used.
 */
export const BUSINESS_TIMEZONE = "Asia/Dhaka"

const partsFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: BUSINESS_TIMEZONE,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
})

export interface BusinessParts {
  year: number
  month: number // 1-12
  day: number
  hour: number
  minute: number
  second: number
}

/** The wall-clock reading in the business timezone for a given instant. */
export function businessParts(date: Date): BusinessParts {
  const out: Record<string, number> = {}
  for (const p of partsFormatter.formatToParts(date)) {
    if (p.type !== "literal") out[p.type] = Number(p.value)
  }
  return {
    year: out.year,
    month: out.month,
    day: out.day,
    hour: out.hour,
    minute: out.minute,
    second: out.second,
  }
}

/** How far the business timezone sits ahead of UTC at a given instant. */
function offsetMs(date: Date): number {
  const p = businessParts(date)
  const asIfUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  // Drop sub-second precision on both sides so the difference is a clean offset.
  return asIfUtc - Math.floor(date.getTime() / 1000) * 1000
}

/** The instant at which the given business-local wall-clock time occurs. */
export function businessTimeToInstant(
  year: number,
  month: number, // 1-12
  day: number,
  hour = 0,
  minute = 0,
  second = 0,
  ms = 0,
): Date {
  const naive = Date.UTC(year, month - 1, day, hour, minute, second, ms)
  // Asia/Dhaka has no daylight saving, so a single correction is exact here.
  // Probing the offset rather than hardcoding +6 keeps this honest if the
  // constant above is ever pointed at a zone that does observe DST.
  return new Date(naive - offsetMs(new Date(naive)))
}

/** First instant of the business day containing `date`. */
export function startOfBusinessDay(date: Date): Date {
  const p = businessParts(date)
  return businessTimeToInstant(p.year, p.month, p.day)
}

/** Last instant of the business day containing `date`. */
export function endOfBusinessDay(date: Date): Date {
  const p = businessParts(date)
  return businessTimeToInstant(p.year, p.month, p.day, 23, 59, 59, 999)
}

/** `YYYY-MM-DD` for the business day containing `date`. */
export function businessDateString(date: Date): string {
  const p = businessParts(date)
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`
}

/**
 * Day-of-week (0 = Sunday) of a business-local calendar date. The Y/M/D is fed
 * through `Date.UTC` purely to read its weekday: asking the real instant would
 * answer with the previous day, since business-local midnight is still the day
 * before in UTC.
 */
export function businessDayOfWeek(year: number, month: number, day: number): number {
  return new Date(Date.UTC(year, month - 1, day)).getUTCDay()
}

/**
 * `YYYY-MM-DD` for a business-local calendar date, normalising out-of-range
 * day/month values the same way `Date.UTC` does (e.g. day 0 → last of previous
 * month), which is what lets callers do plain arithmetic on the parts.
 */
export function businessDateStringFromParts(year: number, month: number, day: number): string {
  const d = new Date(Date.UTC(year, month - 1, day))
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0")
  const dd = String(d.getUTCDate()).padStart(2, "0")
  return `${d.getUTCFullYear()}-${mm}-${dd}`
}

/** Parses a `YYYY-MM-DD` string into its calendar parts, or null if malformed. */
export function parseBusinessDateString(
  value: string,
): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim())
  if (!m) return null
  const year = Number(m[1])
  const month = Number(m[2])
  const day = Number(m[3])
  if (month < 1 || month > 12 || day < 1 || day > 31) return null
  return { year, month, day }
}

/** Whole days between two business-local calendar dates (b - a). */
export function businessDaysBetween(
  a: { year: number; month: number; day: number },
  b: { year: number; month: number; day: number },
): number {
  const from = Date.UTC(a.year, a.month - 1, a.day)
  const to = Date.UTC(b.year, b.month - 1, b.day)
  return Math.round((to - from) / 86_400_000)
}
