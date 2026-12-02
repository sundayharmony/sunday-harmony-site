import { NextRequest, NextResponse } from 'next/server'
import { mapWithConcurrency } from '@/lib/dispute-letters/async-pool'
import {
  DAILY_NEW_LEADS,
  DAILY_SEARCHES,
  MONTHLY_SEARCH_CAP,
  cityState,
  evaluatePlace,
  pickSearches,
  searchPlaces,
  type SearchStat,
} from '@/lib/prospector'
import { getSupabase } from '@/lib/supabase'
import { timingSafeStringEqual } from '@/lib/timing-safe'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 300

/** Daily lead finder (Vercel cron). ?dryRun=1 searches and scores but saves nothing. */
export async function GET(request: NextRequest) {
  const header = request.headers.get('authorization')
  const ok = [process.env.CRON_SECRET, process.env.ICP_JOB_SECRET]
    .map((s) => s?.trim())
    .some((s) => Boolean(s) && timingSafeStringEqual(header, `Bearer ${s}`))
  if (!ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const key = (process.env.GOOGLE_PLACES_API_KEY || process.env.GOOGLE_API_KEY || '').trim()
  if (!key) return NextResponse.json({ error: 'Google key not set' }, { status: 500 })
  const dryRun = request.nextUrl.searchParams.get('dryRun') === '1'
  const deadline = Date.now() + 270_000

  const db = getSupabase()
  const monthStart = new Date()
  monthStart.setUTCDate(1)
  monthStart.setUTCHours(0, 0, 0, 0)
  const { data: runs } = await db.from('prospector_runs').select('searches').gte('ran_at', monthStart.toISOString())
  const usedThisMonth = (runs || []).reduce((a, r) => a + (r.searches as number), 0)
  const budget = Math.min(DAILY_SEARCHES, MONTHLY_SEARCH_CAP - usedThisMonth)
  if (budget <= 0) return NextResponse.json({ ok: false, reason: 'monthly_search_cap_reached', usedThisMonth })

  const { data: statRows } = await db.from('prospector_searches').select('trade, city, runs, found, top_fit, last_run_at')
  const searches = pickSearches((statRows || []) as SearchStat[], budget)

  let searchesRun = 0
  let foundTotal = 0
  let newTotal = 0
  let topTotal = 0
  const perSearch: Array<Record<string, unknown>> = []
  for (const s of searches) {
    if (newTotal >= DAILY_NEW_LEADS || Date.now() > deadline) break
    let places
    try {
      places = await searchPlaces(`${s.trade} in ${s.city}`, key)
    } catch (error) {
      perSearch.push({ ...s, error: error instanceof Error ? error.message : 'search_failed' })
      continue
    }
    searchesRun += 1
    const ids = places.map((p) => p.id)
    const { data: existing } = ids.length ? await db.from('leads').select('google_place_id').in('google_place_id', ids) : { data: [] }
    const known = new Set((existing || []).map((r) => r.google_place_id as string))
    const fresh = places.filter((p) => !known.has(p.id) && p.phone)
    const evaluated = await mapWithConcurrency(fresh, 5, async (place) => {
      try {
        return { place, ...(await evaluatePlace(place, s.trade, s.city)) }
      } catch {
        return null
      }
    })
    const fits = evaluated.filter((e): e is NonNullable<typeof e> => Boolean(e) && (e!.result.band === 'call' || e!.result.band === 'email'))
    const keep = fits.sort((a, b) => b.result.score - a.result.score).slice(0, DAILY_NEW_LEADS - newTotal)
    let inserted = 0
    let top = 0
    let withEmail = 0
    if (!dryRun) {
      for (const e of keep) {
        const now = new Date().toISOString()
        const { error } = await db.from('leads').insert({
          first_name: '',
          business: e.place.name,
          industry: e.place.type || s.trade,
          phone: e.place.phone,
          email: e.email,
          website: e.siteUrl || e.place.website,
          location_text: cityState(e.place.address, s.city),
          google_place_id: e.place.id,
          source: 'outbound',
          lead_type: 'marketing_lead',
          status: 'new',
          marketing_lead_status: 'qualified',
          pipeline_stage: 'ready_to_contact',
          discovered_at: now,
          icp_score: e.result.score,
          icp_band: e.result.band,
          icp_scored_at: now,
          icp_data: {
            ...e.result,
            place: { id: e.place.id, name: e.place.name, rating: e.place.rating, reviewCount: e.place.reviews, status: e.place.status, website: e.place.website, phone: e.place.phone, address: e.place.address, photoCount: e.place.photos },
            siteUrl: e.siteUrl,
            siteState: e.siteState,
            emailFound: e.email,
            source: { finder: 'prospector', trade: s.trade, city: s.city, found_at: now },
          },
        })
        if (!error) {
          inserted += 1
          if (e.result.band === 'call') top += 1
          if (e.email) withEmail += 1
        }
      }
      const prev = (statRows || []).find((r) => r.trade === s.trade && r.city === s.city) as (SearchStat & { new_leads?: number; with_email?: number }) | undefined
      await db.from('prospector_searches').upsert(
        {
          trade: s.trade,
          city: s.city,
          runs: (prev?.runs || 0) + 1,
          found: (prev?.found || 0) + fresh.length,
          new_leads: (prev?.new_leads || 0) + inserted,
          top_fit: (prev?.top_fit || 0) + top,
          with_email: (prev?.with_email || 0) + withEmail,
          last_run_at: new Date().toISOString(),
        },
        { onConflict: 'trade,city' }
      )
    } else {
      inserted = keep.length
      top = keep.filter((e) => e.result.band === 'call').length
    }
    foundTotal += fresh.length
    newTotal += inserted
    topTotal += top
    perSearch.push({ ...s, results: places.length, fresh: fresh.length, fits: fits.length, added: inserted, top, withEmail })
  }

  const summary = { details: perSearch, usedThisMonth: usedThisMonth + searchesRun, dryRun }
  // Logged even on dry runs: every search counts against Google's free monthly allowance.
  await db.from('prospector_runs').insert({ searches: searchesRun, found: foundTotal, new_leads: dryRun ? 0 : newTotal, top_fit: dryRun ? 0 : topTotal, summary })
  return NextResponse.json({ ok: true, searches: searchesRun, found: foundTotal, newLeads: newTotal, topFit: topTotal, ...summary })
}
