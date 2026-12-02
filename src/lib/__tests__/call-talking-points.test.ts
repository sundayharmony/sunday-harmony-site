import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { buildAudit, callTalkingPoints, type AuditLead } from '../icp-audit'

const lead: AuditLead = {
  id: '11111111-2222-3333-4444-555555555555',
  business: 'Acme Heating & Air',
  location_text: 'Austin, TX',
  icp_score: 72,
  icp_data: {
    gaps: ['Website not built for phones', 'No booking or quote form'],
    offer: 'business_essentials',
    place: { rating: 4.8, reviewCount: 214 },
  },
}

describe('call talking points', () => {
  it('opens with the first finding and lists up to 3 problems', () => {
    const tp = callTalkingPoints(buildAudit(lead))
    assert.match(tp.opener || '', /^I put together a free online audit for Acme Heating & Air, and one thing stood out: /)
    assert.equal(tp.points.length, 2)
    assert.match(tp.strength || '', /4\.8 stars/)
    assert.equal(tp.pitch, 'Business Essentials')
  })

  it('has no opener when there are no findings', () => {
    const tp = callTalkingPoints(buildAudit({ ...lead, icp_data: { offer: 'business_launch' } }))
    assert.equal(tp.opener, null)
    assert.deepEqual(tp.points, [])
    assert.equal(tp.pitch, 'Business Launch')
  })
})
