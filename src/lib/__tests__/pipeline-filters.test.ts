import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { EMPTY_FILTERS, industryGroup, matchesFilters, siteStatus, sortProspects, stateOf } from '../pipeline-filters'

const rows = [
  { business: 'Auto Color', industry: 'Auto body / cosmetic repair', location: 'Wilmington, NC', icpBand: 'call', icpScore: 85, phone: '1', email: '', siteState: 'none' },
  { business: 'Bad Manners Coffee', industry: 'Coffee shop', location: 'Brick, NJ', icpBand: 'no_contact', icpScore: 30, phone: '1', email: 'a@b.com', website: 'x.com', siteState: null },
  { business: 'Acme HVAC', industry: 'HVAC contractor', location: 'Newark, NJ 07102', icpBand: 'email', icpScore: 60, phone: '', email: 'c@d.com', website: 'acme.com', siteState: 'dead' },
]

describe('pipeline filters', () => {
  it('groups industries and reads the state', () => {
    assert.equal(industryGroup('Auto body / cosmetic repair'), 'Auto')
    assert.equal(industryGroup('HVAC contractor'), 'Home services')
    assert.equal(industryGroup(''), 'Other')
    assert.equal(stateOf('Newark, NJ 07102'), 'NJ')
    assert.equal(stateOf(''), '')
  })

  it('filters by band, reach, site, industry and state', () => {
    const pick = (f: Partial<typeof EMPTY_FILTERS>) => rows.filter((r) => matchesFilters(r, { ...EMPTY_FILTERS, ...f })).map((r) => r.business)
    assert.deepEqual(pick({ band: 'call' }), ['Auto Color'])
    assert.deepEqual(pick({ reach: 'both' }), ['Bad Manners Coffee'])
    assert.deepEqual(pick({ site: 'down' }), ['Acme HVAC'])
    assert.deepEqual(pick({ site: 'none' }), ['Auto Color'])
    assert.equal(siteStatus(rows[1]), 'unknown')
    assert.deepEqual(pick({ state: 'NJ', industry: 'Home services' }), ['Acme HVAC'])
  })

  it('sorts by ICP score or name', () => {
    assert.deepEqual(sortProspects(rows, 'icp').map((r) => r.icpScore), [85, 60, 30])
    assert.deepEqual(sortProspects(rows, 'name').map((r) => r.business), ['Acme HVAC', 'Auto Color', 'Bad Manners Coffee'])
  })
})
