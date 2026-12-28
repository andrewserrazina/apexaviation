import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8')
const release = read('../../premium/systems-lab/lib/release.js')
const shell = read('../../premium/systems-lab/lib/shell.js')
const sql = read('../../portal/supabase-portal-schema-v200-systems-lab-entitlement.sql')
const releaseFns = new Function(`${release.replaceAll('export ', '')}; return { isBranchPreviewHost, reviewModeFor };`)()

test('production authorization never accepts localhost as a bypass', () => {
  assert.doesNotMatch(shell, /localhost.*return ['\"]local|127\.0\.0\.1.*return ['\"]local/)
  assert.match(shell, /enterReviewMode\(\)/)
  assert.match(release, /if \(!isBranchPreviewHost\(hostname\)\) return false/)
  assert.doesNotMatch(release, /reviewModeFor[\s\S]{0,200}isPreviewHost/)
  assert.equal(releaseFns.reviewModeFor('apexaviation.pages.dev', '?review', null), false)
  assert.equal(releaseFns.reviewModeFor('localhost', '?review', null), false)
  assert.equal(releaseFns.reviewModeFor('feature-x.apexaviation.pages.dev', '?review', null), true)
})

test('v200 identifies every namespaced lab lesson without hard-coded lesson ids', () => {
  assert.match(sql, /create or replace function public\.is_systems_lab_progress_lesson\(p_lesson_id text\)/)
  assert.match(sql, /p_lesson_id ~ '\^lab-/)
  assert.doesNotMatch(sql, /lab-pitot-static|lab-o360-four-stroke/)
  assert.match(sql, /public\.is_systems_lab_progress_lesson\(lesson_id\)/)
  assert.match(sql, /create policy "Systems Lab entitlement gate" on public\.systems_lab_attempts/)
})
