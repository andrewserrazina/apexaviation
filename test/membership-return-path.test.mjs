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

test('only approved internal return routes are preserved', () => {
  assert.equal(getSafeReturnPath('?next=%2Fmembership'), '/membership')
  assert.equal(getSafeReturnPath('?next=%2Fmembership%2Faccount'), '/membership/account')
  assert.equal(getSafeReturnPath('?next=%2Fportal-select'), '/portal-select')
  assert.equal(getSafeReturnPath('?next=%2Fadmin%2Fusers'), '/portal-select')
  assert.equal(getSafeReturnPath('?next=%2Fmembership%3Fnext%3Dhttps%253A%252F%252Fevil.example'), '/portal-select')
  assert.equal(getSafeReturnPath('?next=%2Fmembership%23evil'), '/portal-select')
})
