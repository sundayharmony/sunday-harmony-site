import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parsePerBureauLimit, perBureauPlanFields } from '../dispute-letters/per-bureau-limit'

describe('per-bureau limit override', () => {
  it('parses numbers, "all", and rejects junk', () => {
    assert.equal(parsePerBureauLimit('3'), 3)
    assert.equal(parsePerBureauLimit(5), 5)
    assert.equal(parsePerBureauLimit('all'), 'all')
    assert.equal(parsePerBureauLimit(''), null)
    assert.equal(parsePerBureauLimit(0), null)
    assert.equal(parsePerBureauLimit('2.5'), null)
    assert.equal(parsePerBureauLimit(999), 50)
  })

  it('maps to letters API fields', () => {
    assert.deepEqual(perBureauPlanFields(null), {})
    assert.deepEqual(perBureauPlanFields('all'), { force_one_item_per_bureau: false })
    assert.deepEqual(perBureauPlanFields(1), { force_one_item_per_bureau: true, max_items_per_bureau: 1 })
    assert.deepEqual(perBureauPlanFields(4), { force_one_item_per_bureau: false, max_items_per_bureau: 4 })
  })
})
