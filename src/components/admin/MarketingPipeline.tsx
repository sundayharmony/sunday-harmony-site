'use client'

import { useEffect, useMemo, useState, type MouseEvent } from 'react'
import {
  EMPTY_FILTERS,
  activeFilterCount,
  filterOptions,
  matchesFilters,
  sortProspects,
  type BandFilter,
  type PipelineFilters,
  type PipelineSort,
  type ReachFilter,
  type SiteFilter,
} from '@/lib/pipeline-filters'
import Link from 'next/link'
import MeetingJoinList from '@/components/admin/MeetingJoinList'
import type { JoinableMeeting } from '@/lib/joinable-meetings'
import { safeMeetHref } from '@/lib/joinable-meetings'
import {
  CATEGORY_LABELS,
  FIELD_PURPOSES,
  LEAD_SOURCES,
  PROSPECT_CATEGORIES,
  SOURCE_LABELS,
  STAGE_LABELS,
  canMoveStage,
  filterPipelineProspects,
  pipelineProspectMatchesQuery,
  prospectVisibleInBoardStage,
  roleCanEditStage,
  scoreBand,
  type LeadSource,
  type PipelineStage,
} from '@/lib/marketing-pipeline'

type ProspectCard = {
  id: string
  business: string
  contactName: string
  stage: PipelineStage
  score: number | null
  followUpAt: string | null
  stageChangedAt?: string | null
  email?: string
  phone?: string
  website?: string
  industry?: string
  location?: string
  icpBand?: string | null
  icpScore?: number | null
  siteState?: string | null
  handedToRelationsAt: string | null
  source: string
  meetLink?: string
  calendarLink?: string
}

type BoardLane = {
  id: string
  title: string
  detail: string
  stages: PipelineStage[]
}

type PipelineView = 'list' | 'board'

const PIPELINE_VIEW_KEY = 'sh-pipeline-view'
const inputClass = 'w-full py-2 px-3 bg-neutral-50 border border-brand-border rounded-xl text-sm'
const LANE_WASH = ['bg-accent-soft', 'bg-brand-paper', 'bg-neutral-100'] as const

