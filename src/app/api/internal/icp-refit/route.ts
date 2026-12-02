import { NextRequest, NextResponse } from 'next/server'
import { isStubSite, scoreLead } from '@/lib/icp-score'
import { getSupabase } from '@/lib/supabase'
import { timingSafeStringEqual } from '@/lib/timing-safe'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
export const maxDuration = 120

type Row = {
  id: string
  business: string
  industry: string | null
  email: string | null
  phone: string | null
  website: string | null
  icp_data: Record<string, any> | null
}

/** Re-scores every marketing lead with the current ICP model from data already collected. No network calls. */
export async function GET(request: NextRequest) {
  const header = request.headers.get('authorization')
  const ok = [process.env.CRON_SECRET, process.env.ICP_JOB_SECRET]
    .map((s) => s?.trim())
    .some((s) => Boolean(s) && timingSafeStringEqual(header, `Bearer ${s}`))
  if (!ok) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const db = getSupabase()
  const { data, error } = await db
    .from('leads')
    .select('id, business, industry, email, phone, website, icp_data')
    .eq('lead_type', 'marketing_lead')
    .not('icp_scored_at', 'is', null)
    .limit(2000)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const bands: Record<string, number> = {}
  let failed = 0
  for (const row of (data || []) as Row[]) {
    const d = row.icp_data || {}
    const place = d.place || null
    const audit = d.audit || null
    const site = audit?.site
    const siteUrl: string | null = site?.url || d.siteUrl || row.website || null
    const state: 'none' | 'dead' | 'ok' | 'unreadable' = isStubSite(siteUrl)
      ? 'none'
      : site?.state || (siteUrl ? ((d.gaps || []) as string[]).includes('Website is down') ? 'dead' : 'unreadable' : 'none')
    const result = scoreLead({
      industry: row.industry || '',
      business: row.business,
      rating: audit?.google?.rating ?? place?.rating ?? null,
      reviewCount: audit?.google?.reviews ?? place?.reviewCount ?? null,
      businessStatus: place?.status ?? null,
      placeFound: Boolean(audit?.google?.found ?? place),
      photoCount: audit?.google?.photos ?? place?.photoCount ?? null,
      site: state,
      wrongLink: ((d.gaps || []) as string[]).includes('Google listing links to the wrong website'),
      hasViewport: Boolean(site?.viewport),
      https: Boolean(site?.https),
      hasBookingOrForm: Boolean(site?.form || site?.bookingSoftware),
      paysForSoftware: Boolean(site?.bookingSoftware),
      runsAds: Boolean(site?.adsPixel),
      email: row.email,
      phone: row.phone,
      hasHours: audit?.google ? Boolean(audit.google.hasHours) : undefined,
      copyrightYear: site?.copyrightYear ?? null,
      socialCount: site?.state === 'ok' ? (site.socials || []).length : undefined,
    })
    const { error: e } = await db
      .from('leads')
      .update({ icp_score: result.score, icp_band: result.band, icp_data: { ...d, ...result, place, audit } })
      .eq('id', row.id)
    if (e) failed += 1
    else bands[result.band] = (bands[result.band] || 0) + 1
  }
  return NextResponse.json({ ok: true, scored: (data || []).length - failed, failed, bands })
}
