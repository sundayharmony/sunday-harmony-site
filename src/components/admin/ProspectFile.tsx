'use client'

import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import CloserBilling from '@/components/admin/CloserBilling'
import MeetingJoinList from '@/components/admin/MeetingJoinList'
import ProspectActivity from '@/components/admin/marketing/ProspectActivity'
import { useCallSequence } from '@/components/admin/marketing/CallSequenceBar'
import CallButton from '@/components/admin/marketing/CallButton'
import TalkingPoints from '@/components/admin/marketing/TalkingPoints'
import type { CallTalkingPoints } from '@/lib/icp-audit'
import type { JoinableMeeting } from '@/lib/joinable-meetings'
import { packages } from '@/lib/data'
import { prospectNoteSections } from '@/lib/prospect-notes'
import {
  isProspectAgreementStatus,
  isProspectMeetingCardState,
  type ProspectAgreementCard,
  type ProspectAgreementStatus,
  type ProspectMeetingCardState,
} from '@/lib/prospect-sales-cards'
import {
  CATEGORY_LABELS,
  FIELD_PURPOSES,
  LEAD_SOURCES,
  PROSPECT_CATEGORIES,
  SCORE_FACTORS,
  SOURCE_LABELS,
  STAGE_LABELS,
  canHandOffToRelations,
  canHandOffToSales,
  canSeeCloseSection,
  directCloseSkipsMeetingAndProposal,
  isLeadSource,
  isProspectCategory,
  roleMayRunSalesActions,
  staffPipelineStage,
  staffStageChoices,
  stripeHasConfirmedPayment,
  scoreBandLabel,
  scoreTotal,
  type PipelineStage,
  type ScoreFactors,
} from '@/lib/marketing-pipeline'

type Prospect = {
  id: string
  business: string
  contactName: string
  email: string
  phone: string
  industry: string
  website: string
  location: string
  category: string
  opportunity: string
  recommendedService: string
  scoreFactors: ScoreFactors
  source: string
  lastContactedAt: string | null
  followUpAt: string | null
  stage: PipelineStage
  estimatedValue: number | null
  notes: string
  gmailThreadId: string | null
  driveFolderUrl: string | null
  proposalDocUrl: string | null
  agreementSignedAt: string | null
  handedToSalesAt: string | null
  paymentStatus: string
  servicesPurchased: string
  scope: string
  deliverables: string
  deadline: string
  promises: string
  expectations: string
  creditApplicationId: string | null
  closeMethod: string | null
  consultationBookedAt: string | null
}

const inputClass = 'w-full py-2 px-3 bg-neutral-50 border border-brand-border rounded-lg text-sm'
const headerButtonClass =
  'inline-flex w-full sm:w-auto items-center justify-center px-4 py-2.5 rounded-xl border border-brand-border bg-brand-paper text-sm font-semibold text-brand-text hover:border-accent hover:text-accent transition-colors'

function formatWhen(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleString('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

function formatMoney(value: number | null): string {
  if (value == null || Number.isNaN(value)) return ''
  return value.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })
}

