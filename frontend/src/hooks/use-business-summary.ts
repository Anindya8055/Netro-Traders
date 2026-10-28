"use client"

import { useQuery } from "@tanstack/react-query"
import { api } from "@/lib/api"
import {
  businessDateStringFromParts,
  businessDayOfWeek,
  businessDaysBetween,
  businessParts,
  parseBusinessDateString,
} from "@/lib/business-time"
import type { DateRange, RecordsSummary } from "@/hooks/use-reports"

export type SummaryPeriod = "today" | "week" | "month" | "year" | "custom"

export const SUMMARY_PERIODS: { value: SummaryPeriod; label: string }[] = [
  { value: "today", label: "Today" },
  { value: "week", label: "This Week" },
  { value: "month", label: "This Month" },
  { value: "year", label: "This Year" },
  { value: "custom", label: "Custom" },
]

/** How each period should describe the figures it produces, e.g. "Today's Sales". */
export const PERIOD_PREFIX: Record<SummaryPeriod, string> = {
  today: "Today's",
  week: "This Week's",
  month: "This Month's",
  year: "This Year's",
  custom: "Period",
}

export const PERIOD_DELTA_LABEL: Record<SummaryPeriod, string> = {
  today: "vs yesterday",
  week: "vs last week",
  month: "vs last month",
  year: "vs last year",
  custom: "vs previous period",
}

/**
 * Resolve a preset into explicit dates, anchored to the shop's business day in
 * Asia/Dhaka rather than to the browser's local calendar. The server resolves
 * presets in that same zone, so a browser-local resolution here would hand the
 * hero cards a baseline drawn from a window the server never reported on.
 */
export function resolvePeriodRange(period: SummaryPeriod, custom: DateRange): Required<DateRange> {
  const p = businessParts(new Date())
  const today = businessDateStringFromParts(p.year, p.month, p.day)

  switch (period) {
    case "today":
      return { date_from: today, date_to: today }
    case "week": {
      // Monday-start week, matching how the shop reckons a trading week.
      const dow = businessDayOfWeek(p.year, p.month, p.day)
      const backToMonday = dow === 0 ? 6 : dow - 1
      return {
        date_from: businessDateStringFromParts(p.year, p.month, p.day - backToMonday),
        date_to: today,
      }
    }
    case "month":
      return { date_from: businessDateStringFromParts(p.year, p.month, 1), date_to: today }
    case "year":
      return { date_from: businessDateStringFromParts(p.year, 1, 1), date_to: today }
    case "custom":
      return {
        date_from: custom.date_from ?? today,
        date_to: custom.date_to ?? today,
      }
  }
}

/**
 * The equivalent window immediately before the selected one, for trend deltas.
 *
 * `week`, `month` and `year` all align to the *same day-of-period* one step
 * back — last Monday→last Wednesday, not the three days before this Monday —
 * so a part-period always compares against the matching part-period. Comparing
 * against the days immediately preceding the window would put a shop's quiet
 * weekend up against its busy midweek and show phantom growth every Monday.
 */
export function previousPeriodRange(period: SummaryPeriod, custom: DateRange): Required<DateRange> {
  const current = resolvePeriodRange(period, custom)
  const from = parseBusinessDateString(current.date_from)
  const to = parseBusinessDateString(current.date_to)
  if (!from || !to) return current

  const daysElapsed = businessDaysBetween(from, to)

  if (period === "month") {
    const prevFrom = { year: from.year, month: from.month - 1, day: 1 }
    // Day 0 of the following month is the last day of `prevFrom`'s month, so a
    // 31-day window never spills past the end of a shorter previous month.
    const prevMonthLength = businessDaysBetween(prevFrom, {
      year: from.year,
      month: from.month,
      day: 0,
    })
    const span = Math.min(daysElapsed, prevMonthLength)
    return {
      date_from: businessDateStringFromParts(prevFrom.year, prevFrom.month, prevFrom.day),
      date_to: businessDateStringFromParts(prevFrom.year, prevFrom.month, prevFrom.day + span),
    }
  }
  if (period === "year") {
    return {
      date_from: businessDateStringFromParts(from.year - 1, 1, 1),
      date_to: businessDateStringFromParts(from.year - 1, 1, 1 + daysElapsed),
    }
  }
  if (period === "week") {
    return {
      date_from: businessDateStringFromParts(from.year, from.month, from.day - 7),
      date_to: businessDateStringFromParts(from.year, from.month, from.day - 7 + daysElapsed),
    }
  }

  // today / custom: the equally long window ending the day before this one.
  const spanDays = daysElapsed + 1
  return {
    date_from: businessDateStringFromParts(from.year, from.month, from.day - spanDays),
    date_to: businessDateStringFromParts(from.year, from.month, from.day - 1),
  }
}

/**
 * Percentage change, or null when there is no meaningful baseline. A previous
 * value of zero would produce Infinity/NaN, which is worse than showing nothing.
 */
export function percentChange(current: number, previous: number): number | null {
  if (!previous) return null
  const pct = ((current - previous) / Math.abs(previous)) * 100
  return Number.isFinite(pct) ? pct : null
}

/**
 * Current-period summary. Uses the /dashboard/business-summary wrapper so the
 * preset date maths lives on the server and matches the printed records exactly.
 */
export function useBusinessSummary(period: SummaryPeriod, custom: DateRange = {}) {
  const params =
    period === "custom" ? { period, ...resolvePeriodRange(period, custom) } : { period }

  return useQuery({
    queryKey: ["dashboard", "business-summary", period, params],
    queryFn: async () => {
      const { data } = await api.get<RecordsSummary>("/dashboard/business-summary", { params })
      return data
    },
  })
}

/**
 * The comparable previous period. There is no preset for "last month", so this
 * goes through /reports/records with explicit resolved dates.
 */
export function usePreviousBusinessSummary(period: SummaryPeriod, custom: DateRange = {}) {
  const range = previousPeriodRange(period, custom)

  return useQuery({
    queryKey: ["reports", "records", range],
    queryFn: async () => {
      const { data } = await api.get<RecordsSummary>("/reports/records", { params: range })
      return data
    },
  })
}
