"use client"

import { useState } from "react"
import { Label } from "@/components/ui/label"
import { Input } from "@/components/ui/input"
import { cn } from "@/lib/utils"
import type { DateRange } from "@/hooks/use-reports"

export type DateRangePreset = "today" | "week" | "month" | "year" | "custom"

const PRESETS: { key: DateRangePreset; label: string }[] = [
  { key: "today", label: "Today" },
  { key: "week", label: "This Week" },
  { key: "month", label: "This Month" },
  { key: "year", label: "This Year" },
  { key: "custom", label: "Custom" },
]

function toISODate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

/** Resolve a preset to a concrete range. `custom` returns the range unchanged. */
export function resolveDateRangePreset(preset: DateRangePreset, current?: DateRange): DateRange {
  const now = new Date()
  const today = toISODate(now)

  switch (preset) {
    case "today":
      return { date_from: today, date_to: today }
    case "week": {
      const start = new Date(now)
      // Week starts Monday
      const offset = (start.getDay() + 6) % 7
      start.setDate(start.getDate() - offset)
      return { date_from: toISODate(start), date_to: today }
    }
    case "month":
      return { date_from: toISODate(new Date(now.getFullYear(), now.getMonth(), 1)), date_to: today }
    case "year":
      return { date_from: toISODate(new Date(now.getFullYear(), 0, 1)), date_to: today }
    case "custom":
    default:
      return current ?? {}
  }
}

/** Which preset (if any) the given range currently matches. */
export function matchDateRangePreset(range: DateRange): DateRangePreset {
  for (const { key } of PRESETS) {
    if (key === "custom") continue
    const candidate = resolveDateRangePreset(key)
    if (candidate.date_from === range.date_from && candidate.date_to === range.date_to) return key
  }
  return "custom"
}

export interface DateRangeFilterProps {
  range: DateRange
  onChange: (range: DateRange) => void
  /** Hide the quick-select preset row (defaults to shown). */
  showPresets?: boolean
  /** Fired in addition to onChange when a preset chip is clicked. */
  onPresetChange?: (preset: DateRangePreset, range: DateRange) => void
  className?: string
}

export function DateRangeFilter({
  range,
  onChange,
  showPresets = true,
  onPresetChange,
  className,
}: DateRangeFilterProps) {
  // Which chip is "active" is tracked explicitly rather than re-derived from
  // the date range on every render: "This Week" and "Today" (or "This
  // Month"/"This Year" and "Today" on the 1st) can resolve to the identical
  // range — e.g. every Monday, since the week starts that same day — and
  // re-deriving from dates alone would then always report whichever preset
  // is checked first, making the chip you actually clicked appear not to
  // have worked. The initial value still infers from `range` so a page that
  // arrives with dates already set (or none) starts in the right state.
  const [active, setActive] = useState<DateRangePreset>(() => matchDateRangePreset(range))

  function selectPreset(preset: DateRangePreset) {
    const next = resolveDateRangePreset(preset, range)
    setActive(preset)
    if (preset !== "custom") onChange(next)
    onPresetChange?.(preset, next)
  }

  function editDate(patch: Partial<DateRange>) {
    // Hand-editing a date breaks out of whatever preset was active.
    setActive("custom")
    onChange({ ...range, ...patch })
  }

  return (
    <div className={cn("flex flex-wrap items-end gap-x-3 gap-y-4", className)}>
      {showPresets && (
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-border/70 bg-muted/40 p-1">
          {PRESETS.map(({ key, label }) => {
            const isActive = active === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => selectPreset(key)}
                aria-pressed={isActive}
                className={cn(
                  "rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors",
                  isActive
                    ? "bg-card text-foreground shadow-sm ring-1 ring-border"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {label}
              </button>
            )
          })}
        </div>
      )}

      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">From</Label>
        <Input
          type="date"
          className="money"
          value={range.date_from ?? ""}
          onChange={(e) => editDate({ date_from: e.target.value || undefined })}
        />
      </div>
      <div className="space-y-1.5">
        <Label className="text-xs text-muted-foreground">To</Label>
        <Input
          type="date"
          className="money"
          value={range.date_to ?? ""}
          onChange={(e) => editDate({ date_to: e.target.value || undefined })}
        />
      </div>
    </div>
  )
}
