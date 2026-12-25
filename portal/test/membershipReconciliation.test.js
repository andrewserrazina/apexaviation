import { describe, expect, it } from 'vitest'
import {
  RECONCILIATION_POLICY,
  reconciliationRunKey,
  reconciliationScheduleManifest,
  summarizeReconciliationRun,
} from '../supabase/functions/_shared/membershipReconciliation'

describe('reconciliation policy', () => {
  it('uses a stable UTC run key for the same hourly bucket', () => {
    const first = new Date('2026-12-23T14:01:00Z')
    const second = new Date('2026-12-23T14:59:59Z')
    expect(reconciliationRunKey(first)).toBe('membership-reconcile-2026-12-23T14:00:00.000Z')
    expect(reconciliationRunKey(second)).toBe(reconciliationRunKey(first))
    expect(reconciliationRunKey(new Date('2026-12-23T15:00:00Z'))).not.toBe(reconciliationRunKey(first))
  })

  it('rejects invalid cadence and dates instead of producing a non-deterministic key', () => {
    expect(() => reconciliationRunKey(new Date('invalid'))).toThrow(/valid date/)
    expect(() => reconciliationRunKey(new Date(), 0)).toThrow(/positive integer/)
    expect(() => reconciliationRunKey(new Date(), 1.5)).toThrow(/positive integer/)
  })

  it('returns a default-off scheduler manifest with explicit operational limits', () => {
    expect(reconciliationScheduleManifest()).toEqual({
      enabled: false,
      cadenceMinutes: 60,
      timezone: 'UTC',
      maxSubscriptionsPerRun: 100,
      retryDelaysMinutes: [5, 15, 60],
      runKey: 'reconciliationRunKey(now)',
      monitor: 'summarizeReconciliationRun(...)',
    })
    expect(RECONCILIATION_POLICY.cadenceMinutes).toBe(60)
  })

  it('summarizes counts without exposing subscription or profile identifiers', () => {
    const report = summarizeReconciliationRun({
      startedAt: new Date('2026-12-23T14:00:00Z'),
      finishedAt: new Date('2026-12-23T14:02:00Z'),
      results: [
        { outcome: 'applied', type: 'payment_refunded' },
        { outcome: 'duplicate', type: 'payment_refunded' },
        { outcome: 'ignored', type: 'subscription_ended' },
      ],
    })
    expect(report).toEqual({ durationMs: 120000, scanned: 3, applied: 1, ignored: 2, ownershipMismatches: 0, accountMismatches: 0, retrievalFailures: 0, failures: 0, status: 'ok', alert: false })
    expect(JSON.stringify(report)).not.toMatch(/sub_|profile|cus_/)
  })

  it('keeps sanitized failure buckets observable alongside successful work', () => {
    const report = summarizeReconciliationRun({
      startedAt: new Date('2026-12-23T14:00:00Z'),
      finishedAt: new Date('2026-12-23T14:02:00Z'),
      results: [
        { outcome: 'ownership_mismatch' },
        { outcome: 'account_mismatch' },
        { outcome: 'retrieval_failed' },
        { outcome: 'applied' },
      ],
    })
    expect(report).toMatchObject({ scanned: 4, applied: 1, ownershipMismatches: 1, accountMismatches: 1, retrievalFailures: 1, failures: 3, status: 'error', alert: true })
    expect(JSON.stringify(report)).not.toMatch(/sub_|profile|cus_/)
  })

  it('alerts on a failed run or a run beyond the response-time budget', () => {
    expect(summarizeReconciliationRun({
      startedAt: new Date('2026-12-23T14:00:00Z'),
      finishedAt: new Date('2026-12-23T14:01:00Z'),
      error: 'provider unavailable',
    })).toMatchObject({ status: 'error', failures: 1, alert: true })
    expect(summarizeReconciliationRun({
      startedAt: new Date('2026-12-23T14:00:00Z'),
      finishedAt: new Date('2026-12-23T15:31:00Z'),
    })).toMatchObject({ status: 'ok', alert: true })
  })
})
