import { getSupabase } from '@/lib/supabase'
import { cleanCreditorNames } from '@/lib/dispute-letters/creditor-name-cleanup'
import type {
  CreditIntelligenceReport,
  DisputeSessionListItem,
  DisputeSessionStatus,
  ParsedReport,
} from '@/lib/dispute-letters/types'

export async function listDisputeSessions(adminUserId: string): Promise<DisputeSessionListItem[]> {
  const { data, error } = await getSupabase()
    .from('dispute_sessions')
    .select('*')
    .eq('admin_user_id', adminUserId)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    console.error('listDisputeSessions error:', error)
    return []
  }
  return ((data || []) as DisputeSessionListItem[]).map(cleanSessionRow)
}

export async function listDisputeSessionsForApplication(
  applicationUuid: string
): Promise<DisputeSessionListItem[]> {
  const { data, error } = await getSupabase()
    .from('dispute_sessions')
    .select('*')
    .eq('application_uuid', applicationUuid)
    .order('created_at', { ascending: false })
    .limit(50)

  if (error) {
    console.error('listDisputeSessionsForApplication error:', error)
    return []
  }
  return ((data || []) as DisputeSessionListItem[]).map(cleanSessionRow)
}

export async function getDisputeSession(
  sessionId: string,
  adminUserId: string
): Promise<DisputeSessionListItem | null> {
  const { data, error } = await getSupabase()
    .from('dispute_sessions')
    .select('*')
    .eq('id', sessionId)
    .eq('admin_user_id', adminUserId)
    .maybeSingle()

  if (error) {
    console.error('getDisputeSession error:', error)
    return null
  }
  return data ? cleanSessionRow(data as DisputeSessionListItem) : null
}

export async function getDisputeSessionById(
  sessionId: string
): Promise<DisputeSessionListItem | null> {
  const { data, error } = await getSupabase()
    .from('dispute_sessions')
    .select('*')
    .eq('id', sessionId)
    .maybeSingle()

  if (error) {
    console.error('getDisputeSessionById error:', error)
    return null
  }
  return data ? cleanSessionRow(data as DisputeSessionListItem) : null
}

export async function createDisputeSession(params: {
  id: string
  adminUserId: string
  storagePath: string
  fileName: string
  applicationUuid?: string | null
}): Promise<
  { ok: true; data: DisputeSessionListItem } | { ok: false; error: string }
> {
  const now = new Date().toISOString()
  const row: Record<string, unknown> = {
    id: params.id,
    admin_user_id: params.adminUserId,
    status: 'uploaded',
    storage_path: params.storagePath,
    file_name: params.fileName,
    file_type: '',
    created_at: now,
    updated_at: now,
  }
  if (params.applicationUuid) {
    row.application_uuid = params.applicationUuid
  }

  const { data, error } = await getSupabase()
    .from('dispute_sessions')
    .insert(row)
    .select('*')
    .single()

  if (error) {
    console.error('createDisputeSession error:', error)
    return { ok: false, error: error.message || 'Database insert failed' }
  }
  return { ok: true, data: data as DisputeSessionListItem }
}

export async function updateDisputeSessionStatus(
  sessionId: string,
  status: DisputeSessionStatus,
  errorMessage?: string | null
): Promise<void> {
  const payload: Record<string, unknown> = {
    status,
    updated_at: new Date().toISOString(),
  }
  if (errorMessage !== undefined) payload.error_message = errorMessage

  const { error } = await getSupabase().from('dispute_sessions').update(payload).eq('id', sessionId)
  if (error) console.error('updateDisputeSessionStatus error:', error)
}

/** Mark a dead analysis failed without overwriting a job that already finished. */
export async function failDisputeSessionIfStillAnalyzing(
  sessionId: string,
  errorMessage: string,
  staleBeforeIso: string
): Promise<boolean> {
  const { data, error } = await getSupabase()
    .from('dispute_sessions')
    .update({
      status: 'failed',
      error_message: errorMessage,
      updated_at: new Date().toISOString(),
    })
    .eq('id', sessionId)
    .eq('status', 'analyzing')
    .lte('updated_at', staleBeforeIso)
    .select('id')

  if (error) {
    console.error('failDisputeSessionIfStillAnalyzing error:', error)
    return false
  }
  return Array.isArray(data) && data.length > 0
}

/** Drop a full SSN from the saved report. Letters load it from the intake record. */
export function reportJsonWithoutFullSsn(report: ParsedReport): ParsedReport {
  const digits = (report.consumer?.ssn || '').replace(/\D/g, '')
  if (digits.length < 9) return report
  return { ...report, consumer: { ...report.consumer, ssn: '' } }
}

export async function updateDisputeSessionReport(
  sessionId: string,
  report: ParsedReport,
  fileType?: string
): Promise<void> {
  const stored = reportJsonWithoutFullSsn(report)
  const payload: Record<string, unknown> = {
    report_json: stored,
    status: 'ready',
    error_message: null,
    updated_at: new Date().toISOString(),
  }
  if (fileType) payload.file_type = fileType
  if (stored.credit_intelligence) {
    payload.intelligence_json = stored.credit_intelligence
  }

  const { error } = await getSupabase().from('dispute_sessions').update(payload).eq('id', sessionId)
  if (error) console.error('updateDisputeSessionReport error:', error)
}

/**
 * Persist Credit Intelligence on the dispute session only.
 * Never writes to credit_funding_applications.funding_scores (staff specialist scores).
 */
export async function updateDisputeSessionIntelligence(
  sessionId: string,
  intelligence: CreditIntelligenceReport
): Promise<void> {
  const { data: existing } = await getSupabase()
    .from('dispute_sessions')
    .select('report_json')
    .eq('id', sessionId)
    .maybeSingle()

  const reportJson = (existing?.report_json as ParsedReport | null) || null
  const nextReport = reportJson
    ? reportJsonWithoutFullSsn({ ...reportJson, credit_intelligence: intelligence })
    : null

  const payload: Record<string, unknown> = {
    intelligence_json: intelligence,
    updated_at: new Date().toISOString(),
  }
  if (nextReport) payload.report_json = nextReport

  const { error } = await getSupabase().from('dispute_sessions').update(payload).eq('id', sessionId)
  if (error) console.error('updateDisputeSessionIntelligence error:', error)
}

/** Delete a dispute session row. Related plans/letters cascade via FK. */
export async function deleteDisputeSession(
  sessionId: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const { error } = await getSupabase().from('dispute_sessions').delete().eq('id', sessionId)
  if (error) {
    console.error('deleteDisputeSession error:', error)
    return { ok: false, error: error.message || 'Failed to delete session' }
  }
  return { ok: true }
}

/** Account names in older saved analyses can carry the balance; see creditor-name-cleanup. */
function cleanSessionRow(row: DisputeSessionListItem): DisputeSessionListItem {
  const record = row as DisputeSessionListItem & { report_json?: unknown; intelligence_json?: unknown }
  const report = cleanCreditorNames(record.report_json)
  const intelligence = cleanCreditorNames(record.intelligence_json)
  if (report === record.report_json && intelligence === record.intelligence_json) return row
  return { ...record, report_json: report, intelligence_json: intelligence } as DisputeSessionListItem
}

