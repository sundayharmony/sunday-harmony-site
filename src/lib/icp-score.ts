// ICP scoring v2 (claude/sunday-harmony-icp.md, MC 2026-12-02). Pure code, no AI, no network.
// We sell Google Business pages, websites and an active online presence, so the gap is the main signal.
// 100 points: online gap 45 · reachable 20 · industry 20 · can pay 15.
// Bands (names kept for the code): 'call' = top fit (60+), 'email' = fit, 'no_contact' = not a fit
// (already has a clean website, active Google page and socials), 'disqualified' = closed, chain or unreachable.

export type IcpBand = 'call' | 'email' | 'no_contact' | 'disqualified'
export type IcpOffer = 'business_launch' | 'business_essentials' | 'marketing_partner'

export type IcpInput = {
  industry: string
  business: string
  rating: number | null
  reviewCount: number | null
  businessStatus: string | null // Places: OPERATIONAL | CLOSED_TEMPORARILY | CLOSED_PERMANENTLY
  placeFound: boolean
  photoCount: number | null
  site: 'none' | 'dead' | 'ok' | 'unreadable'
  wrongLink: boolean
  hasViewport: boolean
  https: boolean
  hasBookingOrForm: boolean
  paysForSoftware: boolean
  runsAds: boolean
  email: string | null
  phone: string | null
  /** From the full audit when known; undefined means not checked. */
  hasHours?: boolean
  copyrightYear?: number | null
  socialCount?: number
}

export type IcpResult = {
  score: number
  band: IcpBand
  offer: IcpOffer
  factors: { gap: number; reachable: number; industry: number; canPay: number }
  gaps: string[]
  reasons: string[]
}

const BEST_FIT =
  /hvac|plumb|electric|roof|landscap|hardscap|lawn|pool|pest|cleaning|remodel|painting|drywall|handyman|septic|irrigation|auto repair|auto body|collision|detailing|tint|wrap|transmission|tire|brake|upholster|med ?spa|dental|dentist|chiropract|lash|brow|fitness|pilates|barre|venue|event|catering|wedding|real estate|insurance|tax|bookkeep|moving|funeral|marina|boatyard|boat repair|tree/
const LOWER_FIT =
  /pizz|diner|bakery|bakeshop|baker|coffee|caf[eé]|deli|bagel|ice cream|custard|gelato|hot dog|sandwich|hoagie|sub shop|burger|convenience|grocery|liquor|barber|nail|takeout|carryout|snack|juice|smoothie|tea|donut|wings|cheesesteak|luncheonette|breakfast|farm stand|market stall/
const FRANCHISE =
  /\b(jiffy lube|midas|meineke|firestone|pep boys|valvoline|monro|goodyear|great clips|supercuts|sport clips|fantastic sams|domino'?s|papa john'?s|pizza hut|little caesars|dunkin|starbucks|subway|mcdonald'?s|wendy'?s|burger king|1-800-flowers|servpro|roto-rooter|mr\.? rooter|one hour heating|molly maid|merry maids|massage envy|european wax|orangetheory|planet fitness|anytime fitness|h&r block|jackson hewitt|state farm|allstate|re\/max|keller williams|coldwell banker|century 21)\b/

export function industryTier(industry: string): 20 | 12 | 6 {
  const text = industry.toLowerCase()
  if (BEST_FIT.test(text)) return 20
  if (LOWER_FIT.test(text)) return 6
  return 12
}

const STUB_SITE = /facebook\.com|instagram\.com|linktr\.ee|square\.site|wixsite\.com|webs\.com|booksy\.com|glossgenius\.com|acuityscheduling\.com|vagaro\.com|styleseat\.com|mailchimpsites\.com|godaddysites\.com|jany\.io|yelp\.com|mechanicnet\.com/i

/** A page on someone else's platform (Facebook, booking or free-builder subdomain) is not a real website. */
export function isStubSite(url: string | null | undefined): boolean {
  return Boolean(url && STUB_SITE.test(url))
}

export function isFranchise(business: string): boolean {
  return FRANCHISE.test(business.toLowerCase())
}

export function provenDemand(rating: number | null, reviewCount: number | null): boolean {
  return rating != null && reviewCount != null && rating >= 4.3 && reviewCount >= 30
}

function canPayPoints(input: IcpInput): number {
  let points = 0
  if (provenDemand(input.rating, input.reviewCount)) points += 10
  else if ((input.rating ?? 0) >= 4 && (input.reviewCount ?? 0) >= 10) points += 5
  if (input.paysForSoftware || input.runsAds) points += 5
  return Math.min(15, points)
}

const BOOKING_SOFTWARE =
  /square(up)?\.(com|site)|vagaro|booksy|jobber|housecallpro|housecall pro|mindbody|acuityscheduling|calendly|toasttab|clover\.com|opentable|resy\.com|schedulicity|styleseat|glossgenius|fresha|servicetitan|setmore|getjobber|squarespace scheduling|tock\.com/i
