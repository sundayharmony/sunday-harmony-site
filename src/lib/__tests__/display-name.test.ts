import { test } from 'node:test'
import assert from 'node:assert/strict'
import { shortContactName } from '../display-name'

test('shortContactName strips research notes', () => {
  assert.equal(shortContactName('Sal Jacobs'), 'Sal Jacobs')
  assert.equal(
    shortContactName('Steve Zdrofcoff (directory / sweetcandies / company filings — verify before outreach)'),
    'Steve Zdrofcoff'
  )
  assert.equal(
    shortContactName('Ashlyn Sholar / Ash (women-owned; owner named in reviews and local coverage — verify spelling Ashlyn vs Ash b'),
    'Ashlyn Sholar'
  )
  assert.equal(
    shortContactName("Amere Robinson (owner/proprietor named on pramere.com; DE company Robinson Amere D / Boney's Barber Sh"),
    'Amere Robinson'
  )
  assert.equal(shortContactName('Steve Bowman (LinkedIn / Five Points Coffee LLC; verify before outreach)'), 'Steve Bowman')
  assert.equal(shortContactName('Mary-Jane Smith'), 'Mary-Jane Smith')
  assert.equal(shortContactName(''), '')
  assert.equal(shortContactName(null), '')
})
