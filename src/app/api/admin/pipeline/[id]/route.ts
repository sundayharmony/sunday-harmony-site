import { NextRequest, NextResponse } from 'next/server'
import { isGoogleWorkspaceConfigured } from '@/lib/google-workspace'
import {
  getMarketingProspect,
  prospectFileSalesPayload,
  prospectVisibleToRole,
  roleMayEditPipeline,
  roleMayUsePipeline,
  saveMarketingProspect,
  stripePaidForProspect,
} from '@/lib/marketing-crm'
import { marketingActor, marketingError } from '@/lib/marketing-http'
import { requireMarketingSession } from '@/lib/stripe-admin-auth'
import { buildAudit, callTalkingPoints, type AuditLead } from '@/lib/icp-audit'
import { getSupabase } from '@/lib/supabase'

export const dynamic = 'force-dynamic'

type Params = { params: Promise<{ id: string }> }

/** Call notes from the lead's audit (plain code from public data). Null when the lead has no ICP data. */
async function talkingPointsFor(id: string) {
  try {
    const { data } = await getSupabase().from('leads').select('id, business, location_text, icp_score, icp_data').eq('id', id).maybeSingle()
    if (!data?.icp_data) return null
    return callTalkingPoints(buildAudit(data as AuditLead))
  } catch {
    return null
  }
}

export async function GET(_req: NextRequest, { params }: Params) {
  const session = await requireMarketingSession()
  if (session instanceof NextResponse) return session
  if (!roleMayUsePipeline(session.user.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  const { id } = await params
  const prospect = await getMarketingProspect(id)
  if (!prospect || !prospectVisibleToRole(prospect, session.user.role)) {
    return NextResponse.json({ error: 'Prospect not found' }, { status: 404 })
  }
  const [sales, talkingPoints] = await Promise.all([prospectFileSalesPayload(prospect), talkingPointsFor(id)])
  return NextResponse.json({
    prospect,
    talkingPoints,
    meetings: sales.meetings,
    meetingHistory: sales.meetingHistory,
    meetingCardState: sales.meetingCardState,
    agreementStatus: sales.agreement.status,
    agreement: sales.agreement,
    workspaceConnected: isGoogleWorkspaceConfigured(),
    stripePaid: await stripePaidForProspect(prospect),
  })
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const session = await requireMarketingSession()
  if (session instanceof NextResponse) return session
  if (!roleMayEditPipeline(session.user.role)) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }
  try {
    const { id } = await params
    const body = await req.json()
    const result = await saveMarketingProspect(id, body, marketingActor(session))
    return NextResponse.json(result)
  } catch (error) {
    return marketingError(error)
  }
}
