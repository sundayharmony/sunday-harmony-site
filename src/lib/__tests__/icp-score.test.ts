import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { htmlSignals, industryTier, isStubSite, pickEmail, scoreLead, type IcpInput } from '../icp-score'

const base: IcpInput = {
  industry: 'HVAC contractor',
  business: 'Acme Heating',
  rating: 4.8,
  reviewCount: 150,
  businessStatus: 'OPERATIONAL',
  placeFound: true,
  photoCount: 20,
  site: 'none',
  wrongLink: false,
  hasViewport: false,
  https: false,
  hasBookingOrForm: false,
  paysForSoftware: false,
  runsAds: false,
  email: 'owner@acme.com',
  phone: '555',
}

describe('ICP scoring v2 (gap first)', () => {
  it('tiers industries', () => {
    assert.equal(industryTier('HVAC contractor'), 20)
    assert.equal(industryTier('Pizzeria (brick oven)'), 6)
    assert.equal(industryTier('Cafe / seafood & catering'), 20)
    assert.equal(industryTier('Jewelry store'), 12)
  })

  it('puts a business with no Google page at the top, with no review requirement', () => {
    const r = scoreLead({ ...base, placeFound: false, rating: null, reviewCount: null, photoCount: null })
    assert.equal(r.factors.gap, 45)
    assert.equal(r.band, 'call')
    assert.equal(r.offer, 'business_launch')
    assert.deepEqual(r.gaps, ['No Google Business page'])
  })

  it('scores no website as a strong fit', () => {
    const r = scoreLead(base)
    assert.equal(r.factors.gap, 35)
    assert.equal(r.score, 35 + 20 + 20 + 10)
    assert.equal(r.band, 'call')
  })

  it('marks a clean site with an active Google page and socials as not a fit', () => {
    const r = scoreLead({ ...base, site: 'ok', hasViewport: true, https: true, hasBookingOrForm: true, photoCount: 20, hasHours: true, copyrightYear: 2026, socialCount: 3 })
    assert.equal(r.factors.gap, 0)
    assert.equal(r.band, 'no_contact')
  })

  it('treats an outdated or weak presence as a fit', () => {
    const r = scoreLead({ ...base, site: 'ok', hasViewport: false, https: true, hasBookingOrForm: true, photoCount: 3, hasHours: true, socialCount: 0 })
    assert.equal(r.factors.gap, 25 + 10 + 5)
    assert.equal(r.offer, 'business_essentials')
    assert.notEqual(r.band, 'no_contact')
  })

  it('disqualifies closed businesses, franchises and unreachable ones', () => {
    assert.equal(scoreLead({ ...base, businessStatus: 'CLOSED_PERMANENTLY' }).band, 'disqualified')
    assert.equal(scoreLead({ ...base, business: 'Meineke Car Care' }).band, 'disqualified')
    assert.equal(scoreLead({ ...base, email: null, phone: null }).band, 'disqualified')
  })

  it('does not count a Facebook page or booking stub as a website', () => {
    assert.equal(isStubSite('https://www.facebook.com/acme'), true)
    assert.equal(isStubSite('https://acme.square.site/'), true)
    assert.equal(isStubSite('https://acmeauto.com/'), false)
  })

  it('reads HTML signals and picks the site email', () => {
    const s = htmlSignals('<meta name="viewport" content="x"><script src="https://connect.facebook.net/x"></script><a href="https://www.vagaro.com/x">Book now</a>')
    assert.deepEqual(s, { hasViewport: true, hasBookingOrForm: true, paysForSoftware: true, runsAds: true })
    assert.equal(pickEmail('a@gmail.com logo@2x.png info@acme.com', 'www.acme.com'), 'info@acme.com')
    assert.equal(pickEmail('nothing here', 'acme.com'), null)
    // Font licences, template placeholders and scripts are not contact emails (bounces 2026-11-24).
    assert.equal(pickEmail('<style>/* Copyright Pablo Impallari impallari@gmail.com */</style><p>hi@mystore.com</p>', 'acme.com'), null)
    assert.equal(pickEmail('<script>var a="astigma@astigmatic.com"</script><a href="mailto:owner@acme.com">Email</a>', 'acme.com'), 'owner@acme.com')
  })
})
