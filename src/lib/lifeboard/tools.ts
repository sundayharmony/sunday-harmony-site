/**
 * Life Board connector tools for Sunday Harmony. All read-only.
 * Per CLAUDE.md, no client or credit data goes to an AI: answers carry business names
 * (public data), task titles and counts — never contact names, emails, phones, credit
 * files, SSNs, DOBs, addresses, finances or messages. Funding cases are anonymised.
 */
import { getSupabase, isSupabaseConfigured } from '@/lib/supabase'
import { STAGE_LABELS, stageFromStorage, type PipelineStage } from '@/lib/marketing-pipeline'

type Json = Record<string, unknown>

export interface LifeboardTool {
  name: string
  title: string
  description: string
  inputSchema: Json
  annotations: { readOnlyHint: boolean }
  run(args: Json): Promise<Json>
}

const TZ = 'America/New_York'
/** YYYY-MM-DD in Eastern time. */
export function easternYmd(d = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d)
}
function addDays(ymd: string, n: number): string {
  const d = new Date(`${ymd}T12:00:00Z`)
  d.setUTCDate(d.getUTCDate() + n)
  return d.toISOString().slice(0, 10)
}
/** Start of an Eastern calendar day as an ISO instant (handles EST/EDT). */
function easternDayStartIso(ymd: string): string {
  const probe = new Date(`${ymd}T12:00:00Z`)
  const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', hour12: false }).format(probe))
  const offset = 12 - hour // 5 (EST) or 4 (EDT)
  return new Date(Date.parse(`${ymd}T00:00:00Z`) + offset * 3600_000).toISOString()
}

const CREDIT_WORDS = /\b(credit|funding|fund|dispute|bureau|letters?|round|equifax|experian|transunion|loan|lender|underwriting)\b/i
export function taskArea(title: string): 'credit_funding' | 'marketing_ops' {
  return CREDIT_WORDS.test(title) ? 'credit_funding' : 'marketing_ops'
}

/** Credit/funding to-dos often name the client, so only a generic label leaves the site. */
export function safeTaskTitle(title: string): string {
  return taskArea(title) === 'credit_funding' ? 'Credit / funding task (details on the site)' : title
}

/** Follow-ups worth showing: leads already in conversation, scoring 50+ (CLAUDE.md: under 50 don't contact). */
export function isActionableFollowUp(stage: PipelineStage, score: unknown): boolean {
  if (!['emailed', 'contacted', 'offer_made'].includes(stage)) return false
  return score == null || score === '' || Number(score) >= 50
}

function requireDb() {
  if (!isSupabaseConfigured()) throw new Error('Database not configured')
  return getSupabase()
}

const openTasks: LifeboardTool = {
  name: 'open_tasks',
  title: 'Open tasks and deadlines',
  description:
    'Open and in-progress staff to-dos with priority and due date, soonest first, each tagged marketing_ops or credit_funding. Marketing titles only; credit/funding titles are replaced with a generic label.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
  async run() {
    const { data, error } = await requireDb()
      .from('staff_todos')
      .select('id, title, priority, status, due_date, updated_at')
      .in('status', ['open', 'in_progress'])
      .order('due_date', { ascending: true, nullsFirst: false })
      .limit(200)
    if (error) throw new Error("Couldn't load tasks")
    const today = easternYmd()
    const tasks = (data || []).map((t) => ({
      id: t.id,
      title: safeTaskTitle(String(t.title || '')),
      area: taskArea(String(t.title || '')),
      priority: t.priority,
      status: t.status,
      due_date: t.due_date || null,
      overdue: Boolean(t.due_date && t.due_date < today),
    }))
    return { date: today, count: tasks.length, tasks }
  },
}

