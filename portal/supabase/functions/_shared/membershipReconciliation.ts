// APEX-MEM-001 Phase 4: deterministic reconciliation policy and monitoring hooks.
// Pure helpers only. A scheduler must inject the clock and invoke reconcile();
// this module never creates a production schedule or touches provider state.

export const RECONCILIATION_POLICY = Object.freeze({
  cadenceMinutes: 60,
  timezone: 'UTC',
  maxSubscriptionsPerRun: 100,
  retryDelaysMinutes: Object.freeze([5, 15, 60]),
  alertAfterMinutes: 90,
})

const MINUTE_MS = 60_000

function assertCadence(cadenceMinutes: number) {
  if (!Number.isInteger(cadenceMinutes) || cadenceMinutes < 1) {
    throw new RangeError('cadenceMinutes must be a positive integer')
  }
}

/** Stable bucket key for an idempotent scheduler invocation. */
export function reconciliationRunKey(now: Date, cadenceMinutes = RECONCILIATION_POLICY.cadenceMinutes) {
  assertCadence(cadenceMinutes)
  const timestamp = now.getTime()
  if (!Number.isFinite(timestamp)) throw new RangeError('now must be a valid date')
  const bucket = Math.floor(timestamp / (cadenceMinutes * MINUTE_MS)) * cadenceMinutes * MINUTE_MS
  return `membership-reconcile-${new Date(bucket).toISOString()}`
}

/** Monitoring data that is safe to log: ids are counts only, never profile data. */
export function summarizeReconciliationRun({
  startedAt,
  finishedAt,
  results = [],
  error = null,
}: {
  startedAt: Date
  finishedAt: Date
  results?: readonly { outcome?: string; type?: string }[]
  error?: string | null
}) {
  const durationMs = finishedAt.getTime() - startedAt.getTime()
  const applied = results.filter((result) => result.outcome === 'applied').length
  const ignored = results.filter((result) => result.outcome === 'ignored' || result.outcome === 'duplicate').length
  const ownershipMismatches = results.filter((result) => result.outcome === 'ownership_mismatch').length
  const accountMismatches = results.filter((result) => result.outcome === 'account_mismatch').length
  const retrievalFailures = results.filter((result) => result.outcome === 'retrieval_failed').length
  const failures = results.filter((result) => result.outcome === 'error').length
    + ownershipMismatches + accountMismatches + retrievalFailures + (error ? 1 : 0)
  return {
    durationMs,
    scanned: results.length,
    applied,
    ignored,
    ownershipMismatches,
    accountMismatches,
    retrievalFailures,
    failures,
    status: failures ? 'error' : 'ok',
    alert: failures > 0 || durationMs > RECONCILIATION_POLICY.alertAfterMinutes * MINUTE_MS,
  }
}

/** Default-off manifest for an external scheduler; does not activate anything. */
export function reconciliationScheduleManifest(enabled = false) {
  return {
    enabled,
    cadenceMinutes: RECONCILIATION_POLICY.cadenceMinutes,
    timezone: RECONCILIATION_POLICY.timezone,
    maxSubscriptionsPerRun: RECONCILIATION_POLICY.maxSubscriptionsPerRun,
    retryDelaysMinutes: [...RECONCILIATION_POLICY.retryDelaysMinutes],
    runKey: 'reconciliationRunKey(now)',
    monitor: 'summarizeReconciliationRun(...)',
  }
}
