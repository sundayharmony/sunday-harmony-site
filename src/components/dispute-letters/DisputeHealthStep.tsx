'use client'

import { useEffect, useState, type MutableRefObject } from 'react'
import Link from 'next/link'
import CreditIntelligenceDashboard from '@/components/dispute-letters/CreditIntelligenceDashboard'
import { BureauScoreCards } from '@/components/dispute-letters/BureauScoreCards'
import { DisputeLettersStepStrip } from '@/components/dispute-letters/DisputeLettersStepStrip'
import { EmptyState } from '@/components/dispute-letters/EmptyState'
import { StatCard } from '@/components/dispute-letters/StatCard'
import { TRADELINE_CARD_GRID, TradelineCard } from '@/components/dispute-letters/TradelineCard'
import {
  fetchDisputeHealth,
  fetchPriorDisputeMarks,
  patchDisputeTradelines,
} from '@/lib/dispute-letters/client-api'
import { sanitizeTradelineDisputeReasons } from '@/lib/dispute-letters/dispute-reasons'
import { applyRecommendedSelection } from '@/lib/dispute-letters/dispute-selection'
import {
  unselectPreferSkippedPriorDisputes,
  type PriorDisputeMark,
} from '@/lib/dispute-letters/dispute-lifecycle'
import { sourceLabel, type Tradeline } from '@/lib/dispute-letters/types'
import type { DisputeLetterStep } from '@/lib/dispute-letters/workflow'
import { disputeLettersStandaloneHref } from '@/lib/dispute-letters/workflow'