const ADS_SIGNALS = /googleadservices|gtag\(['"]config['"],\s*['"]AW-|AW-\d{6,}|connect\.facebook\.net|fbq\(/i
const BOOKING_OR_FORM = /<form[\s>]|book (now|online|an? appointment)|request (a )?(quote|estimate)|schedule (service|online|now)|get (a )?(free )?(quote|estimate)/i

/** Signals read from a site's HTML. */
export function htmlSignals(html: string): { hasViewport: boolean; hasBookingOrForm: boolean; paysForSoftware: boolean; runsAds: boolean } {
  return {
    hasViewport: /<meta[^>]+name=["']viewport["']/i.test(html),
    hasBookingOrForm: BOOKING_OR_FORM.test(html) || BOOKING_SOFTWARE.test(html),
    paysForSoftware: BOOKING_SOFTWARE.test(html),
    runsAds: ADS_SIGNALS.test(html),
  }
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi
const BAD_EMAIL =
  /\.(png|jpe?g|gif|webp|svg|css|js)$|@(sentry|wixpress|example|domain|yourdomain|email|mystore|yourstore|company|website|test)\.|@(.*\.)?(sentry\.io|wix\.com|squarespace\.com|godaddy\.com|shopify\.com|wordpress\.com|cloudflare\.com|booksy\.com|linktr\.ee|webador\.com|gemfind\.com|squareup\.com|vagaro\.com|styleseat\.com)$|^(noreply|no-reply|donotreply|user|name|email|you|your|example|test)@/i
// Type foundries and font designers whose emails sit inside font files and CSS licences.
const FONT_EMAIL = /impallari|astigma|sansoxygen|micahrich|wweeiihhuuaanngg|indiantypefoundry|latinotype|tyPoland|fontfabric|typetogether|huertatipografica|latinotype|sorkintype|cyreal|vernon adams|fontsquirrel|googlefonts|@(.*)?(fonts?|type|typo|tipo)[a-z-]*\./i

/** Visible text and mailto links only: scripts, styles, comments and data URIs hold font and template emails. */
function contactText(html: string): { mailto: string[]; text: string } {
  const mailto = Array.from(html.matchAll(/href=["']mailto:([^"'?]+)/gi)).map((m) => decodeURIComponent(m[1]).trim().toLowerCase())
  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/url\([^)]*\)/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
  return { mailto, text }
}

export function plausibleContactEmail(email: string): boolean {
  return !BAD_EMAIL.test(email) && !FONT_EMAIL.test(email)
}

/** Picks the best contact email: mailto links first, then visible text; prefers the site's own domain. */
export function pickEmail(html: string, siteHost: string | null): string | null {
  const { mailto, text } = contactText(html)
  const visible = (text.match(EMAIL_RE) || []).map((e) => e.toLowerCase())
  const found = Array.from(new Set([...mailto, ...visible])).filter((e) => /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(e) && plausibleContactEmail(e))
  if (!found.length) return null
  const host = (siteHost || '').replace(/^www\./, '')
  return found.find((e) => host && e.endsWith(`@${host}`)) || found[0]
}

export function bandFor(score: number): IcpBand {
  return score >= 60 ? 'call' : 'email'
}

export function scoreLead(input: IcpInput): IcpResult {
  const reasons: string[] = []
  const gaps: string[] = []
  const year = new Date().getFullYear()
  const siteOk = input.site === 'ok'
  const outdated = siteOk && (!input.hasViewport || !input.https || (input.copyrightYear != null && input.copyrightYear > 0 && input.copyrightYear <= year - 3))
  const weakGoogle = input.placeFound && ((input.photoCount ?? 0) < 10 || input.hasHours === false)
  const fewSocials = input.socialCount != null && input.socialCount < 2

  let gap = 0
  if (!input.placeFound) {
    gaps.push('No Google Business page')
    gap = 45
  } else {
    if (input.site === 'none') { gaps.push('No website'); gap += 35 }
    if (input.site === 'dead') { gaps.push('Website is down'); gap += 35 }
    if (input.wrongLink) { gaps.push('Google listing links to the wrong website'); gap += 35 }
    if (siteOk) {
      if (!input.hasViewport) gaps.push('Website not built for phones')
      if (!input.https) gaps.push('Website not secure (no https)')
      if (outdated && input.copyrightYear && input.copyrightYear <= year - 3) gaps.push(`Website not updated since ${input.copyrightYear}`)
      if (outdated) gap += 25
      if (!input.hasBookingOrForm) { gaps.push('No booking or quote form'); gap += 5 }
    }
    if (input.site === 'unreadable') gap += 5
    if (weakGoogle) { gaps.push(input.hasHours === false ? 'Google profile has no hours' : 'Few photos on Google profile'); gap += 10 }
    if (fewSocials) { gaps.push('Little or no social media'); gap += 5 }
  }
  gap = Math.min(45, gap)

  const reachable = (input.phone ? 12 : 0) + (input.email ? 8 : 0)
  const industry = industryTier(input.industry)
  const canPay = canPayPoints(input)
  const score = gap + reachable + industry + canPay
  let band = bandFor(score)

  if (input.businessStatus && input.businessStatus !== 'OPERATIONAL') {
    band = 'disqualified'
    reasons.push(`Google says ${input.businessStatus.toLowerCase().replace(/_/g, ' ')}`)
  } else if (isFranchise(input.business)) {
    band = 'disqualified'
    reasons.push('Franchise or chain')
  } else if (!input.email && !input.phone) {
    band = 'disqualified'
    reasons.push('No phone or email')
  } else if (gap === 0) {
    band = 'no_contact'
    reasons.push('Already has a working website and Google page; nothing for us to fix')
  }

  const offer: IcpOffer =
    !input.placeFound || input.site === 'none' || input.site === 'dead' || input.wrongLink
      ? 'business_launch'
      : outdated || input.site === 'unreadable'
        ? 'business_essentials'
        : 'marketing_partner'

  return { score, band, offer, factors: { gap, reachable, industry, canPay }, gaps, reasons }
}
