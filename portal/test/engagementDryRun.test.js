// AA-UX-003 (#404) step 8: the non-writing engagement dry run, re-proved in
// CI. Runs scripts/engagement-dry-run.mjs against the shipped web scripts
// and the shared core: every event is validated and logged, nothing is
// written (no table call, insert, auth lookup or fetch), and the shipped
// kill switch is off.
import { describe, it, expect } from 'vitest'
import { runDryRun } from '../../scripts/engagement-dry-run.mjs'

describe('engagement dry run (AA-UX-003)', () => {
  it('passes every check and attempts zero writes', async () => {
    const report = await runDryRun()
    const failed = report.checks.filter((c) => !c.ok)
    expect(failed).toEqual([])
    expect(report.writes).toBe(0)
    expect(report.rows.length).toBeGreaterThanOrEqual(19)
    expect(report.checks.find((c) => c.name === 'shipped web kill switch is off')?.ok).toBe(true)
  }, 30_000)
})