function formatFollowUp(iso: string | null): string {
  if (!iso) return 'No follow-up'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'No follow-up'
  const when = date.toLocaleString('en-US', {
    timeZone: 'America/New_York',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
  return `Follow-up ${when}`
}

/** "Since Nov 23, 9:17 PM" in Eastern time. */
function formatStageSince(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `Since ${date.toLocaleString('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}`
}

function scoreMarkClass(score: number): string {
  const band = scoreBand(score)
  if (band === 'high') return 'bg-accent text-brand-text'
  if (band === 'medium') return 'bg-accent-soft text-brand-text'
  return 'bg-neutral-100 text-brand-muted'
}

function meetingAction(row: ProspectCard) {
  const meetHref = safeMeetHref(row.meetLink || '')
  const calendarHref = safeMeetHref(row.calendarLink || '')
  if (meetHref) return { href: meetHref, label: 'Join meeting' }
  if (calendarHref) return { href: calendarHref, label: 'Open in Calendar' }
  return null
}

function ScoreMark({ score, icp }: { score: number | null; icp?: number | null }) {
  if (icp != null && Number.isFinite(icp)) {
    return (
      <span
        className={`inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${scoreMarkClass(icp / 10)}`}
        aria-label={`ICP score ${icp} of 100`}
        title={`ICP score ${icp}/100`}
      >
        {icp}
      </span>
    )
  }
  if (score == null || !Number.isFinite(score)) return null
  return (
    <span
      className={`inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-1.5 text-[11px] font-bold ${scoreMarkClass(score)}`}
      aria-label={`Score ${score} of 10`}
    >
      {score}
    </span>
  )
}

type OpenHandler = ((id: string) => void) | undefined

/** Plain click opens the lead drawer; modified clicks keep the link so a new tab still works. */
function openHandler(onOpen: OpenHandler, id: string) {
  if (!onOpen) return undefined
  return (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return
    event.preventDefault()
    onOpen(id)
  }
}

type CardMove = {
  /** Stages this card may be moved to by the viewer. Empty means the card is fixed. */
  targets: PipelineStage[]
  dragging: boolean
  onDragStart: (id: string, from: PipelineStage) => void
  onDragEnd: () => void
  onMove: (id: string, to: PipelineStage) => void
}

function ProspectLink({ row, href, onOpen, move }: { row: ProspectCard; href: string; onOpen?: (id: string) => void; move?: CardMove }) {
  const score = row.score != null && Number.isFinite(row.score) ? row.score : null
  const action = meetingAction(row)
  const movable = Boolean(move && move.targets.length > 0)
  return (
    <div
      draggable={movable}
      onDragStart={movable ? (event) => {
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', row.id)
        move!.onDragStart(row.id, row.stage)
      } : undefined}
      onDragEnd={movable ? () => move!.onDragEnd() : undefined}
      className={`overflow-hidden rounded-xl bg-brand-paper border border-brand-border transition ${movable ? 'cursor-grab active:cursor-grabbing' : ''} ${move?.dragging ? 'opacity-40' : ''}`}
    >
      <div className="flex">
        <span className="w-[3px] shrink-0 bg-accent" aria-hidden />
        <div className="min-w-0 flex-1 px-3 py-2.5">
          <Link href={href} onClick={openHandler(onOpen, row.id)} className="flex items-start justify-between gap-3">
            <span className="min-w-0">
              <span className="block truncate text-sm font-semibold text-brand-text">{row.business}</span>
              <span className="mt-0.5 block truncate text-xs text-brand-muted">{row.contactName || 'No contact'}</span>
              {row.stageChangedAt ? <span className="mt-1 block text-xs text-brand-dim">{formatStageSince(row.stageChangedAt)}</span> : null}
              <span className="mt-1 block text-xs text-brand-dim">{formatFollowUp(row.followUpAt)}</span>
            </span>
            <ScoreMark score={score} icp={row.icpScore} />
          </Link>
          {action && (
            <a
              href={action.href}
              target="_blank"
              rel="noreferrer"
              className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-brand-text px-3 py-2 text-xs font-semibold text-white hover:opacity-90"
            >
              {action.label}
            </a>
          )}
          {movable && (
            // Touch screens cannot drag between columns; they get a Move menu instead.
            <label className="mt-2 block [@media(hover:hover)]:hidden">
              <span className="sr-only">Move {row.business} to</span>
              <select
                className="w-full rounded-lg border border-brand-border bg-brand-bg px-2 py-2 text-xs font-semibold text-brand-text"
                value=""
                onChange={(event) => {
                  if (event.target.value) move!.onMove(row.id, event.target.value as PipelineStage)
                }}
              >
                <option value="">Move to…</option>
                {move!.targets.map((stage) => (
                  <option key={stage} value={stage}>{STAGE_LABELS[stage]}</option>
                ))}
              </select>
            </label>
          )}
        </div>
      </div>
    </div>
  )
}

function ProspectListRow({ row, href, onOpen }: { row: ProspectCard; href: string; onOpen?: (id: string) => void }) {
  const action = meetingAction(row)
  return (
    <div className="border-b border-brand-border last:border-0 hover:bg-neutral-50/80">
      <div className="flex items-start gap-3 px-3 py-2.5 sm:px-4">
        <Link href={href} onClick={openHandler(onOpen, row.id)} className="min-w-0 flex-1 grid grid-cols-1 gap-1 sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto_minmax(0,0.9fr)] sm:items-center sm:gap-3">
          <span className="min-w-0">
            <span className="block truncate text-sm font-semibold text-brand-text">{row.business}</span>
            <span className="mt-0.5 block truncate text-xs text-brand-muted sm:hidden">{row.contactName || 'No contact'}</span>
          </span>
          <span className="hidden truncate text-xs text-brand-muted sm:block">{row.contactName || 'No contact'}</span>
          <span className="text-xs font-medium text-brand-text">
            {STAGE_LABELS[row.stage]}
            {row.stageChangedAt ? (
              <span className="ml-1 font-normal text-brand-dim sm:ml-0 sm:block">{formatStageSince(row.stageChangedAt)}</span>
            ) : null}
          </span>
          <span className="flex items-center gap-2">
            <ScoreMark score={row.score} icp={row.icpScore} />
            <span className="text-xs text-brand-dim sm:hidden">{formatFollowUp(row.followUpAt)}</span>
          </span>
          <span className="hidden truncate text-xs text-brand-dim sm:block">{formatFollowUp(row.followUpAt)}</span>
        </Link>
        {action && (
          <a
            href={action.href}
            target="_blank"
            rel="noreferrer"
            className="shrink-0 rounded-lg bg-brand-text px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-90"
          >
            {action.label}
          </a>
        )}
      </div>
    </div>
  )
}

function AddButton({ open, onClick }: { open: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="rounded-full bg-brand-text px-5 py-2 text-sm font-semibold text-white"
    >
      {open ? 'Close' : 'Add prospect'}
    </button>
  )
}

function ViewToggle({ view, onChange }: { view: PipelineView; onChange: (next: PipelineView) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {([
        ['list', 'List'],
        ['board', 'Board'],
      ] as const).map(([key, label]) => (
        <button
          key={key}
          type="button"
          onClick={() => onChange(key)}
          className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
            view === key
              ? 'bg-accent-soft border border-accent text-accent'
              : 'bg-gray-50 border border-brand-border text-brand-muted hover:text-brand-text'
          }`}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

export default function MarketingPipeline({
  embedded = false,
  stage: stageProp,
  onOpenProspect,
  refreshKey = 0,
}: {
  /** Inside the marketing workspace: smaller heading, cards open the lead drawer. */
  embedded?: boolean
  stage?: PipelineStage | ''
  /** Gets the visible list in screen order too, so the drawer can step through it lead by lead. */
  onOpenProspect?: (id: string, sequence?: { id: string; business: string }[]) => void
  refreshKey?: number
} = {}) {
  const [prospects, setProspects] = useState<ProspectCard[]>([])
  const [lanes, setLanes] = useState<BoardLane[]>([])
  const [role, setRole] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [error, setError] = useState('')
  const [drag, setDrag] = useState<{ id: string; from: PipelineStage } | null>(null)
  const [dropStage, setDropStage] = useState<PipelineStage | null>(null)
  const [notice, setNotice] = useState('')
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [query, setQuery] = useState('')
  const [stageFilter, setStageFilter] = useState<PipelineStage | ''>(stageProp || '')
  const [filters, setFilters] = useState<PipelineFilters>(EMPTY_FILTERS)
  const [sort, setSort] = useState<PipelineSort>('icp')
  const setFilter = <K extends keyof PipelineFilters>(key: K, value: PipelineFilters[K]) => setFilters((f) => ({ ...f, [key]: value }))
  const [view, setView] = useState<PipelineView>('list')
  const [form, setForm] = useState({
    business: '',
    contactName: '',
    email: '',
    phone: '',
    industry: '',
    website: '',
    location: '',
    category: '',
    opportunity: '',
    recommendedService: '',
    source: 'outbound',
    followUpAt: '',
    stage: 'uncontacted',
    estimatedValue: '',
    notes: '',
  })

  async function load() {
    let res: Response
    try {
      res = await fetch('/api/admin/pipeline')
    } catch {
      setError('Could not load the pipeline. Check your connection and refresh.')
      setLoaded(true)
      return
    }
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(typeof data.error === 'string' ? data.error : 'Could not load the pipeline.')
      setLoaded(true)
      return
    }
    setProspects(data.prospects || [])
    setLanes(Array.isArray(data.lanes) ? data.lanes : [])
    setRole(typeof data.role === 'string' ? data.role : '')
    setLoaded(true)
  }

  useEffect(() => {
    void load()
  }, [refreshKey])

  /** Stages a card can be dropped on: allowed for this role, and not where it already is. */
  function moveTargets(row: ProspectCard): PipelineStage[] {
    if (role === 'client_relations' || !roleCanEditStage(role, row.stage)) return []
    return stageOptions.filter((stage) => stage !== row.stage && canMoveStage(role, row.stage, stage))
  }

  async function moveProspect(id: string, to: PipelineStage) {
    const row = prospects.find((item) => item.id === id)
    if (!row || row.stage === to || !canMoveStage(role, row.stage, to)) return
    if (to === 'won' && !window.confirm(`Mark ${row.business} as an Active client? This opens their client record.`)) return
    const before = prospects
    setProspects((current) => current.map((item) => (item.id === id ? { ...item, stage: to } : item)))
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/admin/pipeline/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: to }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not move the prospect')
      setNotice(data.warning || `${row.business} moved to ${STAGE_LABELS[to]}.`)
    } catch (err) {
      setProspects(before)
      setError(err instanceof Error ? err.message : 'Could not move the prospect')
    }
  }

  useEffect(() => {
    if (stageProp !== undefined) setStageFilter(stageProp)
  }, [stageProp])

  useEffect(() => {
    if (typeof window === 'undefined') return
    const stored = window.localStorage.getItem(PIPELINE_VIEW_KEY)
    if (stored === 'list' || stored === 'board') setView(stored)
  }, [])

  function changeView(next: PipelineView) {
    setView(next)
    if (typeof window !== 'undefined') window.localStorage.setItem(PIPELINE_VIEW_KEY, next)
  }

  const canAdd = loaded && role !== 'client_relations'
  const subtitle = role === 'sales_closer'
    ? 'Email Uncontacted leads, call the ones who do not answer, and bill Active clients. A meeting and a proposal are optional once the invoice is sent and paid.'
    : 'Each role works only the stages they own.'
  const dashboardMeetings: JoinableMeeting[] = (role === 'sales_closer' || role === 'admin')
    ? prospects
      .filter((row) => row.meetLink || row.calendarLink)
      .map((row) => ({
        id: row.id,
        prospectId: row.id,
        business: row.business,
        title: row.business,
        startsAt: row.followUpAt || '',
        meetLink: row.meetLink || '',
        calendarLink: row.calendarLink || '',
      }))
    : []

  const cardHref = (row: ProspectCard) => (
    role === 'client_relations' ? '/admin/clients' : `/admin/pipeline/${row.id}`
  )

  const stageOptions = useMemo(() => {
    const seen = new Set<PipelineStage>()
    const options: PipelineStage[] = []
    for (const lane of lanes) {
      for (const stage of lane.stages) {
        if (seen.has(stage)) continue
        seen.add(stage)
        options.push(stage)
      }
    }
    return options
  }, [lanes])

  const visibleProspects = useMemo(
    () => prospects.filter((row) => stageOptions.includes(row.stage) && prospectVisibleInBoardStage(role, row, row.stage)),
    [prospects, role, stageOptions]
  )

  const options = useMemo(() => filterOptions(visibleProspects), [visibleProspects])

  const filteredProspects = useMemo(
    () => sortProspects(filterPipelineProspects(visibleProspects, { query, stage: stageFilter }).filter((row) => matchesFilters(row, filters)), sort),
    [visibleProspects, query, stageFilter, filters, sort]
  )

  const laneRows = useMemo(() => {
    return lanes.map((lane) => ({
      lane,
      stages: lane.stages.map((stage) => ({
        stage,
        rows: visibleProspects
          .filter((row) => prospectVisibleInBoardStage(role, row, stage))
          .filter((row) => pipelineProspectMatchesQuery(row, query))
          .filter((row) => !stageFilter || row.stage === stageFilter)
          .filter((row) => matchesFilters(row, filters))
          .slice()
          .sort((a, b) => sortProspects([a, b], sort)[0] === a ? -1 : 1),
      })),
    }))
  }, [lanes, visibleProspects, role, query, stageFilter, filters, sort])

  async function createProspect(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/admin/pipeline', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          followUpAt: form.followUpAt ? new Date(form.followUpAt).toISOString() : '',
          estimatedValue: form.estimatedValue,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not add the prospect')
      setOpen(false)
      setNotice(data.warning || 'Prospect added.')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add the prospect')
    } finally {
      setSaving(false)
    }
  }

  const showing = filteredProspects.length

  // The order on screen: list order, or column by column on the board.
  const sequence = useMemo(() => {
    const rows = view === 'list' ? filteredProspects : laneRows.flatMap(({ stages }) => stages.flatMap((group) => group.rows))
    const seen = new Set<string>()
    return rows.filter((row) => !seen.has(row.id) && seen.add(row.id)).map((row) => ({ id: row.id, business: row.business, phone: row.phone }))
  }, [view, filteredProspects, laneRows])
  const callable = sequence.filter((row) => row.phone)
  const openInSequence = onOpenProspect ? (id: string) => onOpenProspect(id, sequence) : undefined
  const total = visibleProspects.length

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          {embedded
            ? <h2 className="font-serif text-2xl text-brand-text">Pipeline</h2>
            : <h1 className="font-serif text-3xl font-extrabold text-brand-text">Pipeline</h1>}
          <p className="mt-1 max-w-xl text-sm text-brand-muted">{loaded ? subtitle : 'Loading the pipeline.'}</p>
        </div>
        {canAdd && <AddButton open={open} onClick={() => setOpen((value) => !value)} />}
      </div>

      {!embedded && (role === 'sales_closer' || role === 'admin') && (
        <section className="mb-5 rounded-2xl bg-gradient-to-br from-blue-50/70 to-white border border-blue-100 p-4 sm:p-5">
          <h2 className="text-sm font-semibold text-brand-text">Meetings</h2>
          <p className="mt-1 mb-3 text-xs text-brand-muted">Open the Google Meet from here. The same Join button is on the Meeting scheduled card.</p>
          <MeetingJoinList
            meetings={dashboardMeetings}
            showBusiness
            empty="When a meeting is scheduled, Join shows up here and on the pipeline card."
          />
        </section>
      )}

      {error && <p className="mb-3 text-sm text-brand-red">{error}</p>}
      {notice && <p className="mb-3 text-sm text-brand-muted">{notice}</p>}

      {open && canAdd && (
        <form onSubmit={createProspect} className="mb-6 grid grid-cols-1 gap-3 rounded-3xl bg-brand-paper p-4 shadow-[0_16px_40px_-28px_rgba(10,10,10,0.45)] sm:grid-cols-2 sm:p-5">
          <label className="text-sm">
            <span className="font-medium">Business name</span>
            <span className="mb-1 block text-xs text-brand-muted">{FIELD_PURPOSES.business}</span>
            <input className={inputClass} required value={form.business} onChange={(event) => setForm({ ...form, business: event.target.value })} />
          </label>
          <label className="text-sm">
            <span className="font-medium">Contact person</span>
            <span className="mb-1 block text-xs text-brand-muted">{FIELD_PURPOSES.contact}</span>
            <input className={inputClass} value={form.contactName} onChange={(event) => setForm({ ...form, contactName: event.target.value })} />
          </label>
          <label className="text-sm">
            <span className="font-medium">Email</span>
            <span className="mb-1 block text-xs text-brand-muted">{FIELD_PURPOSES.email}</span>
            <input type="email" className={inputClass} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} />
          </label>
          <label className="text-sm">
            <span className="font-medium">Phone</span>
            <span className="mb-1 block text-xs text-brand-muted">{FIELD_PURPOSES.phone}</span>
            <input className={inputClass} value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} />
          </label>
          <label className="text-sm">
            <span className="font-medium">Follow-up</span>
            <span className="mb-1 block text-xs text-brand-muted">{FIELD_PURPOSES.followUp}</span>
            <input
              type="datetime-local"
              data-testid="follow-up-input"
              className={inputClass}
              value={form.followUpAt}
              onChange={(event) => setForm({ ...form, followUpAt: event.target.value })}
            />
          </label>
          <label className="text-sm">
            <span className="font-medium">Lead source</span>
            <span className="mb-1 block text-xs text-brand-muted">{FIELD_PURPOSES.source}</span>
            <select className={inputClass} value={form.source} onChange={(event) => setForm({ ...form, source: event.target.value })}>
              {LEAD_SOURCES.filter((source) => source !== 'inbound').map((source) => (
                <option key={source} value={source}>{SOURCE_LABELS[source as LeadSource]}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            <span className="font-medium">Category</span>
            <span className="mb-1 block text-xs text-brand-muted">{FIELD_PURPOSES.category}</span>
            <select className={inputClass} value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>
              <option value="">Not set</option>
              {PROSPECT_CATEGORIES.map((category) => (
                <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>
              ))}
            </select>
          </label>
          <label className="text-sm sm:col-span-2">
            <span className="font-medium">Marketing opportunity</span>
            <span className="mb-1 block text-xs text-brand-muted">{FIELD_PURPOSES.opportunity}</span>
            <textarea className={inputClass} rows={2} value={form.opportunity} onChange={(event) => setForm({ ...form, opportunity: event.target.value })} />
          </label>
          <div className="sm:col-span-2">
            <button type="submit" disabled={saving} className="rounded-full bg-accent px-5 py-2 text-sm font-semibold text-white disabled:opacity-60">
              {saving ? 'Saving…' : 'Save prospect'}
            </button>
          </div>
        </form>
      )}

      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center">
          <label className="block min-w-0 flex-1 sm:max-w-sm">
            <span className="sr-only">Search businesses</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search businesses"
              className={inputClass}
            />
          </label>
          <label className="sm:w-52">
            <span className="sr-only">Filter by stage</span>
            <select
              className={inputClass}
              value={stageFilter}
              onChange={(event) => setStageFilter(event.target.value as PipelineStage | '')}
            >
              <option value="">All stages</option>
              {stageOptions.map((stage) => (
                <option key={stage} value={stage}>{STAGE_LABELS[stage]}</option>
              ))}
            </select>
          </label>
        </div>
        <div className="grid w-full grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <label>
            <span className="sr-only">ICP band</span>
            <select className={inputClass} value={filters.band} onChange={(e) => setFilter('band', e.target.value as BandFilter)}>
              <option value="">All ICP bands</option>
              <option value="call">Top fit (60+)</option>
              <option value="email">Fit (under 60)</option>
              <option value="no_contact">Not a fit</option>
              <option value="disqualified">Disqualified</option>
              <option value="unscored">Not scored</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Contact details</span>
            <select className={inputClass} value={filters.reach} onChange={(e) => setFilter('reach', e.target.value as ReachFilter)}>
              <option value="">Any contact</option>
              <option value="email">Has email</option>
              <option value="phone">Has phone</option>
              <option value="both">Has email and phone</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Website</span>
            <select className={inputClass} value={filters.site} onChange={(e) => setFilter('site', e.target.value as SiteFilter)}>
              <option value="">Any website</option>
              <option value="none">No website</option>
              <option value="down">Website down</option>
              <option value="works">Website works</option>
            </select>
          </label>
          <label>
            <span className="sr-only">Industry</span>
            <select className={inputClass} value={filters.industry} onChange={(e) => setFilter('industry', e.target.value)}>
              <option value="">All industries</option>
              {options.industries.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">State</span>
            <select className={inputClass} value={filters.state} onChange={(e) => setFilter('state', e.target.value)}>
              <option value="">All states</option>
              {options.states.map((name) => <option key={name} value={name}>{name}</option>)}
            </select>
          </label>
          <label>
            <span className="sr-only">Sort</span>
            <select className={inputClass} value={sort} onChange={(e) => setSort(e.target.value as PipelineSort)}>
              <option value="icp">Sort: ICP score</option>
              <option value="name">Sort: Name A–Z</option>
            </select>
          </label>
        </div>
        {activeFilterCount(filters) > 0 ? (
          <button type="button" onClick={() => setFilters(EMPTY_FILTERS)} className="min-h-[44px] text-sm font-semibold text-[#7f6427] underline-offset-4 hover:underline">
            Clear {activeFilterCount(filters)} {activeFilterCount(filters) === 1 ? 'filter' : 'filters'}
          </button>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
          <p className="text-xs font-medium tabular-nums text-brand-muted">
            {showing === total ? `${total} ${total === 1 ? 'prospect' : 'prospects'}` : `Showing ${showing} of ${total}`}
          </p>
          {onOpenProspect && callable.length > 0 && (
            <button
              type="button"
              onClick={() => onOpenProspect(callable[0].id, callable)}
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-brand-text px-5 text-sm font-semibold text-white hover:opacity-90"
            >
              Call these {callable.length} →
            </button>
          )}
          <ViewToggle view={view} onChange={changeView} />
        </div>
      </div>

      {view === 'list' ? (
        <section className="overflow-hidden rounded-2xl border border-brand-border bg-brand-paper">
          <div className="hidden border-b border-brand-border bg-neutral-50 px-4 py-2 text-[11px] font-bold uppercase tracking-wide text-brand-dim sm:grid sm:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)_minmax(0,0.9fr)_auto_minmax(0,0.9fr)] sm:gap-3">
            <span>Business</span>
            <span>Contact</span>
            <span>Stage · since</span>
            <span>ICP</span>
            <span>Follow-up</span>
          </div>
          {filteredProspects.length === 0 ? (
            <p className="px-4 py-8 text-sm text-brand-muted">
              {loaded ? (total === 0 ? 'No prospects in your lanes yet.' : 'No businesses match these filters.') : 'Loading the pipeline.'}
            </p>
          ) : (
            filteredProspects.map((row) => (
              <ProspectListRow key={row.id} row={row} href={cardHref(row)} onOpen={openInSequence} />
            ))
          )}
        </section>
      ) : (
        <div className="space-y-5">
          {role && role !== 'client_relations' && (
            <p className="text-xs text-brand-muted">
              <span className="[@media(hover:none)]:hidden">Drag a card to another column to change its stage. Columns your role cannot use fade out while you drag.</span>
              <span className="hidden [@media(hover:none)]:inline">Use Move to… on a card to change its stage.</span>
            </p>
          )}
          {laneRows.map(({ lane, stages }, index) => {
            const count = stages.reduce((sum, group) => sum + group.rows.length, 0)
            return (
              <section
                key={lane.id}
                className={`rounded-3xl px-4 py-5 md:px-6 md:py-6 ${LANE_WASH[index % LANE_WASH.length]} ${index % LANE_WASH.length === 1 ? 'shadow-[0_18px_40px_-30px_rgba(10,10,10,0.4)]' : ''}`}
              >
                <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0 max-w-2xl">
                    <h2 className="font-serif text-2xl font-extrabold text-brand-text md:text-3xl">{lane.title}</h2>
                    <p className="mt-1 text-sm text-brand-muted">{lane.detail}</p>
                  </div>
                  <p className="text-sm font-semibold tabular-nums text-brand-text">
                    {count}
                    <span className="ml-1 font-medium text-brand-muted">{count === 1 ? 'prospect' : 'prospects'}</span>
                  </p>
                </div>
                <div className="flex flex-col gap-5 md:flex-row md:gap-3 md:overflow-x-auto md:pb-2">
                  {stages.map((group) => (
                    <div
                      key={group.stage}
                      onDragOver={(event) => {
                        if (!drag || drag.from === group.stage || !canMoveStage(role, drag.from, group.stage)) return
                        event.preventDefault()
                        event.dataTransfer.dropEffect = 'move'
                        if (dropStage !== group.stage) setDropStage(group.stage)
                      }}
                      onDragLeave={(event) => {
                        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDropStage(null)
                      }}
                      onDrop={(event) => {
                        event.preventDefault()
                        const id = event.dataTransfer.getData('text/plain') || drag?.id
                        setDropStage(null)
                        setDrag(null)
                        if (id) void moveProspect(id, group.stage)
                      }}
                      aria-dropeffect={drag && canMoveStage(role, drag.from, group.stage) && drag.from !== group.stage ? 'move' : undefined}
                      className={`flex min-h-[12rem] max-h-[min(70vh,36rem)] min-w-0 flex-col overflow-hidden rounded-xl border transition md:w-[240px] md:shrink-0 ${
                        dropStage === group.stage
                          ? 'border-accent bg-accent-soft/60 shadow-[0_18px_40px_-24px_rgba(27,26,23,0.35)]'
                          : drag && (drag.from === group.stage || !canMoveStage(role, drag.from, group.stage))
                            ? 'border-brand-border/70 bg-white/40 opacity-60'
                            : 'border-brand-border/70 bg-white/70'
                      }`}
                    >
                      <div className="shrink-0 border-b border-brand-border px-3 py-2">
                        <h3 className="font-serif text-base font-bold text-brand-text">{STAGE_LABELS[group.stage]}</h3>
                        <p className="text-[11px] font-semibold tabular-nums text-brand-dim">{group.rows.length}</p>
                      </div>
                      <div className="min-h-0 flex-1 overflow-y-auto p-2 space-y-2">
                        {group.rows.length === 0 ? (
                          <p className="px-1 py-2 text-sm text-brand-muted">None yet.</p>
                        ) : (
                          group.rows.map((row) => (
                            <ProspectLink
                              key={row.id}
                              row={row}
                              href={cardHref(row)}
                              onOpen={openInSequence}
                              move={{
                                targets: moveTargets(row),
                                dragging: drag?.id === row.id,
                                onDragStart: (id, from) => setDrag({ id, from }),
                                onDragEnd: () => {
                                  setDrag(null)
                                  setDropStage(null)
                                },
                                onMove: (id, to) => void moveProspect(id, to),
                              }}
                            />
                          ))
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </div>
  )
}
