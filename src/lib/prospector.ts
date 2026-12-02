// Daily lead finder (MC 2026-12-02): searches Google for businesses in NJ, NY and PA, keeps the ones that fit
// ICP v2 (missing a Google page, a real website, or an up-to-date presence), and learns which searches pay off.
// Google: Text Search (Enterprise fields) only, ~10 searches/day, guarded at 900/month to stay free.
import { getHtml, hasMx } from '@/lib/icp-enrich'
import { siteSignals } from '@/lib/icp-deep-audit'
import { isStubSite, pickEmail, scoreLead, type IcpResult } from '@/lib/icp-score'

export const TRADES = [
  'hvac contractor', 'plumber', 'electrician', 'roofing contractor', 'landscaping', 'hardscaping', 'tree service',
  'pest control', 'commercial cleaning', 'house cleaning', 'painting contractor', 'handyman', 'remodeling contractor',
  'septic service', 'pool service', 'auto repair shop', 'auto body shop', 'auto detailing', 'window tint',
  'transmission repair', 'tire shop', 'med spa', 'lash studio', 'hair salon', 'chiropractor', 'dentist',
  'personal trainer', 'caterer', 'event venue', 'wedding florist', 'moving company', 'insurance agency',
  'tax preparation', 'real estate agent', 'tailor', 'dog grooming',
]

export const CITIES = [
  'Jersey City, NJ', 'Newark, NJ', 'Paterson, NJ', 'Elizabeth, NJ', 'Edison, NJ', 'Toms River, NJ', 'Trenton, NJ',
  'Camden, NJ', 'Hackensack, NJ', 'New Brunswick, NJ', 'Vineland, NJ', 'Atlantic City, NJ', 'Morristown, NJ',
  'Freehold, NJ', 'Cherry Hill, NJ', 'Bayonne, NJ', 'Union City, NJ', 'Passaic, NJ',
  'Bronx, NY', 'Brooklyn, NY', 'Queens, NY', 'Staten Island, NY', 'Yonkers, NY', 'White Plains, NY',
  'Hempstead, NY', 'Babylon, NY', 'Poughkeepsie, NY', 'Newburgh, NY', 'Albany, NY', 'Buffalo, NY', 'Rochester, NY',
  'Philadelphia, PA', 'Allentown, PA', 'Reading, PA', 'Lancaster, PA', 'Scranton, PA', 'Bethlehem, PA',
  'Harrisburg, PA', 'York, PA', 'Pittsburgh, PA', 'Erie, PA', 'Norristown, PA', 'Levittown, PA',
]

export const MONTHLY_SEARCH_CAP = 900
export const DAILY_SEARCHES = 10
export const DAILY_NEW_LEADS = 30
const RECENT_DAYS = 30

export type SearchStat = { trade: string; city: string; runs: number; found: number; top_fit: number; last_run_at: string | null }

/**
 * Picks today's searches. Searches that found top-fit leads before score higher; trades that pay off
 * lift their untried cities; untried combos get an exploration bonus; nothing repeats within 30 days.
 */
export function pickSearches(stats: SearchStat[], count: number, now = new Date(), random = Math.random): Array<{ trade: string; city: string }> {
  const key = (t: string, c: string) => `${t}|${c}`
  const byKey = new Map(stats.map((s) => [key(s.trade, s.city), s]))
  const tradeRate = new Map<string, number>()
  for (const trade of TRADES) {
    const rows = stats.filter((s) => s.trade === trade)
    const found = rows.reduce((a, s) => a + s.found, 0)
    const top = rows.reduce((a, s) => a + s.top_fit, 0)
    tradeRate.set(trade, (top + 1) / (found + 4))
  }
  const cutoff = now.getTime() - RECENT_DAYS * 86_400_000
  const scored: Array<{ trade: string; city: string; value: number }> = []
  for (const trade of TRADES) {
    for (const city of CITIES) {
      const s = byKey.get(key(trade, city))
      if (s?.last_run_at && Date.parse(s.last_run_at) > cutoff) continue
      const value = s && s.runs > 0 ? (s.top_fit + 1) / (s.found + 4) : (tradeRate.get(trade) || 0.25) + 0.1
      scored.push({ trade, city, value: value + random() * 0.05 })
    }
  }
  scored.sort((a, b) => b.value - a.value)
  const picked: Array<{ trade: string; city: string }> = []
  const perTrade = new Map<string, number>()
  for (const s of scored) {
    if (picked.length >= count) break
    if ((perTrade.get(s.trade) || 0) >= 2) continue
    perTrade.set(s.trade, (perTrade.get(s.trade) || 0) + 1)
    picked.push({ trade: s.trade, city: s.city })
  }
  return picked
}