function websiteHref(value: string): string {
  if (/^https?:\/\//i.test(value)) return value
  return `https://${value}`
}

function sourceLabel(source: string): string {
  const key = source === 'inbound' ? 'website' : source
  return isLeadSource(key) ? SOURCE_LABELS[key] : source
}

function InternalNotes({ notes }: { notes: string }) {
  const sections = prospectNoteSections(notes)
  if (!sections) {
    return <Fact label="Internal notes" wide>{notes}</Fact>
  }
  return (
    <div className="sm:col-span-2 rounded-xl border border-brand-border bg-neutral-50 p-3 sm:p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted">Internal notes</p>
      <div className="mt-3 space-y-4">
        {sections.map((section, index) => (
          <div key={`${section.label}-${index}`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-muted">{section.label}</p>
            <p className="mt-1 text-sm leading-6 text-brand-text">{section.body}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function Fact({
  label,
  children,
  wide,
}: {
  label: string
  children?: ReactNode
  wide?: boolean
}) {
  const empty = children == null || children === ''
  return (
    <div className={wide ? 'sm:col-span-2' : undefined}>
      <dt className="text-xs font-semibold uppercase tracking-wide text-brand-muted">{label}</dt>
      <dd className={`mt-1 text-sm break-words whitespace-pre-wrap ${empty ? 'text-brand-muted' : 'text-brand-text'}`}>
        {empty ? 'Not set' : children}
      </dd>
    </div>
  )
}

function localInput(iso: string | null): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function packageDefaults(tier: string): { price: number; priceType: 'one-time' | 'monthly' | 'custom' } {
  const pkg = packages.find((row) => row.tier === tier)
  if (!pkg) return { price: 0, priceType: 'custom' }
  const price = pkg.price != null ? pkg.price : Number((pkg.priceLabel || '').replace(/[^0-9.]/g, '')) || 0
  const priceType =
    pkg.priceSuffix === 'monthly' ? 'monthly' : pkg.priceSuffix === 'one-time' ? 'one-time' : 'custom'
  return { price, priceType }
}

function MeetingScheduleFields({
  meetingAt,
  meetingDuration,
  meetingNotes,
  onMeetingAt,
  onDuration,
  onNotes,
  saving,
  workspaceConnected,
  emailMissing,
  submitLabel,
  onSubmit,
}: {
  meetingAt: string
  meetingDuration: number
  meetingNotes: string
  onMeetingAt: (value: string) => void
  onDuration: (value: number) => void
  onNotes: (value: string) => void
  saving: boolean
  workspaceConnected: boolean
  emailMissing: boolean
  submitLabel: string
  onSubmit: () => void
}) {
  return (
    <>
      <label className="text-sm block">
        Date & time
        <input
          type="datetime-local"
          className={`${inputClass} mt-1`}
          value={meetingAt}
          onChange={(event) => onMeetingAt(event.target.value)}
        />
      </label>
      <label className="text-sm block">
        Duration
        <select
          className={`${inputClass} mt-1`}
          value={meetingDuration}
          onChange={(event) => onDuration(Number(event.target.value))}
        >
          <option value={30}>30 minutes</option>
          <option value={45}>45 minutes</option>
          <option value={60}>60 minutes</option>
        </select>
      </label>
      <label className="text-sm block">
        Notes for the invite
        <textarea
          className={`${inputClass} mt-1`}
          rows={2}
          value={meetingNotes}
          onChange={(event) => onNotes(event.target.value)}
          placeholder="Agenda or dial-in details"
        />
      </label>
      <button
        type="button"
        disabled={saving || !workspaceConnected || !meetingAt}
        onClick={onSubmit}
        className="w-full sm:w-auto px-4 py-2.5 text-sm font-semibold bg-brand-text text-white rounded-lg disabled:opacity-60"
      >
        {submitLabel}
      </button>
      {emailMissing ? (
        <p className="text-xs text-brand-muted">Add an email so the invite can go to the prospect.</p>
      ) : null}
    </>
  )
}

export default function ProspectFile({ id }: { id: string }) {
  const [prospect, setProspect] = useState<Prospect | null>(null)
  const [workspaceConnected, setWorkspaceConnected] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [role, setRole] = useState<string | null>(null)
  const [meetingAt, setMeetingAt] = useState('')
  const [meetingDuration, setMeetingDuration] = useState(30)
  const [meetingNotes, setMeetingNotes] = useState('')
  const [agreementTier, setAgreementTier] = useState('')
  const [agreementPrice, setAgreementPrice] = useState('')
  const [agreementPriceType, setAgreementPriceType] = useState<'one-time' | 'monthly' | 'custom'>('one-time')
  const [meetings, setMeetings] = useState<JoinableMeeting[]>([])
  const [meetingCardState, setMeetingCardState] = useState<ProspectMeetingCardState>('none')
  const [agreementStatus, setAgreementStatus] = useState<ProspectAgreementStatus>('none')
  const [agreementCard, setAgreementCard] = useState<ProspectAgreementCard>({ status: 'none' })
  const [rescheduleOpen, setRescheduleOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState<Prospect | null>(null)
  const [stripePaid, setStripePaid] = useState(false)
  const [talkingPoints, setTalkingPoints] = useState<CallTalkingPoints | null>(null)

  function applyProspect(next: Prospect) {
    setProspect(next)
    if (!agreementTier) {
      const tier =
        packages.find((pkg) => pkg.tier === next.servicesPurchased)?.tier
        || packages.find((pkg) => pkg.tier === next.recommendedService)?.tier
        || packages[0]?.tier
        || ''
      if (tier) {
        setAgreementTier(tier)
        const defaults = packageDefaults(tier)
        setAgreementPrice(String(defaults.price || ''))
        setAgreementPriceType(defaults.priceType)
      }
    }
  }

  useEffect(() => {
    void fetch('/api/auth/session')
      .then((res) => res.json())
      .then((data) => setRole(typeof data?.user?.role === 'string' ? data.user.role : null))
      .catch(() => setRole(null))
  }, [])

  useEffect(() => {
    void (async () => {
      let res: Response
      try {
        res = await fetch(`/api/admin/pipeline/${id}`)
      } catch {
        setError('Could not open this prospect. Check your connection and refresh.')
        return
      }
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Could not open this prospect.')
        return
      }
      applyProspect(data.prospect)
      setMeetings(Array.isArray(data.meetings) ? data.meetings : [])
      setMeetingCardState(isProspectMeetingCardState(data.meetingCardState) ? data.meetingCardState : 'none')
      setAgreementStatus(isProspectAgreementStatus(data.agreementStatus) ? data.agreementStatus : 'none')
      setAgreementCard(
        data.agreement && isProspectAgreementStatus(data.agreement.status)
          ? data.agreement
          : { status: isProspectAgreementStatus(data.agreementStatus) ? data.agreementStatus : 'none' }
      )
      setWorkspaceConnected(Boolean(data.workspaceConnected))
      setStripePaid(Boolean(data.stripePaid))
      setTalkingPoints(data.talkingPoints || null)
    })()
  }, [id])

  const callList = useCallSequence(id)

  const stage = prospect?.stage
  const closerRole = roleMayRunSalesActions(role)
  useEffect(() => {
    if (!closerRole || stage !== 'won' || stripePaid) return
    let cancelled = false
    async function refreshPaid() {
      const res = await fetch(`/api/admin/pipeline/${id}/billing`)
      const data = await res.json().catch(() => ({}))
      if (!cancelled && res.ok && stripeHasConfirmedPayment(data.client)) setStripePaid(true)
    }
    const timer = window.setInterval(() => { void refreshPaid() }, 15000)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [closerRole, id, stage, stripePaid])

  if (error && !prospect) return <p className="text-sm text-brand-red">{error}</p>
  if (!prospect) return <p className="text-sm text-brand-muted">Loading prospect…</p>

  const total = scoreTotal(prospect.scoreFactors)
  const isSales = roleMayRunSalesActions(role)
  const isProcurement = role === 'lead_procurement'
  const directClose = directCloseSkipsMeetingAndProposal({
    lastContactedAt: prospect.lastContactedAt,
    handedToSalesAt: prospect.handedToSalesAt,
    agreementSigned: Boolean(prospect.agreementSignedAt),
    stripePaid,
  })
  const showClose = canSeeCloseSection(role, stripePaid)
  const showScore = role === 'admin' || isProcurement

  function patch(partial: Partial<Prospect>) {
    setProspect((current) => (current ? { ...current, ...partial } : current))
  }

  function startEdit() {
    if (!prospect) return
    setDraft(prospect)
    setEditing(true)
    setNotice('')
  }

  function cancelEdit() {
    if (draft) setProspect(draft)
    setDraft(null)
    setEditing(false)
    setError('')
    setNotice('')
  }

  async function save(nextProspect?: Prospect, options?: { keepEditing?: boolean }) {
    const current = nextProspect || prospect
    if (!current) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/admin/pipeline/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...current,
          followUpAt: current.followUpAt ? new Date(current.followUpAt).toISOString() : '',
          agreementSigned: Boolean(current.agreementSignedAt),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not save')
      applyProspect(data.prospect)
      if (!options?.keepEditing) {
        setEditing(false)
        setDraft(null)
      }
      setNotice(data.warning || 'Saved.')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save')
    } finally {
      setSaving(false)
    }
  }

  function changeStage(stage: PipelineStage) {
    if (!prospect) return
    const next = { ...prospect, stage }
    setProspect(next)
    if (!editing) void save(next, { keepEditing: false })
  }

  async function post(path: string, payload?: unknown) {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch(path, {
        method: 'POST',
        headers: payload ? { 'Content-Type': 'application/json' } : undefined,
        body: payload ? JSON.stringify(payload) : undefined,
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Request failed')
      if (data.prospect) applyProspect(data.prospect)
      if (Array.isArray(data.meetings)) setMeetings(data.meetings)
      if (isProspectMeetingCardState(data.meetingCardState)) setMeetingCardState(data.meetingCardState)
      if (isProspectAgreementStatus(data.agreementStatus)) setAgreementStatus(data.agreementStatus)
      if (data.agreement && isProspectAgreementStatus(data.agreement.status)) setAgreementCard(data.agreement)
      if (data.meetLink) {
        setMeetingCardState('upcoming')
        setRescheduleOpen(false)
        setNotice('Meeting scheduled. Join it from the list on this page.')
      } else if (data.documentNumber) {
        setAgreementStatus('sent')
        setAgreementCard((current) => ({
          ...current,
          status: 'sent',
          documentNumber: String(data.documentNumber),
        }))
        setNotice(`Agreement ${data.documentNumber} emailed to the prospect.`)
      } else {
        setNotice(data.replied ? 'The business replied.' : 'Done.')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Request failed')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-5">
      {callList.bar}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <Link href="/admin/marketing?view=pipeline" className="text-xs font-semibold text-accent hover:underline">← Marketing</Link>
          <h1 className="font-serif text-3xl font-extrabold text-brand-text mt-2">{prospect.business}</h1>
          <p className="text-sm text-brand-muted">{prospect.contactName || 'Decision-maker not set'} · {scoreBandLabel(total)} ({total}/10)</p>
        </div>
        <div className="flex flex-col gap-2 w-full sm:w-auto sm:flex-row">
          {editing ? (
            <button type="button" onClick={cancelEdit} className={headerButtonClass}>
              Cancel
            </button>
          ) : (
            <button type="button" onClick={startEdit} className={headerButtonClass}>
              Edit
            </button>
          )}
          {isSales && (
            <Link href="/admin/sales-kit" className={`${headerButtonClass} gap-2`}>
              💼 Sales Kit
            </Link>
          )}
        </div>
      </div>
      {error && <p className="text-sm text-brand-red">{error}</p>}
      {notice && <p className="text-sm text-brand-muted">{notice}</p>}
      {!workspaceConnected && (
        <p className="text-sm text-brand-muted bg-brand-paper border border-brand-border rounded-lg px-3 py-2">
          Google Workspace is not connected. Saving still works. Paste a proposal link to finish a handoff. Mail, Calendar, Drive, and Contacts turn on after the sales mailbox token is set.
        </p>
      )}

      <section className="bg-brand-paper border border-brand-border rounded-xl p-4 sm:p-5 space-y-5">
        <label className="text-sm block pb-4 border-b border-brand-border">
          <span className="font-medium">Pipeline stage</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.stage}</span>
          <select
            className={`${inputClass} sm:max-w-xs`}
            data-testid="pipeline-stage-select"
            value={staffPipelineStage(prospect.stage)}
            disabled={saving}
            onChange={(event) => changeStage(event.target.value as PipelineStage)}
          >
            {staffStageChoices(role, prospect.stage).map((stage) => (
              <option key={stage} value={stage}>{STAGE_LABELS[stage]}</option>
            ))}
          </select>
        </label>

        {editing ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <label className="text-sm">
          <span className="font-medium">Business name</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.business}</span>
          <input className={inputClass} value={prospect.business} onChange={(event) => patch({ business: event.target.value })} />
        </label>
        <label className="text-sm">
          <span className="font-medium">Contact person</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.contact}</span>
          <input className={inputClass} value={prospect.contactName} onChange={(event) => patch({ contactName: event.target.value })} />
        </label>
        <label className="text-sm">
          <span className="font-medium">Email</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.email}</span>
          <input type="email" className={inputClass} value={prospect.email} onChange={(event) => patch({ email: event.target.value })} />
        </label>
        <label className="text-sm">
          <span className="font-medium">Phone</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.phone}</span>
          <input className={inputClass} value={prospect.phone} onChange={(event) => patch({ phone: event.target.value })} />
        </label>
        <label className="text-sm">
          <span className="font-medium">Industry</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.industry}</span>
          <input className={inputClass} value={prospect.industry} onChange={(event) => patch({ industry: event.target.value })} />
        </label>
        <label className="text-sm">
          <span className="font-medium">Website</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.website}</span>
          <input className={inputClass} value={prospect.website} onChange={(event) => patch({ website: event.target.value })} />
        </label>
        <label className="text-sm">
          <span className="font-medium">Location</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.location}</span>
          <input className={inputClass} value={prospect.location} onChange={(event) => patch({ location: event.target.value })} />
        </label>
        <label className="text-sm">
          <span className="font-medium">Prospect category</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.category}</span>
          <select className={inputClass} value={prospect.category} onChange={(event) => patch({ category: event.target.value })}>
            <option value="">Not set</option>
            {PROSPECT_CATEGORIES.map((category) => (
              <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium">Lead source</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.source}</span>
          <select className={inputClass} value={prospect.source === 'inbound' ? 'website' : prospect.source} onChange={(event) => patch({ source: event.target.value })}>
            {LEAD_SOURCES.filter((source) => source !== 'inbound').map((source) => (
              <option key={source} value={source}>{SOURCE_LABELS[source]}</option>
            ))}
          </select>
        </label>
        <label className="text-sm">
          <span className="font-medium">Follow-up</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.followUp}</span>
          <input
            type="datetime-local"
            data-testid="follow-up-input"
            className={inputClass}
            value={localInput(prospect.followUpAt)}
            onChange={(event) => patch({ followUpAt: event.target.value ? new Date(event.target.value).toISOString() : null })}
          />
        </label>
        <label className="text-sm">
          <span className="font-medium">Estimated value</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.value}</span>
          <input
            className={inputClass}
            inputMode="decimal"
            value={prospect.estimatedValue ?? ''}
            onChange={(event) => patch({ estimatedValue: event.target.value === '' ? null : Number(event.target.value) })}
          />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="font-medium">Marketing opportunity</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.opportunity}</span>
          <textarea className={inputClass} rows={2} value={prospect.opportunity} onChange={(event) => patch({ opportunity: event.target.value })} />
        </label>
        <label className="text-sm sm:col-span-2">
          <span className="font-medium">Recommended service</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.service}</span>
          <input className={inputClass} value={prospect.recommendedService} onChange={(event) => patch({ recommendedService: event.target.value })} />
        </label>
        {showScore && (
          <fieldset className="sm:col-span-2">
            <legend className="text-sm font-medium">Prospect score</legend>
            <p className="text-xs text-brand-muted mb-2">{FIELD_PURPOSES.score}. Each factor is 0–2.</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {SCORE_FACTORS.map((factor) => (
                <label key={factor.key} className="text-xs text-brand-muted">
                  {factor.label}
                  <input
                    type="number"
                    min={0}
                    max={2}
                    className={`${inputClass} mt-1`}
                    value={prospect.scoreFactors[factor.key]}
                    onChange={(event) => patch({
                      scoreFactors: { ...prospect.scoreFactors, [factor.key]: Number(event.target.value) },
                    })}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <label className="text-sm sm:col-span-2">
          <span className="font-medium">Internal notes</span>
          <span className="block text-xs text-brand-muted mb-1">{FIELD_PURPOSES.notes}</span>
          <textarea className={`${inputClass} leading-6`} rows={12} value={prospect.notes} onChange={(event) => patch({ notes: event.target.value })} />
        </label>
        <p className="text-xs text-brand-muted sm:col-span-2">
          Last outreach: {prospect.lastContactedAt ? new Date(prospect.lastContactedAt).toLocaleString() : 'None yet'}
        </p>
        <div className="sm:col-span-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => void save()} disabled={saving} className="px-4 py-2 text-sm font-semibold bg-brand-text text-white rounded-lg disabled:opacity-60">
            {saving ? 'Saving…' : 'Save prospect'}
          </button>
          {canHandOffToSales(role, prospect.stage) && (
            <button type="button" disabled={saving} onClick={() => void post(`/api/admin/pipeline/${id}/handoff`, { target: 'sales_closer' })} className="px-4 py-2 text-sm font-semibold border border-brand-border rounded-lg disabled:opacity-60">
              Hand to sales
            </button>
          )}
        </div>
        </div>
        ) : (
        <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
          <Fact label="Business name">{prospect.business}</Fact>
          <Fact label="Contact person">{prospect.contactName}</Fact>
          <Fact label="Email">
            {prospect.email ? <a className="text-accent hover:underline" href={`mailto:${prospect.email}`}>{prospect.email}</a> : ''}
          </Fact>
          <Fact label="Phone">
            {prospect.phone ? <CallButton phone={prospect.phone} className="inline-flex text-accent hover:underline">{prospect.phone}</CallButton> : ''}
          </Fact>
          <Fact label="Industry">{prospect.industry}</Fact>
          <Fact label="Website">
            {prospect.website ? (
              <a className="text-accent hover:underline" href={websiteHref(prospect.website)} target="_blank" rel="noreferrer">
                {prospect.website}
              </a>
            ) : ''}
          </Fact>
          <Fact label="Location">{prospect.location}</Fact>
          <Fact label="Prospect category">{isProspectCategory(prospect.category) ? CATEGORY_LABELS[prospect.category] : prospect.category}</Fact>
          <Fact label="Lead source">{sourceLabel(prospect.source)}</Fact>
          <Fact label="Follow-up">{formatWhen(prospect.followUpAt)}</Fact>
          <Fact label="Estimated value">{formatMoney(prospect.estimatedValue)}</Fact>
          <Fact label="Marketing opportunity" wide>{prospect.opportunity}</Fact>
          <Fact label="Recommended service" wide>{prospect.recommendedService}</Fact>
          {showScore && (
            <div className="sm:col-span-2">
              <dt className="text-xs font-semibold uppercase tracking-wide text-brand-muted">Prospect score</dt>
              <dd className="mt-1 text-sm text-brand-text">{scoreBandLabel(total)} ({total}/10)</dd>
              <ul className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                {SCORE_FACTORS.map((factor) => (
                  <li key={factor.key} className="flex justify-between gap-3 text-sm text-brand-muted">
                    <span>{factor.label}</span>
                    <span className="font-medium text-brand-text tabular-nums">{prospect.scoreFactors[factor.key]}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <InternalNotes notes={prospect.notes} />
          <Fact label="Last outreach" wide>{prospect.lastContactedAt ? formatWhen(prospect.lastContactedAt) : 'None yet'}</Fact>
          {canHandOffToSales(role, prospect.stage) && (
            <div className="sm:col-span-2">
              <button type="button" disabled={saving} onClick={() => void post(`/api/admin/pipeline/${id}/handoff`, { target: 'sales_closer' })} className="px-4 py-2 text-sm font-semibold border border-brand-border rounded-lg disabled:opacity-60">
                Hand to sales
              </button>
            </div>
          )}
        </dl>
        )}
      </section>

      <section className="bg-brand-paper border border-brand-border rounded-xl p-4 sm:p-5">
        <h2 className="text-sm font-bold text-brand-text mb-3">Calls and notes</h2>
        <div className="mb-4"><TalkingPoints points={talkingPoints} /></div>
        <ProspectActivity
          prospectId={prospect.id}
          canEdit={role === 'admin' || role === 'sales_closer' || role === 'lead_procurement'}
          phone={prospect.phone}
          onLogged={(result, type) => {
            if (result.prospect) {
              patch({ stage: result.prospect.stage as PipelineStage, followUpAt: result.prospect.followUpAt })
            }
            if (type === 'call') callList.afterCall()
          }}
        />
      </section>

      {isSales && (
        <section className="rounded-2xl border border-accent/20 bg-gradient-to-br from-accent-soft/40 to-white p-4 sm:p-5 space-y-5">
          <div>
            <h2 className="text-sm font-bold text-brand-text">Sales actions</h2>
            <p className="text-xs text-brand-muted mt-1">
              Email an Uncontacted lead, then mark Contacted if the call is not answered. Bill when they accept and pay. A meeting and a proposal are optional once the agreement is signed and the invoice is sent and paid.
            </p>
          </div>
          <label className="block text-sm max-w-xs">
            Consultation booked
            <input
              type="date"
              className={`${inputClass} mt-1`}
              value={prospect.consultationBookedAt ? prospect.consultationBookedAt.slice(0, 10) : ''}
              onChange={(event) => {
                const value = event.target.value
                const next = {
                  ...prospect,
                  consultationBookedAt: value ? `${value}T12:00:00.000Z` : null,
                }
                setProspect(next)
                void save(next)
              }}
            />
          </label>
          <p className="text-xs text-brand-muted">Leave this empty until a consultation is actually booked. The KPI stays at 0.</p>

          {meetingCardState === 'upcoming' ? (
            <div className="rounded-xl border border-brand-border bg-brand-paper p-4 space-y-3 w-full min-w-0">
              <h3 className="text-sm font-semibold text-brand-text">Scheduled meeting</h3>
              <MeetingJoinList
                meetings={meetings}
                empty="The Meet link shows here once the consultation is booked."
              />
              <button
                type="button"
                onClick={() => setRescheduleOpen((open) => !open)}
                className="text-sm font-semibold text-accent hover:underline"
                aria-expanded={rescheduleOpen}
              >
                {rescheduleOpen ? 'Cancel reschedule' : 'Reschedule'}
              </button>
              {rescheduleOpen ? (
                <div className="space-y-3 border-t border-brand-border pt-3">
                  <MeetingScheduleFields
                    meetingAt={meetingAt}
                    meetingDuration={meetingDuration}
                    meetingNotes={meetingNotes}
                    onMeetingAt={setMeetingAt}
                    onDuration={setMeetingDuration}
                    onNotes={setMeetingNotes}
                    saving={saving}
                    workspaceConnected={workspaceConnected}
                    emailMissing={!prospect.email}
                    submitLabel="Save new time"
                    onSubmit={() => void post(`/api/admin/pipeline/${id}/meeting`, {
                      startsAt: new Date(meetingAt).toISOString(),
                      durationMinutes: meetingDuration,
                      notes: meetingNotes,
                    })}
                  />
                </div>
              ) : null}
            </div>
          ) : null}

          <div className={`flex flex-col gap-4 ${meetingCardState === 'none' && agreementStatus === 'none' ? 'lg:grid lg:grid-cols-2' : ''}`}>
            {meetingCardState === 'none' ? (
              <div data-testid="schedule-meeting-card" className="rounded-xl border border-brand-border bg-brand-paper p-4 space-y-3 w-full min-w-0">
                <h3 className="text-sm font-semibold text-brand-text">Schedule meeting</h3>
                <p className="text-xs text-brand-muted">Optional when this lead is already contacted, the agreement is signed, and the invoice is sent and paid.</p>
                <MeetingScheduleFields
                  meetingAt={meetingAt}
                  meetingDuration={meetingDuration}
                  meetingNotes={meetingNotes}
                  onMeetingAt={setMeetingAt}
                  onDuration={setMeetingDuration}
                  onNotes={setMeetingNotes}
                  saving={saving}
                  workspaceConnected={workspaceConnected}
                  emailMissing={!prospect.email}
                  submitLabel="Schedule meeting"
                  onSubmit={() => void post(`/api/admin/pipeline/${id}/meeting`, {
                    startsAt: new Date(meetingAt).toISOString(),
                    durationMinutes: meetingDuration,
                    notes: meetingNotes,
                  })}
                />
              </div>
            ) : null}

            {agreementStatus === 'signed' ? (
              <div className="rounded-xl border border-brand-border bg-brand-paper p-4 space-y-3 w-full min-w-0">
                <h3 className="text-sm font-semibold text-brand-text">Agreement signed</h3>
                <dl className="grid grid-cols-1 gap-3">
                  {agreementCard.documentNumber ? (
                    <Fact label="Document">{agreementCard.documentNumber}</Fact>
                  ) : null}
                  {agreementCard.signedAt ? (
                    <Fact label="Signed">{formatWhen(agreementCard.signedAt)}</Fact>
                  ) : (
                    <Fact label="Signed">Yes</Fact>
                  )}
                </dl>
                {agreementCard.href ? (
                  <a href={agreementCard.href} className="text-sm font-semibold text-accent hover:underline" target="_blank" rel="noreferrer">
                    Open agreement
                  </a>
                ) : null}
              </div>
            ) : agreementStatus === 'sent' ? (
              <div className="rounded-xl border border-brand-border bg-brand-paper p-4 space-y-3 w-full min-w-0">
                <h3 className="text-sm font-semibold text-brand-text">Send agreement</h3>
                <p className="text-sm text-brand-text">Agreement sent, awaiting signature</p>
                {agreementCard.documentNumber ? (
                  <p className="text-xs text-brand-muted">{agreementCard.documentNumber}</p>
                ) : null}
                {agreementCard.href ? (
                  <a href={agreementCard.href} className="text-sm font-semibold text-accent hover:underline" target="_blank" rel="noreferrer">
                    Open agreement
                  </a>
                ) : null}
              </div>
            ) : (
              <div data-testid="send-agreement-card" className="rounded-xl border border-brand-border bg-brand-paper p-4 space-y-3 w-full min-w-0">
                <h3 className="text-sm font-semibold text-brand-text">Send agreement</h3>
                <label className="text-sm block">
                  Package
                  <select
                    className={`${inputClass} mt-1`}
                    value={agreementTier}
                    onChange={(event) => {
                      const tier = event.target.value
                      setAgreementTier(tier)
                      const defaults = packageDefaults(tier)
                      setAgreementPrice(String(defaults.price || ''))
                      setAgreementPriceType(defaults.priceType)
                    }}
                  >
                    {packages.map((pkg) => (
                      <option key={pkg.tier} value={pkg.tier}>{pkg.tier}</option>
                    ))}
                  </select>
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="text-sm block">
                    Price
                    <input
                      className={`${inputClass} mt-1`}
                      inputMode="decimal"
                      value={agreementPrice}
                      onChange={(event) => setAgreementPrice(event.target.value)}
                    />
                  </label>
                  <label className="text-sm block">
                    Billing
                    <select
                      className={`${inputClass} mt-1`}
                      value={agreementPriceType}
                      onChange={(event) => setAgreementPriceType(event.target.value as 'one-time' | 'monthly' | 'custom')}
                    >
                      <option value="one-time">One-time</option>
                      <option value="monthly">Monthly</option>
                      <option value="custom">Custom</option>
                    </select>
                  </label>
                </div>
                <button
                  type="button"
                  disabled={saving || !agreementTier || !prospect.email || !prospect.contactName}
                  onClick={() => void post(`/api/admin/pipeline/${id}/agreement`, {
                    packageTier: agreementTier,
                    packagePrice: Number(agreementPrice) || 0,
                    priceType: agreementPriceType,
                    customScope: prospect.scope,
                  })}
                  className="w-full sm:w-auto px-4 py-2.5 text-sm font-semibold bg-accent text-white rounded-lg disabled:opacity-60"
                >
                  Send agreement
                </button>
                <p className="text-xs text-brand-muted">
                  Emails a secure signing link. Or open the{' '}
                  <Link href="/admin/sales-kit/agreement/new" className="text-accent hover:underline">full agreement form</Link>
                  {' '}in Sales Kit.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {isSales && prospect.stage === 'won' && (
        <CloserBilling
          prospectId={prospect.id}
          business={prospect.business}
          servicesPurchased={prospect.servicesPurchased}
          paymentStatus={prospect.paymentStatus}
          onBillingChange={(client) => {
            if (stripeHasConfirmedPayment(client)) setStripePaid(true)
          }}
        />
      )}

      {showClose && (
        <section className="bg-brand-paper border border-brand-border rounded-xl p-4 sm:p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-brand-text">Close</h2>
            <p className="text-xs text-brand-muted mt-1">
              {directClose
                ? 'Stripe confirmed the invoice is paid and the agreement is signed. This close does not need a meeting or a proposal.'
                : 'Stripe confirmed payment. Fill this in for the handoff to client relations. A proposal is not required when you contacted this lead and the agreement is signed.'}
            </p>
          </div>
          {editing ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="text-sm">Services purchased<input className={`${inputClass} mt-1`} value={prospect.servicesPurchased} onChange={(event) => patch({ servicesPurchased: event.target.value })} /></label>
              <label className="text-sm">Payment status<input className={`${inputClass} mt-1`} value={prospect.paymentStatus} onChange={(event) => patch({ paymentStatus: event.target.value })} /></label>
              <label className="text-sm sm:col-span-2">Scope<textarea className={`${inputClass} mt-1`} rows={2} value={prospect.scope} onChange={(event) => patch({ scope: event.target.value })} /></label>
              <label className="text-sm">Deliverables<input className={`${inputClass} mt-1`} value={prospect.deliverables} onChange={(event) => patch({ deliverables: event.target.value })} /></label>
              <label className="text-sm">Deadline<input className={`${inputClass} mt-1`} value={prospect.deadline} onChange={(event) => patch({ deadline: event.target.value })} /></label>
              <label className="text-sm">Promises<textarea className={`${inputClass} mt-1`} rows={2} value={prospect.promises} onChange={(event) => patch({ promises: event.target.value })} /></label>
              <label className="text-sm">Expectations<textarea className={`${inputClass} mt-1`} rows={2} value={prospect.expectations} onChange={(event) => patch({ expectations: event.target.value })} /></label>
              <label className="text-sm flex items-center gap-2 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={Boolean(prospect.closeMethod)}
                  onChange={(event) => patch({ closeMethod: event.target.checked ? 'nonstandard' : null })}
                />
                Closed without proposal (skipped standard flow)
              </label>
              <label className="text-sm sm:col-span-2">
                Proposal / agreement link
                <span className="block text-xs text-brand-muted mb-1">Filled automatically when you send an agreement, or paste a Google Doc link.</span>
                <input className={inputClass} value={prospect.proposalDocUrl || ''} onChange={(event) => patch({ proposalDocUrl: event.target.value || null })} />
              </label>
              <label className="text-sm flex items-center gap-2 sm:col-span-2">
                <input
                  type="checkbox"
                  checked={Boolean(prospect.agreementSignedAt)}
                  onChange={(event) => patch({ agreementSignedAt: event.target.checked ? new Date().toISOString() : null })}
                />
                Agreement signed
              </label>
              <div className="sm:col-span-2">
                <button type="button" disabled={saving} onClick={() => void save()} className="px-4 py-2 text-sm font-semibold border border-brand-border rounded-lg">Save close details</button>
              </div>
            </div>
          ) : (
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-4">
              <Fact label="Services purchased">{prospect.servicesPurchased}</Fact>
              <Fact label="Payment status">{prospect.paymentStatus}</Fact>
              <Fact label="Scope" wide>{prospect.scope}</Fact>
              <Fact label="Deliverables">{prospect.deliverables}</Fact>
              <Fact label="Deadline">{prospect.deadline}</Fact>
              <Fact label="Promises">{prospect.promises}</Fact>
              <Fact label="Expectations">{prospect.expectations}</Fact>
              <Fact label="Close method" wide>{directClose ? 'Closed without a meeting or proposal' : prospect.closeMethod ? 'Closed without proposal' : ''}</Fact>
              <Fact label="Proposal / agreement" wide>
                {prospect.proposalDocUrl ? (
                  <a href={prospect.proposalDocUrl} className="text-accent hover:underline" target="_blank" rel="noreferrer">Open proposal / agreement</a>
                ) : ''}
              </Fact>
              <Fact label="Agreement signed">{prospect.agreementSignedAt ? 'Yes' : 'No'}</Fact>
            </dl>
          )}
          <div className="flex flex-wrap gap-2">
            {!directClose && (
            <button
              type="button"
              disabled={saving || !workspaceConnected}
              onClick={() => void post(`/api/admin/pipeline/${id}/proposal`, {
                service: prospect.recommendedService,
                price: prospect.estimatedValue != null ? String(prospect.estimatedValue) : '',
                scope: prospect.scope,
                deadline: prospect.deadline,
              })}
              className="px-4 py-2 text-sm font-semibold bg-accent text-white rounded-lg disabled:opacity-60"
            >
              Create proposal Doc
            </button>
            )}
            {canHandOffToRelations(role, prospect.stage) && (
              <button type="button" disabled={saving} onClick={() => void post(`/api/admin/pipeline/${id}/handoff`, { target: 'client_relations' })} className="px-4 py-2 text-sm font-semibold bg-brand-text text-white rounded-lg disabled:opacity-60">
                Hand to client relations
              </button>
            )}
            {prospect.driveFolderUrl && (
              <a href={prospect.driveFolderUrl} className="px-4 py-2 text-sm font-semibold text-accent hover:underline" target="_blank" rel="noreferrer">Open Drive folder</a>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
