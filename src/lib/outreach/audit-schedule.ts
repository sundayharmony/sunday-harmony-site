// Pure send-day, warm-up and status math for the free-audit email sequence.
// Shared by the sender (server) and the Growth desk (client), so no server imports here.

export const WARMUP_START = 75
export const WARMUP_GROWTH = 1.25
export const WARMUP_CEILING = 500
export const BOUNCE_PAUSE_RATE = 0.03
const SEND_DAYS = new Set(['Tue', 'Wed', 'Thu'])

/** Day name and date in Eastern time. */
export function easternDay(at: Date): { weekday: string; date: string } {
  const weekday = at.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/New_York' })
  const date = at.toLocaleDateString('en-CA', { timeZone: 'America/New_York' })
  return { weekday, date }
}

export function isSendDay(at: Date): boolean {
  return SEND_DAYS.has(easternDay(at).weekday)
}

/** Daily cap: 75 on the first send day, +25% per earlier send day, up to the ceiling. */
export function warmupCap(previousSendDays: number): number {
  return Math.min(WARMUP_CEILING, Math.round(WARMUP_START * WARMUP_GROWTH ** previousSendDays))
}

export function shouldPauseForBounces(sent: number, bounced: number): boolean {
  return sent >= 10 && bounced / sent > BOUNCE_PAUSE_RATE
}

/**
 * Bounce sample for one send day: only sends the bounce check has already read.
 * The check reads up to 200 threads per run, so on a bigger day some sends are not
 * read yet; counting them as delivered would understate the bounce rate.
 */
export function checkedBounceSample(rows: Array<{ status: string; bounce_checked_at?: string | null }>): { checked: number; bounced: number } {
  const checked = rows.filter((row) => row.status === 'bounced' || Boolean(row.bounce_checked_at))
  return { checked: checked.length, bounced: checked.filter((row) => row.status === 'bounced').length }
}

export type AuditSendLog = { leadId: string; step: number; status: string; sentAt: string; bounceCheckedAt?: string | null }

export type AuditSenderStatus = {
  state: 'sending' | 'waiting' | 'paused' | 'stopped'
  sendDayToday: boolean
  /** Today if it is a send day, else the next Tue–Thu, e.g. "Tue, Dec 1". */
  nextSendDay: string
  cap: number
  sentToday: number
  /** Leads whose latest audit email is step 1, 2 or 3. */
  steps: [number, number, number]
  leadsEmailed: number
  leadsReplied: number
  lastSendDay: string | null
  lastDaySent: number
  lastDayBounced: number
}

const DAY = 86_400_000

function label(at: Date): string {
  return at.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'America/New_York' })
}

/** What the audit sender did and will do, from its send log. Mirrors runAuditSender's cap and pause rules. */
export function auditSenderStatus(
  rows: AuditSendLog[],
  repliedLeadIds: Set<string>,
  now: Date,
  stopped = false,
  /** Latest audit_sender_resumed event; on or after the last send day it clears the pause. */
  resumedAt: string | null = null
): AuditSenderStatus {
  const today = easternDay(now).date
  const counted = rows.filter((row) => row.status !== 'failed')
  const dayOf = (row: AuditSendLog) => easternDay(new Date(row.sentAt)).date
  const earlierDays = Array.from(new Set(counted.map(dayOf))).filter((d) => d !== today).sort()
  const lastSendDay = earlierDays.at(-1) || null
  const last = lastSendDay ? counted.filter((row) => dayOf(row) === lastSendDay) : []
  const lastDayBounced = last.filter((row) => row.status === 'bounced').length

  const latest = new Map<string, number>()
  for (const row of counted) latest.set(row.leadId, Math.max(latest.get(row.leadId) || 0, row.step))
  const steps: [number, number, number] = [0, 0, 0]
  for (const step of latest.values()) if (step >= 1 && step <= 3) steps[step - 1] += 1

  let next = now
  for (let i = 0; i < 7 && !isSendDay(next); i += 1) next = new Date(next.getTime() + DAY)

  const sendDayToday = isSendDay(now)
  const sample = checkedBounceSample(last.map((row) => ({ status: row.status, bounce_checked_at: row.bounceCheckedAt })))
  const resumed = Boolean(lastSendDay && resumedAt && easternDay(new Date(resumedAt)).date >= lastSendDay)
  const paused = !resumed && shouldPauseForBounces(sample.checked, sample.bounced)
  return {
    state: stopped ? 'stopped' : paused ? 'paused' : sendDayToday ? 'sending' : 'waiting',
    sendDayToday,
    nextSendDay: label(next),
    cap: warmupCap(earlierDays.length),
    sentToday: rows.filter((row) => row.status === 'sent' && dayOf(row) === today).length,
    steps,
    leadsEmailed: latest.size,
    leadsReplied: [...latest.keys()].filter((id) => repliedLeadIds.has(id)).length,
    lastSendDay,
    lastDaySent: last.length,
    lastDayBounced,
  }
}