export type FoundPlace = {
  id: string
  name: string
  type: string
  rating: number | null
  reviews: number | null
  status: string | null
  website: string | null
  phone: string | null
  address: string | null
  photos: number
}

const FIELDS = [
  'places.id', 'places.displayName', 'places.primaryTypeDisplayName', 'places.rating', 'places.userRatingCount',
  'places.businessStatus', 'places.websiteUri', 'places.nationalPhoneNumber', 'places.formattedAddress', 'places.photos',
].join(',')

export async function searchPlaces(query: string, key: string): Promise<FoundPlace[]> {
  const r = await fetch('https://places.googleapis.com/v1/places:searchText', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': key, 'X-Goog-FieldMask': FIELDS },
    body: JSON.stringify({ textQuery: query, maxResultCount: 20 }),
    signal: AbortSignal.timeout(15_000),
  })
  if (!r.ok) throw new Error(`Places ${r.status}`)
  const data = (await r.json()) as { places?: Array<Record<string, any>> } // eslint-disable-line
  return (data.places || []).map((p) => ({
    id: p.id,
    name: p.displayName?.text || '',
    type: p.primaryTypeDisplayName?.text || '',
    rating: typeof p.rating === 'number' ? p.rating : null,
    reviews: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
    status: p.businessStatus || null,
    website: p.websiteUri || null,
    phone: p.nationalPhoneNumber || null,
    address: p.formattedAddress || null,
    photos: Array.isArray(p.photos) ? p.photos.length : 0,
  }))
}

/** "123 Main St, Newark, NJ 07102, USA" -> "Newark, NJ". */
export function cityState(address: string | null, fallback: string): string {
  const m = (address || '').match(/,\s*([^,]+),\s*([A-Z]{2})\s+\d{5}/)
  return m ? `${m[1].trim()}, ${m[2]}` : fallback
}

/** Checks the site (free), finds an email, and scores the place with ICP v2. */
export async function evaluatePlace(place: FoundPlace, trade: string, city: string): Promise<{ result: IcpResult; email: string | null; siteState: string; siteUrl: string | null }> {
  const siteUrl = place.website && !isStubSite(place.website) ? place.website : null
  let state: 'none' | 'dead' | 'ok' | 'unreadable' = 'none'
  let signals = siteSignals('', { city: null, googlePhone: null })
  let https = false
  let email: string | null = null
  if (siteUrl) {
    const home = await getHtml(siteUrl)
    state = home.state === 'ok' ? 'ok' : home.state === 'blocked' ? 'unreadable' : 'dead'
    https = home.finalUrl.startsWith('https://')
    if (home.state === 'ok') {
      signals = siteSignals(home.html, { city, googlePhone: place.phone })
      const host = new URL(home.finalUrl).hostname
      email = pickEmail(home.html, host)
      if (!email) {
        const contact = await getHtml(new URL('/contact', home.finalUrl).toString())
        if (contact.state === 'ok') email = pickEmail(contact.html, host)
      }
      if (email && !(await hasMx(email))) email = null
    }
  }
  const result = scoreLead({
    industry: place.type || trade,
    business: place.name,
    rating: place.rating,
    reviewCount: place.reviews,
    businessStatus: place.status,
    placeFound: true,
    photoCount: place.photos,
    site: state,
    wrongLink: false,
    hasViewport: signals.viewport,
    https,
    hasBookingOrForm: signals.form || signals.bookingSoftware,
    paysForSoftware: signals.bookingSoftware,
    runsAds: signals.adsPixel,
    email,
    phone: place.phone,
    copyrightYear: signals.copyrightYear,
    socialCount: state === 'ok' ? signals.socials.length : undefined,
  })
  return { result, email, siteState: state, siteUrl }
}
