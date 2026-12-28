import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import vm from 'node:vm'

const source = fs.readFileSync(new URL('../site/portal-stable.js', import.meta.url), 'utf8')

function loadRowBinder() {
  const start = source.indexOf('  function bindTrainingPlanRows(')
  const end = source.indexOf('\n  function renderMyTraining()', start)
  assert.notEqual(start, -1, 'portal must expose the training-plan row binder')
  const events = []
  const context = {
    window: { apexTrack: true },
    apexTrack(event, payload) { events.push([event, payload]) },
  }
  vm.runInNewContext(source.slice(start, end), context)
  return { bindTrainingPlanRows: context.bindTrainingPlanRows, events }
}

function makeRows(indices) {
  return indices.map((index) => ({
    getAttribute(name) {
      assert.equal(name, 'data-plan-idx')
      return String(index)
    },
    addEventListener(name, callback) {
      assert.equal(name, 'click')
      this.click = callback
    },
  }))
}

test('training-plan rows dispatch the explicit task index after locked rows are separated', () => {
  const { bindTrainingPlanRows, events } = loadRowBinder()
  const actions = []
  const plan = {
    tasks: [
      { type: 'locked-upsell', go: () => actions.push('locked') },
      { type: 'resume-study', go: () => actions.push('study') },
    ],
  }
  const rows = makeRows([1, 0])
  const planEl = { querySelectorAll: () => rows }

  bindTrainingPlanRows(planEl, plan, { id: 'member-1' })

  rows[0].click()
  assert.deepEqual(actions, ['study'])
  assert.equal(events[0][1].task_type, 'resume-study')
  assert.equal(events[0][1].is_primary_action, false)

  rows[1].click()
  assert.deepEqual(actions, ['study', 'locked'])
})

test('the same persisted task index remains resumable when rows are rebound after reload', () => {
  const { bindTrainingPlanRows } = loadRowBinder()
  const actions = []
  const plan = { tasks: [{ type: 'resume-study', go: () => actions.push('study') }] }
  const firstLoadRow = makeRows([0])[0]
  const secondLoadRow = makeRows([0])[0]

  bindTrainingPlanRows({ querySelectorAll: () => [firstLoadRow] }, plan, { id: 'member-1' })
  bindTrainingPlanRows({ querySelectorAll: () => [secondLoadRow] }, plan, { id: 'member-1' })
  firstLoadRow.click()
  secondLoadRow.click()

  assert.deepEqual(actions, ['study', 'study'])
})
