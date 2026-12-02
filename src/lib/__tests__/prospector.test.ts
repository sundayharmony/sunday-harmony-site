import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { CITIES, TRADES, cityState, pickSearches } from '../prospector'

const NOW = new Date('2026-12-02T12:00:00Z')

describe('daily lead finder', () => {
  it('reads city and state from a Google address', () => {
    assert.equal(cityState('123 Main St, Newark, NJ 07102, USA', 'x'), 'Newark, NJ')
    assert.equal(cityState(null, 'Bronx, NY'), 'Bronx, NY')
  })

  it('picks a mix of trades, at most 2 per trade, and no repeats within 30 days', () => {
    const recent = { trade: TRADES[0], city: CITIES[0], runs: 1, found: 10, top_fit: 9, last_run_at: '2026-11-25T00:00:00Z' }
    const picks = pickSearches([recent], 10, NOW, () => 0)
    assert.equal(picks.length, 10)
    assert.ok(!picks.some((p) => p.trade === recent.trade && p.city === recent.city))
    const counts = new Map<string, number>()
    for (const p of picks) counts.set(p.trade, (counts.get(p.trade) || 0) + 1)
    assert.ok(Array.from(counts.values()).every((n) => n <= 2))
  })

  it('favors trades whose searches found top-fit leads', () => {
    const good = { trade: 'auto body shop', city: 'Newark, NJ', runs: 1, found: 10, top_fit: 9, last_run_at: '2026-10-01T00:00:00Z' }
    const bad = { trade: 'dentist', city: 'Newark, NJ', runs: 1, found: 10, top_fit: 0, last_run_at: '2026-10-01T00:00:00Z' }
    const picks = pickSearches([good, bad], 4, NOW, () => 0)
    assert.equal(picks[0].trade, 'auto body shop')
    assert.ok(!picks.slice(0, 2).some((p) => p.trade === 'dentist'))
  })
})
