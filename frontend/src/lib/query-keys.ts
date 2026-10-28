import type { QueryClient } from "@tanstack/react-query"

/**
 * Query keys whose data is derived from money that has moved: the dashboard's
 * hero cards and cash-flow panel, and every report (all of which are keyed
 * `["reports", ...]`, including the trend baseline the dashboard reads from
 * `["reports", "records", range]`).
 *
 * Kept in one place deliberately — each mutation previously listed these by
 * hand, which is how cancel-sale ended up refreshing less than create-sale.
 */
const MONEY_QUERY_KEYS = [["dashboard"], ["reports"], ["petty-cash"]] as const

/** Refresh everything that reports on money, after a mutation that moves some. */
export function invalidateMoneyQueries(queryClient: QueryClient): void {
  for (const queryKey of MONEY_QUERY_KEYS) {
    queryClient.invalidateQueries({ queryKey })
  }
}
