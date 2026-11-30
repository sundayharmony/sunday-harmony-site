import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { cleanCreditorName, cleanCreditorNames } from '../dispute-letters/creditor-name-cleanup'

describe('saved account names', () => {
  it('drops a balance read into the name', () => {
    assert.equal(cleanCreditorName('FST PREMIE $800.00 A'), 'FST PREMIE')
    assert.equal(cleanCreditorName('SELF/LEADB $1,731.00 A'), 'SELF/LEADB')
    assert.equal(cleanCreditorName('TUT $277.00'), 'TUT')
    assert.equal(cleanCreditorName('CAPITAL ONE'), 'CAPITAL ONE')
  })

  it('cleans nested report data and leaves clean data untouched', () => {
    const report = { tradelines: [{ creditor: 'MERRICK BK $0.00 A', balance: '$0.00' }] }
    assert.deepEqual(cleanCreditorNames(report), { tradelines: [{ creditor: 'MERRICK BK', balance: '$0.00' }] })
    const clean = { tradelines: [{ creditor: 'MERRICK BK', balance: '$0.00' }] }
    assert.equal(cleanCreditorNames(clean), clean)
  })
})
