import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { bureausOfTradelines, countBureauRound } from '../dispute-letters/dispute-lifecycle'

// One report per bureau, as with single-bureau uploads.
const items = [
  { id: 'tu1', bureau: 'TUC' },
  { id: 'tu2', bureau: 'TUC' },
  { id: 'eq1', bureau: 'EQF' },
]

describe('per-bureau dispute round', () => {
  it('reads the bureaus a report covers', () => {
    assert.deepEqual([...bureausOfTradelines([{ bureaus: ['EQF'] }, { bureaus: ['EQF'] }])], ['EQF'])
    assert.deepEqual([...bureausOfTradelines([{ bureaus: ['TUC', 'EXP'] }, { bureaus: null }])].sort(), ['EXP', 'TUC'])
  })

  it('an Equifax report after a TransUnion round is still Round 1', () => {
    const round = countBureauRound({
      earlierRoundIds: ['r1'],
      roundItems: [
        { round_id: 'r1', item_id: 'tu1' },
        { round_id: 'r1', item_id: 'tu2' },
      ],
      items,
      bureaus: new Set(['EQF']),
    })
    assert.equal(round, 1)
  })

  it('a second TransUnion round counts the earlier TransUnion round once', () => {
    const round = countBureauRound({
      earlierRoundIds: ['r1', 'r2'],
      roundItems: [
        { round_id: 'r1', item_id: 'tu1' },
        { round_id: 'r1', item_id: 'tu2' },
        { round_id: 'r2', item_id: 'eq1' },
      ],
      items,
      bureaus: new Set(['TUC']),
    })
    assert.equal(round, 2)
  })

  it('ignores items from rounds that are not earlier', () => {
    const round = countBureauRound({
      earlierRoundIds: [],
      roundItems: [{ round_id: 'r1', item_id: 'tu1' }],
      items,
      bureaus: new Set(['TUC']),
    })
    assert.equal(round, 1)
  })
})
