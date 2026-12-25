import { describe, expect, it } from 'vitest'
import manifest from '../../docs/mem-001/reconciliation-scheduler.manifest.json'

describe('reconciliation scheduler manifest', () => {
  it('is explicitly default-off and cannot authorize side effects', () => {
    expect(manifest.enabled).toBe(false)
    expect(manifest.safety).toEqual({
      writesAllowedByThisManifest: false,
      liveStripeWrites: false,
      productionMigration: false,
      schedulerActivation: false,
    })
    expect(manifest.owner.name).toBeNull()
    expect(manifest.activationChecklist.length).toBeGreaterThanOrEqual(8)
  })

  it('declares bounded idempotency, retries, and alert routes', () => {
    expect(manifest.idempotency).toMatchObject({
      runKey: 'membership-reconcile-{UTC-cadence-bucket}',
      eventKey: 'reconcile_{subscription_id}_{charge_id}_{exception_type}',
      duplicatePolicy: expect.stringMatching(/once/),
    })
    expect(manifest.retry).toMatchObject({ maxAttempts: 4, delaysMinutes: [5, 15, 60] })
    expect(manifest.alerts).toMatchObject({ onAnyFailure: true, onRepeatedFailureCount: 2 })
  })
})
