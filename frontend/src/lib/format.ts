const CURRENCY_STORAGE_KEY = "app.currency"
const DEFAULT_CURRENCY = "BDT"

// formatCurrency has ~158 call sites across the app, all of which expect a plain
// `(value: number) => string` function rather than a hook. The active currency is
// therefore kept in module state and pushed in by <CurrencyProvider>, which also
// re-renders the dashboard subtree whenever the code changes.
let currencyCode = readStoredCurrency()

const formatterCache = new Map<string, Intl.NumberFormat>()

function readStoredCurrency(): string {
  // Seeding from localStorage avoids money painting in BDT and then visibly
  // swapping once the settings query resolves.
  if (typeof window === "undefined") return DEFAULT_CURRENCY
  try {
    return window.localStorage.getItem(CURRENCY_STORAGE_KEY) || DEFAULT_CURRENCY
  } catch {
    return DEFAULT_CURRENCY
  }
}

export function getCurrencyCode(): string {
  return currencyCode
}

export function setCurrencyCode(code: string | null | undefined): boolean {
  const next = (code ?? "").trim().toUpperCase()
  if (!next || next === currencyCode) return false
  currencyCode = next
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CURRENCY_STORAGE_KEY, next)
    } catch {
      // Storage can be unavailable (private mode / disabled cookies); the code
      // still applies for this session.
    }
  }
  return true
}

function getFormatter(code: string): Intl.NumberFormat | null {
  const cached = formatterCache.get(code)
  if (cached) return cached

  const base: Intl.NumberFormatOptions = {
    style: "currency",
    currency: code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }

  // An unknown code makes Intl throw, and `narrowSymbol` is not supported on
  // every runtime/currency pair — degrade rather than blank the page.
  for (const currencyDisplay of ["narrowSymbol", "symbol"] as const) {
    try {
      const formatter = new Intl.NumberFormat("en-US", { ...base, currencyDisplay })
      formatterCache.set(code, formatter)
      return formatter
    } catch {
      continue
    }
  }

  formatterCache.set(
    code,
    new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
  )
  return formatterCache.get(code) ?? null
}

export function formatCurrency(value: number): string {
  if (!Number.isFinite(value)) return "—"
  const formatter = getFormatter(currencyCode)
  if (!formatter) return value.toFixed(2)
  try {
    return formatter.format(value)
  } catch {
    return value.toFixed(2)
  }
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-US", { maximumFractionDigits: 2 }).format(value)
}

export function formatDate(value: string): string {
  return new Date(value).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  })
}

export function formatDateTime(value: string): string {
  return new Date(value).toLocaleString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}
