import assert from 'node:assert/strict'
import { test } from 'node:test'
import { linkExpiry } from '../_lib/expiry.js'
test('default link expiry counts Tallinn dates across spring DST', () => {
  assert.equal(new Date(linkExpiry(undefined, Date.parse('2027-03-01T22:30:00Z'))).toISOString(), '2027-03-31T20:59:59.000Z')
})
test('default link expiry counts Tallinn dates across autumn DST', () => {
  assert.equal(new Date(linkExpiry(undefined, Date.parse('2027-10-02T10:00:00+03:00'))).toISOString(), '2027-10-31T21:59:59.000Z')
})
test('explicit expiry means end of that Tallinn date', () => {
  assert.equal(new Date(linkExpiry('2027-03-28')).toISOString(), '2027-03-28T20:59:59.000Z')
  assert.ok(Number.isNaN(linkExpiry('invalid')))
})