export default function DisputeHealthStep({
  sessionId,
  embedded = false,
  onStepChange,
  persistRef,
}: {
  sessionId: string
  embedded?: boolean
  onStepChange?: (step: DisputeLetterStep) => void
  persistRef?: MutableRefObject<(() => Promise<void>) | null>
}) {
  const [data, setData] = useState<Awaited<ReturnType<typeof fetchDisputeHealth>> | null>(null)
  const [tradelines, setTradelines] = useState<Tradeline[]>([])
  const [priorMarks, setPriorMarks] = useState<Record<string, PriorDisputeMark>>({})
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [slowHint, setSlowHint] = useState(false)

  useEffect(() => {
    if (!persistRef) return
    persistRef.current = async () => {
      if (!tradelines.length) return
      await patchDisputeTradelines(sessionId, tradelines)
    }
    return () => {
      persistRef.current = null
    }
  }, [persistRef, sessionId, tradelines])

  useEffect(() => {
    if (!sessionId) return
    // Drop the previous report's accounts first so a step change can't save them into this report.
    setTradelines([])
    setData(null)
    setPriorMarks({})
    setError('')
    setSlowHint(false)
    const slowTimer = window.setTimeout(() => setSlowHint(true), 4000)
    let cancelled = false
    Promise.all([fetchDisputeHealth(sessionId), fetchPriorDisputeMarks(sessionId)])
      .then(([health, prior]) => {
        if (cancelled) return
        setData(health)
        const marks = prior.marksByTradelineId || {}
        setPriorMarks(marks)
        const mapped = sanitizeTradelineDisputeReasons(health.tradelines_by_priority || []).map((t) => ({
          ...t,
          dispute_reason: t.dispute_reason || t.suggested_dispute_reason || '',
          dispute_bureaus: t.dispute_bureaus?.length ? t.dispute_bureaus : t.bureaus || [],
        }))
        const anySelected = mapped.some((t) => t.selected)
        const next = anySelected ? mapped : applyRecommendedSelection(mapped)
        setTradelines(unselectPreferSkippedPriorDisputes(next, marks))
      })
      .catch((err) => {
        if (cancelled) return
        setError(
          err instanceof Error && err.message
            ? err.message
            : 'Failed to load credit health summary'
        )
      })
      .finally(() => {
        window.clearTimeout(slowTimer)
      })
    return () => {
      cancelled = true
      window.clearTimeout(slowTimer)
    }
  }, [sessionId])

  function toggleSelect(id: string, checked: boolean) {
    setTradelines((prev) => prev.map((t) => (t.id === id ? { ...t, selected: checked } : t)))
  }

  async function continueToDisputes() {
    setSaving(true)
    try {
      await patchDisputeTradelines(sessionId, tradelines)
      if (onStepChange) onStepChange('review')
      else window.location.assign(disputeLettersStandaloneHref(sessionId, 'review'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save selections')
    } finally {
      setSaving(false)
    }
  }

  if (error && !data) {
    return (
      <div className="space-y-2">
        <p className="text-sm text-red-600">{error}</p>
        <button
          type="button"
          className="rounded-lg border border-brand-border px-3 py-1.5 text-sm font-medium text-brand-text hover:bg-neutral-50"
          onClick={() => window.location.reload()}
        >
          Retry
        </button>
      </div>
    )
  }

  if (!data) {
    return (
      <div className="space-y-1">
        <p className="text-brand-dim">Loading health summary…</p>
        {slowHint ? (
          <p className="text-sm text-brand-dim">
            Still working — first open after idle can take a minute while the letter service wakes up.
          </p>
        ) : null}
      </div>
    )
  }

  const { credit_health: h, consumer_name, report_date, credit_intelligence: intel } = data
  const selectedCount = tradelines.filter((t) => t.selected).length
  const priorMarkCount = Object.keys(priorMarks).length
  const priorSelectedCount = tradelines.filter((t) => t.selected && priorMarks[t.id]?.preferSkip).length

  return (
    <div className={`${embedded ? '' : 'max-w-4xl'} space-y-6`}>
      {!embedded && (
        <DisputeLettersStepStrip
          sessionId={sessionId}
          persistBeforeNavigate={async () => {
            await patchDisputeTradelines(sessionId, tradelines)
          }}
        />
      )}

      {!embedded && (
        <div className="rounded-xl border border-brand-border bg-white p-6 shadow-sm">
          <h2 className="text-xl font-semibold text-brand-text">Credit Intelligence Snapshot</h2>
          <p className="mt-1 text-sm text-brand-dim">
            {consumer_name || 'Consumer'}
            {report_date ? ` · Report date ${report_date}` : ''} · {sourceLabel(data.source)}
          </p>
        </div>
      )}

      {embedded && (
        <div>
          <h2 className="text-lg font-semibold text-brand-text">Priority dispute queue</h2>
          <p className="mt-1 text-sm text-brand-dim">
            {consumer_name || 'Consumer'}
            {report_date ? ` · Report date ${report_date}` : ''} · Select accounts to dispute
          </p>
        </div>
      )}

      <BureauScoreCards scores={h.scores} origins={h.score_origins} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Total accounts" value={h.total_accounts} />
        <StatCard label="Negative items" value={h.negative_count} />
        <StatCard label="Collections" value={h.collection_count} />
        <StatCard label="High priority" value={h.high_priority_count} hint="Dispute first" />
      </div>

      {!embedded && intel && (
        <CreditIntelligenceDashboard intelligence={intel} />
      )}

      {!intel && (h.repair_summary || (h.recommended_actions || []).length > 0) && (
        <div className="rounded-xl border border-brand-border bg-white p-6 shadow-sm">
          <h3 className="font-semibold text-brand-text">Repair plan</h3>
          {h.repair_summary && <p className="mt-2 text-sm text-brand-text">{h.repair_summary}</p>}
          {(h.recommended_actions || []).length > 0 && (
            <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-brand-dim">
              {(h.recommended_actions || []).map((a) => (
                <li key={a}>{a}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-lg font-semibold text-brand-text">
            {embedded ? 'Accounts' : 'Priority dispute queue'}
          </h3>
          <p className="text-sm text-brand-dim">{selectedCount} selected for dispute</p>
        </div>

        {priorMarkCount > 0 && (
          <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            {priorMarkCount} account{priorMarkCount === 1 ? '' : 's'} already disputed in an earlier
            round — marked in amber. Still selectable if needed
            {priorSelectedCount > 0 ? ` (${priorSelectedCount} re-selected).` : '.'}
          </div>
        )}

        {tradelines.length === 0 ? (
          <EmptyState
            title="No accounts were read from this report"
            message="Letters can't be built from it. Upload the PDF downloaded straight from the bureau or monitoring site (not a screenshot or a typed summary)."
          />
        ) : (
          <div className={TRADELINE_CARD_GRID}>
            {tradelines.map((t) => (
              <TradelineCard
                key={t.id}
                tradeline={t}
                selected={t.selected}
                priorDispute={priorMarks[t.id] || null}
                onSelect={(checked) => toggleSelect(t.id, checked)}
                compact
              />
            ))}
          </div>
        )}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap gap-3">
        <button
          type="button"
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          disabled={saving}
          onClick={() => void continueToDisputes()}
        >
          Continue to disputes ({selectedCount})
        </button>
        {!embedded && (
          <Link
            href="/admin/credit-funding"
            className="rounded-lg border border-brand-border px-4 py-2 text-sm font-medium text-brand-text hover:bg-neutral-50"
          >
            Back to Credit Intelligence
          </Link>
        )}
      </div>
    </div>
  )
}