const leadActivity: LifeboardTool = {
  name: 'lead_activity',
  title: 'Lead activity',
  description:
    'Marketing outreach for today or this week (Mon to today, Eastern): cold emails sent, leads contacted, leads that moved to Contacted or further (talked to), follow-ups due in the next 7 days for leads already emailed or further and scoring 50+, and the pipeline by stage. Business names only.',
  inputSchema: {
    type: 'object',
    properties: { period: { type: 'string', enum: ['today', 'week'], description: 'Default week' } },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
  async run(args) {
    const sb = requireDb()
    const today = easternYmd()
    const dow = new Date(`${today}T12:00:00Z`).getUTCDay()
    const from = args.period === 'today' ? today : addDays(today, -((dow + 6) % 7))
    const fromIso = easternDayStartIso(from)
    const followUntil = easternDayStartIso(addDays(today, 8))
    const [emails, contacted, moved, follow, all] = await Promise.all([
      sb.from('outreach_attempts').select('id', { count: 'exact', head: true }).eq('outcome', 'accepted').gte('started_at', fromIso),
      sb.from('leads').select('business, pipeline_stage, last_contacted_at').gte('last_contacted_at', fromIso).order('last_contacted_at', { ascending: false }).limit(50),
      sb.from('leads').select('business, pipeline_stage, stage_changed_at').gte('stage_changed_at', fromIso).order('stage_changed_at', { ascending: false }).limit(200),
      sb.from('leads').select('business, pipeline_stage, follow_up_at, prospect_score').not('follow_up_at', 'is', null).lt('follow_up_at', followUntil).order('follow_up_at', { ascending: true }).limit(100),
      sb.from('leads').select('pipeline_stage').eq('lead_type', 'marketing_lead').limit(5000),
    ])
    if (contacted.error || moved.error || follow.error || all.error) throw new Error("Couldn't load leads")
    const label = (s: unknown) => STAGE_LABELS[stageFromStorage(s)]
    const talked: PipelineStage[] = ['contacted', 'offer_made', 'won']
    const pipeline: Record<string, number> = {}
    for (const r of all.data || []) {
      const k = label(r.pipeline_stage)
      pipeline[k] = (pipeline[k] || 0) + 1
    }
    const movedUp = (moved.data || []).filter((r) => talked.includes(stageFromStorage(r.pipeline_stage)))
    const followUps = (follow.data || [])
      .filter((r) => isActionableFollowUp(stageFromStorage(r.pipeline_stage), r.prospect_score))
      .map((r) => ({
        business: String(r.business || 'Unnamed lead'),
        stage: label(r.pipeline_stage),
        follow_up_at: r.follow_up_at,
        overdue: String(r.follow_up_at) < easternDayStartIso(today),
        score: r.prospect_score ?? null,
      }))
    return {
      from,
      to: today,
      cold_emails_sent: emails.error ? null : emails.count ?? 0,
      leads_contacted: (contacted.data || []).length,
      contacted: (contacted.data || []).slice(0, 25).map((r) => ({ business: String(r.business || 'Unnamed lead'), stage: label(r.pipeline_stage), at: r.last_contacted_at })),
      talked_to: movedUp.length,
      talked_to_leads: movedUp.slice(0, 25).map((r) => ({ business: String(r.business || 'Unnamed lead'), stage: label(r.pipeline_stage), at: r.stage_changed_at })),
      follow_ups_due: followUps.length,
      follow_ups: followUps.slice(0, 25),
      pipeline,
    }
  },
}

const fundingPipeline: LifeboardTool = {
  name: 'funding_pipeline',
  title: 'Credit and funding pipeline',
  description:
    'Credit and funding applications by status, plus anonymised cases waiting on review with days waiting. No names or client data.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
  async run() {
    const { data, error } = await requireDb()
      .from('credit_funding_applications')
      .select('id, status, created_at, updated_at')
      .neq('status', 'archived')
      .order('updated_at', { ascending: true })
      .limit(1000)
    if (error) throw new Error("Couldn't load applications")
    const counts: Record<string, number> = {}
    for (const r of data || []) counts[r.status] = (counts[r.status] || 0) + 1
    const now = Date.now()
    const waiting = (data || [])
      .filter((r) => r.status === 'submitted' || r.status === 'under_review')
      .map((r) => ({
        case: 'Case ' + String(r.id).replace(/-/g, '').slice(0, 6).toUpperCase(),
        status: r.status,
        days_waiting: Math.max(0, Math.floor((now - new Date(r.updated_at || r.created_at).getTime()) / 86_400_000)),
      }))
      .sort((a, b) => b.days_waiting - a.days_waiting)
    return { counts, waiting_count: waiting.length, waiting: waiting.slice(0, 50) }
  },
}

/** Mon..today (Eastern) for 'week', the 1st..today for 'month'. */
export function periodStart(period: unknown, today = easternYmd()): string {
  if (period === 'month') return `${today.slice(0, 8)}01`
  const dow = new Date(`${today}T12:00:00Z`).getUTCDay()
  return addDays(today, -((dow + 6) % 7))
}

export const WEEKLY_GOAL = 10_000

const revenue: LifeboardTool = {
  name: 'revenue',
  title: 'Revenue toward the weekly goal',
  description:
    'Money received through Stripe this week (Mon to today, Eastern) or this month: total after refunds, number of payments, the $10K weekly goal, and consultation calls booked. Totals only, no customer details. Payments made outside Stripe are not included.',
  inputSchema: {
    type: 'object',
    properties: { period: { type: 'string', enum: ['week', 'month'], description: 'Default week' } },
    additionalProperties: false,
  },
  annotations: { readOnlyHint: true },
  async run(args) {
    const today = easternYmd()
    const from = periodStart(args.period, today)
    const gte = Math.floor(Date.parse(easternDayStartIso(from)) / 1000)
    let gross = 0
    let refunded = 0
    let payments = 0
    let stripeOk = true
    try {
      const { getStripe } = await import('@/lib/stripe')
      for await (const ch of getStripe().charges.list({ created: { gte }, limit: 100 })) {
        if (ch.status !== 'succeeded' || !ch.paid) continue
        gross += ch.amount
        refunded += ch.amount_refunded || 0
        payments += 1
      }
    } catch {
      stripeOk = false
    }
    let booked: number | null = null
    if (isSupabaseConfigured()) {
      const { count, error } = await getSupabase()
        .from('consultation_bookings')
        .select('id', { count: 'exact', head: true })
        .gte('created_at', easternDayStartIso(from))
        .neq('status', 'cancelled')
      if (!error) booked = count ?? 0
    }
    const total = Math.round(gross - refunded) / 100
    return {
      period: args.period === 'month' ? 'month' : 'week',
      from,
      to: today,
      total: stripeOk ? total : null,
      payments: stripeOk ? payments : null,
      weekly_goal: WEEKLY_GOAL,
      consultations_booked: booked,
      note: stripeOk ? 'Stripe payments only.' : "Couldn't reach Stripe.",
    }
  },
}

/** Only a phone from a public Google listing leaves the site (public business data), never one a person gave us. */
export function publicPhone(r: { phone?: unknown; google_place_id?: unknown }): string | null {
  return r.google_place_id && r.phone ? String(r.phone) : null
}

const callList: LifeboardTool = {
  name: 'call_list',
  title: 'Who to call today',
  description:
    'Marketing leads with a follow-up due today or overdue, already emailed or further and scoring 50+, best first: business name, stage, score, follow-up time, website, and the phone number from their public Google listing when there is one. Marketing leads only.',
  inputSchema: { type: 'object', properties: {}, additionalProperties: false },
  annotations: { readOnlyHint: true },
  async run() {
    const today = easternYmd()
    const { data, error } = await requireDb()
      .from('leads')
      .select('business, pipeline_stage, follow_up_at, prospect_score, phone, website, google_place_id')
      .eq('lead_type', 'marketing_lead')
      .not('follow_up_at', 'is', null)
      .lt('follow_up_at', easternDayStartIso(addDays(today, 1)))
      .order('prospect_score', { ascending: false, nullsFirst: false })
      .limit(100)
    if (error) throw new Error("Couldn't load leads")
    const calls = (data || [])
      .filter((r) => isActionableFollowUp(stageFromStorage(r.pipeline_stage), r.prospect_score))
      .slice(0, 15)
      .map((r) => ({
        business: String(r.business || 'Unnamed lead'),
        stage: STAGE_LABELS[stageFromStorage(r.pipeline_stage)],
        score: r.prospect_score ?? null,
        follow_up_at: r.follow_up_at,
        overdue: String(r.follow_up_at) < easternDayStartIso(today),
        phone: publicPhone(r),
        website: r.website ? String(r.website) : null,
      }))
    return { date: today, count: calls.length, calls }
  },
}

export const LIFEBOARD_TOOLS: LifeboardTool[] = [openTasks, leadActivity, fundingPipeline, revenue, callList]
