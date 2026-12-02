// Extra Pipeline filters and sorts (MC, 2026-12-01): ICP band, reachability, website status,
// industry group and state; sort by ICP score or name. Pure, for tests.

export type BandFilter = '' | 'call' | 'email' | 'no_contact' | 'disqualified' | 'unscored'
export type ReachFilter = '' | 'email' | 'phone' | 'both'
export type SiteFilter = '' | 'none' | 'down' | 'works'
export type PipelineSort = 'icp' | 'name'

export type FilterableProspect = {
  business: string
  email?: string
  phone?: string
  website?: string
  industry?: string
  location?: string
  icpBand?: string | null
  icpScore?: number | null
  siteState?: string | null
}

export type PipelineFilters = {
  band: BandFilter
  reach: ReachFilter
  site: SiteFilter
  industry: string
  state: string
}

export const EMPTY_FILTERS: PipelineFilters = { band: '', reach: '', site: '', industry: '', state: '' }

const INDUSTRY_GROUPS: Array<[string, RegExp]> = [
  ['Auto', /auto|car |collision|body shop|tire|brake|transmission|mechanic|detail|tint|upholster|towing|inspection|marine|boat/i],
  ['Home services', /hvac|plumb|electric|roof|landscap|hardscap|lawn|pool|pest|clean|remodel|paint|drywall|handyman|septic|irrigation|heating|tree|garden|nursery/i],
  ['Beauty & barber', /barber|salon|nail|hair|lash|brow|beauty|spa|tattoo|braid/i],
  ['Health & fitness', /dental|dentist|chiropract|fitness|yoga|pilates|barre|wellness|gym|med ?spa/i],
  ['Food & drink', /pizz|diner|bakery|baker|cafe|café|coffee|deli|bagel|restaurant|ice cream|custard|gelato|grill|burger|bbq|sandwich|hoagie|food|kitchen|tea|juice|smoothie|cater|seafood|butcher|market|grocery|bar\b|tavern|wings|chicken|hot dog|cheesesteak|sushi|donut|kava|bistro/i],
  ['Retail', /store|shop|boutique|jewel|antique|gift|florist|vintage|clothing|toy|hardware|liquor|consignment|collectible|tailor|alteration|dry clean|pottery|gallery/i],
  ['Professional', /real estate|insurance|tax|bookkeep|accounting|law|consult|moving|funeral|professional/i],
]

export function industryGroup(industry: string | undefined): string {
  const text = industry || ''
  if (!text.trim()) return 'Other'
  for (const [name, re] of INDUSTRY_GROUPS) if (re.test(text)) return name
  return 'Other'
}

/** "Brick, NJ" -> "NJ". */
export function stateOf(location: string | undefined): string {
  const match = (location || '').match(/\b([A-Z]{2})\b(?:\s+\d{5})?\s*$/)
  return match ? match[1] : ''
}

const has = (v: string | undefined) => Boolean(v && v.trim())

export function siteStatus(p: FilterableProspect): 'none' | 'down' | 'works' | 'unknown' {
  if (p.siteState === 'ok' || p.siteState === 'unreadable') return 'works'
  if (p.siteState === 'dead') return 'down'
  if (p.siteState === 'none') return 'none'
  return has(p.website) ? 'unknown' : 'none'
}

export function matchesFilters(p: FilterableProspect, f: PipelineFilters): boolean {
  if (f.band) {
    if (f.band === 'unscored' ? Boolean(p.icpBand) : p.icpBand !== f.band) return false
  }
  if (f.reach === 'email' && !has(p.email)) return false
  if (f.reach === 'phone' && !has(p.phone)) return false
  if (f.reach === 'both' && !(has(p.email) && has(p.phone))) return false
  if (f.site && siteStatus(p) !== f.site) return false
  if (f.industry && industryGroup(p.industry) !== f.industry) return false
  if (f.state && stateOf(p.location) !== f.state) return false
  return true
}

export function sortProspects<T extends FilterableProspect>(rows: T[], sort: PipelineSort): T[] {
  return rows.slice().sort((a, b) =>
    sort === 'name'
      ? a.business.localeCompare(b.business)
      : (b.icpScore ?? -1) - (a.icpScore ?? -1) || a.business.localeCompare(b.business)
  )
}

/** Options for the industry and state dropdowns, from the rows on screen. */
export function filterOptions(rows: FilterableProspect[]): { industries: string[]; states: string[] } {
  const industries = new Set<string>()
  const states = new Set<string>()
  for (const r of rows) {
    industries.add(industryGroup(r.industry))
    const s = stateOf(r.location)
    if (s) states.add(s)
  }
  return { industries: Array.from(industries).sort(), states: Array.from(states).sort() }
}

export function activeFilterCount(f: PipelineFilters): number {
  return Object.values(f).filter(Boolean).length
}
