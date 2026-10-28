import type { LucideIcon } from "lucide-react"
import { TrendingDown, TrendingUp } from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"

export type StatCardTone = "default" | "warning" | "danger" | "success" | "gradient"
export type StatCardSize = "default" | "hero"

export interface StatCardProps {
  label: string
  value: string
  icon: LucideIcon
  tone?: StatCardTone
  size?: StatCardSize
  /** Percentage change, e.g. 12.4 or -3.1. Positive renders green/up, negative red/down. */
  deltaPct?: number
  /** Caption next to the delta, e.g. "vs last month". */
  deltaLabel?: string
  isLoading?: boolean
  className?: string
}

const iconToneClasses: Record<StatCardTone, string> = {
  default: "bg-primary/10 text-primary",
  warning: "bg-[var(--warning-soft)] text-[var(--warning)]",
  danger: "bg-[var(--loss-soft)] text-[var(--loss)]",
  success: "bg-[var(--profit-soft)] text-[var(--profit)]",
  gradient: "bg-[color:var(--accent-contrast)]/15 text-[color:var(--accent-contrast)]",
}

export function StatCard({
  label,
  value,
  icon: Icon,
  tone = "default",
  size = "default",
  deltaPct,
  deltaLabel,
  isLoading,
  className,
}: StatCardProps) {
  const isGradient = tone === "gradient"
  const isHero = size === "hero"
  const hasDelta = typeof deltaPct === "number" && Number.isFinite(deltaPct)
  // An exactly flat period is neither growth nor decline: giving it a green
  // up-arrow and "+0.0%" reads as progress where nothing actually moved.
  const isFlat = hasDelta && (deltaPct as number) === 0
  const isUp = hasDelta && (deltaPct as number) > 0
  const DeltaIcon = isUp ? TrendingUp : TrendingDown

  return (
    <Card
      className={cn(
        // A container query context, not a viewport one: font size below is
        // sized off THIS card's own rendered width, not a breakpoint guess.
        // That guess is exactly what broke before — a 4-across desktop grid
        // gives each card less room than a 1-column mobile layout does, so
        // "wider viewport = bigger font" was backwards for a fixed-length
        // money string and clipped it.
        "@container relative gap-0 overflow-hidden py-0 transition-colors",
        isGradient
          ? "bg-gradient-accent border-transparent text-[color:var(--accent-contrast)] shadow-lg shadow-[color:var(--accent-from)]/25"
          : "border-border/70 bg-card shadow-sm hover:border-border",
        className,
      )}
    >
      <CardContent className={cn(isHero ? "p-5 sm:p-6" : "p-4")}>
        <div className="flex items-start justify-between gap-3">
          <p
            className={cn(
              "text-xs font-medium uppercase tracking-wider",
              isGradient ? "text-[color:var(--accent-contrast)]/75" : "text-muted-foreground",
            )}
          >
            {label}
          </p>
          <div
            className={cn(
              "flex shrink-0 items-center justify-center rounded-lg",
              isHero ? "h-10 w-10" : "h-8 w-8",
              iconToneClasses[tone],
            )}
          >
            <Icon className={cn(isHero ? "h-5 w-5" : "h-4 w-4")} />
          </div>
        </div>

        <p
          className={cn(
            "money mt-3 truncate font-semibold leading-none tracking-tight",
            // Scales with the card's own width (cqw), not the viewport — a card
            // that's 340px wide gets the same font whether that's because the
            // viewport is narrow or because the grid put 4 cards across a wide
            // one. `truncate` stays only as a last-resort safety net for a
            // figure longer than any real balance should ever be; it must not
            // be what normal money values rely on to fit.
            isHero
              ? "text-[length:clamp(1.125rem,6.5cqw,2rem)]"
              : "text-[length:clamp(1rem,5.5cqw,1.5rem)]",
            isGradient ? "text-[color:var(--accent-contrast)]" : "text-foreground",
          )}
        >
          {isLoading ? (
            <span className={isGradient ? "text-[color:var(--accent-contrast)]/40" : "text-muted-foreground/40"}>—</span>
          ) : (
            value
          )}
        </p>

        {hasDelta && !isLoading && (
          <div className="mt-2.5 flex items-center gap-1.5 text-xs font-medium">
            <span
              className={cn(
                "money inline-flex items-center gap-1 rounded-md px-1.5 py-0.5",
                isGradient
                  ? "bg-[color:var(--accent-contrast)]/15 text-[color:var(--accent-contrast)]"
                  : isFlat
                    ? "bg-muted text-muted-foreground"
                    : isUp
                      ? "bg-[var(--profit-soft)] text-[var(--profit)]"
                      : "bg-[var(--loss-soft)] text-[var(--loss)]",
              )}
            >
              {!isFlat && <DeltaIcon className="h-3 w-3" />}
              {isUp ? "+" : ""}
              {(deltaPct as number).toFixed(1)}%
            </span>
            {deltaLabel && (
              <span className={isGradient ? "text-[color:var(--accent-contrast)]/70" : "text-muted-foreground"}>{deltaLabel}</span>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  )
}
