/**
 * Shared query policy (docs/architecture.md §4). Cache windows live here so a
 * screen can opt into the same behaviour without restating a number.
 */

/** Default fresh window for non-live queries before a mount may refetch. */
export const QUERY_STALE_MS = 30_000;

/** Keep unused query data for a screen switch or a short background pause. */
export const QUERY_GC_MS = 10 * 60_000;

/**
 * Secondary overview data (websites, containers, cron failures) drives a card
 * far below the fold. It is fetched only once that card is near the viewport
 * and refreshed on this slower cadence, not on the live snapshot interval.
 */
export const ALERT_POLL_MS = 30_000;

/** A log page stays fresh for one poll window; manual refresh is explicit. */
export const LOG_STALE_MS = 30_000;
