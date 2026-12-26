import test from 'node:test'
import assert from 'node:assert/strict'
import { getSafeReturnPath } from '../portal/src/lib/navigation/returnPath.js'

test('valid internal return path is preserved', () => {
  assert.equal(getSafeReturnPath('?next=%2Fmembership'), '/membership')
})

test('missing or external return paths use the portal default', () => {
  assert.equal(getSafeReturnPath(''), '/portal-select')
  assert.equal(getSafeReturnPath('?next=https%3A%2F%2Fevil.example'), '/portal-select')
  assert.equal(getSafeReturnPath('?next=%2F%2Fevil.example'), '/portal-select')
})
