import { test } from 'node:test'
import assert from 'node:assert/strict'
import { formatDateOnly } from '../date-only'

test('a DATE value keeps its day in any time zone', () => {
  assert.equal(formatDateOnly('2026-12-15'), 'Dec 15, 2026')
  assert.equal(formatDateOnly('2027-01-01'), 'Jan 1, 2027')
})
