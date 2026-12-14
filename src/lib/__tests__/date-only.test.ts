import { test } from 'node:test'
import assert from 'node:assert/strict'
import { easternToday, formatDateOnly, todayDateOnly } from '../date-only'

test('a DATE value keeps its day in any time zone', () => {
  assert.equal(formatDateOnly('2026-12-15'), 'Dec 15, 2026')
  assert.equal(formatDateOnly('2027-01-01'), 'Jan 1, 2027')
  assert.equal(formatDateOnly('2026-12-15', 'long'), 'December 15, 2026')
})

test('today uses the local calendar day, not the UTC one', () => {
  const evening = new Date(2026, 11, 14, 21, 30) // Dec 14, 9:30 PM local
  assert.equal(todayDateOnly(evening), '2026-12-14')
})

test('server "today" is the New York date, not the UTC one', () => {
  // 01:30 UTC on Dec 15 is 8:30 PM on Dec 14 in New York.
  assert.equal(easternToday(new Date('2026-12-15T01:30:00Z')), '2026-12-14')
  assert.equal(easternToday(new Date('2026-07-01T03:59:00Z')), '2026-06-30')
  assert.equal(easternToday(new Date('2026-12-15T15:00:00Z')), '2026-12-15')
})
