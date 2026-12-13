'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useSession } from 'next-auth/react'
import { DisputeLettersStepStrip } from '@/components/dispute-letters/DisputeLettersStepStrip'
import { ProgressPanel } from '@/components/dispute-letters/ProgressPanel'
import type { LetterPlan, Tradeline } from '@/lib/dispute-letters/types'
import {
  buildDisputePlan,
  fetchDisputeReport,
  fetchPriorDisputeMarks,
  generateDisputeLetters,
  patchDisputeConsumer,
} from '@/lib/dispute-letters/client-api'
import { skippedAddressPlans, type SkippedLetterPlan } from '@/lib/dispute-letters/generate-job'
import { planSelectionsFromTradelines } from '@/lib/dispute-letters/dispute-reasons'
import type { PriorDisputeMark } from '@/lib/dispute-letters/dispute-lifecycle'
import type { DisputeLetterStep } from '@/lib/dispute-letters/workflow'
import { disputeLettersStandaloneHref } from '@/lib/dispute-letters/workflow'
import LetterIdentityPrepPanel from '@/components/dispute-letters/LetterIdentityPrepPanel'
import { canBypassLetterIdentityRequirements } from '@/lib/dispute-letters/letter-identity-bypass'
import { isAdminRole } from '@/lib/staff-roles'
import { parsePerBureauLimit } from '@/lib/dispute-letters/per-bureau-limit'

const SKIPPED_STORAGE_PREFIX = 'dispute-skipped:'

export default function DisputeConfirmStep({
  sessionId,
  embedded = false,
  onStepChange,
}: {
  sessionId: string
  embedded?: boolean
  onStepChange?: (step: DisputeLetterStep) => void
}) {
  const [plans, setPlans] = useState<LetterPlan[]>([])
  const [deferred, setDeferred] = useState<{ id: string; creditor: string }[]>([])
  const [selectedCount, setSelectedCount] = useState(0)
  const [priorMarks, setPriorMarks] = useState<Record<string, PriorDisputeMark>>({})
  const [overrides, setOverrides] = useState<Record<string, string>>({})
  const [consumerName, setConsumerName] = useState('')
  const [consumerAddresses, setConsumerAddresses] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [identityReady, setIdentityReady] = useState<boolean | null>(null)
  const [bypassMissingIdentity, setBypassMissingIdentity] = useState(false)
  const { data: session } = useSession()
  const canBypassIdentity = canBypassLetterIdentityRequirements(session?.user?.role)
  const isAdmin = isAdminRole(session?.user?.role)
  // Admin override: '' keeps the round's standard rule; otherwise '1'-'7' or 'all'.
  const [perBureauChoice, setPerBureauChoice] = useState('')
  const [roundNumber, setRoundNumber] = useState<number | null>(null)
  const perBureauLimit = isAdmin ? parsePerBureauLimit(perBureauChoice) : null

  useEffect(() => {
    if (identityReady === true) setBypassMissingIdentity(false)
  }, [identityReady])

  useEffect(() => {
    if (!sessionId) return
    setPlans([])
    setPriorMarks({})
    Promise.all([
      fetchDisputeReport(sessionId),
      fetchPriorDisputeMarks(sessionId),
      fetch(`/api/admin/dispute-letters/${encodeURIComponent(sessionId)}/letter-identity`).then(async (res) => {
        const data = (await res.json().catch(() => ({}))) as {
          intake?: { name?: string | null; addresses?: string[] }
        }
        return data
      }),
    ])
      .then(async ([data, prior, identity]) => {
        const selected = data.report.tradelines.filter((t: Tradeline) => t.selected)
        setSelectedCount(selected.length)
        setPriorMarks(prior.marksByTradelineId || {})
        // Name/address come from intake; report OCR is only a last resort.
        const intakeName = identity.intake?.name?.trim() || ''
        const intakeAddresses = (identity.intake?.addresses || []).map((line) => line.trim()).filter(Boolean)
        setConsumerName(intakeName || data.report.consumer?.name || '')
        setConsumerAddresses(
          (intakeAddresses.length ? intakeAddresses : data.report.consumer?.addresses || []).join('\n')
        )
        const plan = await buildDisputePlan(
          sessionId,
          planSelectionsFromTradelines(data.report.tradelines),
          {},
          undefined,
          perBureauLimit
        )
        setPlans(plan.plans)
        setDeferred(plan.deferred_items || [])
        setRoundNumber(plan.round_strategy?.round_number ?? null)
      })
      .catch(() => setError('Failed to load plan'))
  }, [sessionId, perBureauLimit])

  const skippedNeeded = skippedAddressPlans(plans)
  const priorInPlanCount = plans.reduce(
    (count, plan) =>
      count + plan.items.filter((it) => Boolean(priorMarks[it.tradeline_id])).length,
    0
  )

  async function generate() {
    const usingBypass = identityReady !== true && bypassMissingIdentity && canBypassIdentity
    if (identityReady !== true && !usingBypass) {
      setError('Add a government photo ID, a photo of mail, and a Social Security card, or email a request, before generating letters.')
      document.getElementById('letter-identity-prep')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      return
    }
    if (usingBypass) {
      const ok = window.confirm(
        'Generate letters without every required document? A missing government ID, photo of mail, or Social Security card will not be attached to the letter packet.'
      )
      if (!ok) return
    }
    setLoading(true)
    setError('')
    setStatus('Starting letter generation…')
    try {
      const overrideMap: Record<string, string[]> = {}
      for (const [k, v] of Object.entries(overrides)) {
        if (v.trim()) overrideMap[k] = v.split('\n').map((l) => l.trim()).filter(Boolean)
      }
      const addresses = consumerAddresses
        .split('\n')
        .map((l) => l.trim())
        .filter(Boolean)
      await patchDisputeConsumer(sessionId, { name: consumerName, addresses })
      const reportData = await fetchDisputeReport(sessionId)
      const selections = planSelectionsFromTradelines(reportData.report.tradelines)
      await buildDisputePlan(sessionId, selections, overrideMap, undefined, perBureauLimit)
      const job = await generateDisputeLetters(
        sessionId,
        {
          consumerName,
          consumerAddresses: addresses,
          bypassMissingIdentity: usingBypass,
        },
        (ev) => {
          if (ev.status === 'progress' || ev.status === 'generating') {
            const current = ev.current && ev.total ? `${ev.current}/${ev.total}` : ''
            setStatus(`Generating ${current}${ev.title ? `: ${ev.title}` : ''}`.trim())
          }
          if (ev.status === 'complete') setStatus('Done')
        }
      )
      const skipped = job.skipped || []
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(`${SKIPPED_STORAGE_PREFIX}${sessionId}`, JSON.stringify(skipped))
      }
      if (onStepChange) onStepChange('letters')
      else window.location.assign(disputeLettersStandaloneHref(sessionId, 'letters'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Generation failed')
    } finally {
      setLoading(false)
    }
  }

  const bureauPlans = plans.filter((p) => p.letter_type.startsWith('bureau_')).length

  return (
    <div className={`${embedded ? '' : 'max-w-4xl'} space-y-6`}>
      {!embedded && <DisputeLettersStepStrip sessionId={sessionId} />}

      <div className="rounded-xl border border-brand-border bg-white p-6 shadow-sm">
        <h2 className="text-xl font-semibold text-brand-text">Confirm your dispute plan</h2>
        <p className="mt-2 text-sm text-brand-dim">
          You are disputing <strong>{selectedCount}</strong> item(s) across{' '}
          <strong>{plans.length}</strong> letter(s) ({bureauPlans} bureau
          {bureauPlans === 1 ? '' : 's'} + furnishers). Round 1 keeps all three
          bureaus (≤7 items each) with cross-bureau inconsistencies first; Round 2+
          focuses consistent inaccuracies after mismatches clear. Absent reporting
          alone is not an error — edit reasons on Review if needed.
        </p>
        {deferred.length > 0 && (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            {deferred.length} selected item{deferred.length === 1 ? ' is' : 's are'} not in a letter this
            round: {deferred.map((d) => d.creditor || 'Unnamed account').join(', ')}.{' '}
            {perBureauLimit
              ? `This round is set to ${perBureauLimit === 'all' ? 'every selected item' : `${perBureauLimit} item${perBureauLimit === 1 ? '' : 's'}`} per bureau, so the rest wait for the next round.`
              : 'Round 2+ sends one item per bureau, so the rest wait for the next round.'}{' '}
            {isAdmin && !perBureauLimit ? 'As an admin you can change this below. ' : ''}A repeat of an
            account already listed, or an item with no bureau checked, is also left out.
          </p>
        )}
        {isAdmin && (
          <div className="mt-4 rounded-lg border border-brand-border bg-neutral-50 px-3 py-3">
            <label htmlFor="per-bureau-limit" className="block text-sm font-medium text-brand-text">
              Items per bureau this round <span className="text-xs font-normal text-brand-dim">(admin override)</span>
            </label>
            <select
              id="per-bureau-limit"
              className="mt-2 min-h-[44px] w-full rounded-lg border border-brand-border bg-white px-3 py-2 text-sm sm:w-auto"
              value={perBureauChoice}
              onChange={(e) => setPerBureauChoice(e.target.value)}
            >
              <option value="">
                Standard rule ({roundNumber && roundNumber >= 2 ? '1 per bureau' : 'all selected'}
                {roundNumber ? `, Round ${roundNumber}` : ''})
              </option>
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <option key={n} value={String(n)}>
                  {n} per bureau
                </option>
              ))}
              <option value="all">All selected items</option>
            </select>
            <p className="mt-2 text-xs text-brand-dim">
              Only admins see this. Letters still split at 7 items each. Sending more than the standard
              rule in Round 2+ can make bureaus treat disputes as frivolous, so use it with care.
            </p>
          </div>
        )}
        {priorInPlanCount > 0 && (
          <p className="mt-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
            {priorInPlanCount} selected item{priorInPlanCount === 1 ? '' : 's'} were already
            disputed in an earlier round. Re-dispute only if needed.
          </p>
        )}
      </div>

      <div id="letter-identity-prep">
        <LetterIdentityPrepPanel sessionId={sessionId} onReadyChange={setIdentityReady} />
      </div>

      <div className="rounded-xl border border-brand-border bg-white p-6 shadow-sm space-y-3">
        <h3 className="font-semibold text-brand-text">Letter consumer identity</h3>
        <p className="text-sm text-brand-dim">
          Prefills from the credit-funding intake (same source as DOB/SSN). Edit here only if the
          letter needs a different mailing name or address.
        </p>
        <label className="block text-sm">
          <span className="font-medium text-brand-text">Name</span>
          <input
            className="mt-1 w-full rounded-lg border border-brand-border px-3 py-2 text-sm"
            value={consumerName}
            onChange={(e) => setConsumerName(e.target.value)}
          />
        </label>
        <label className="block text-sm">
          <span className="font-medium text-brand-text">Address (one line per row; first is current)</span>
          <textarea
            className="mt-1 w-full rounded-lg border border-brand-border px-3 py-2 text-sm min-h-[80px]"
            value={consumerAddresses}
            onChange={(e) => setConsumerAddresses(e.target.value)}
          />
        </label>
      </div>

      {skippedNeeded.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-950">
          <p className="font-medium">Address needed — these furnisher letters will be skipped until filled in:</p>
          <ul className="mt-2 list-disc pl-5">
            {skippedNeeded.map((s: SkippedLetterPlan) => (
              <li key={s.plan_id}>{s.recipient_name}</li>
            ))}
          </ul>
        </div>
      )}

      {plans.map((p) => (
        <div className="rounded-xl border border-brand-border bg-white p-6 shadow-sm" key={p.id}>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="font-semibold text-brand-text">{p.recipient_name}</h3>
            {p.missing_address && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-900">
                Address needed
              </span>
            )}
          </div>
          <p className="mt-1 text-xs text-brand-dim">
            {p.statute} · {p.items.length} item(s)
          </p>
          <ul className="mt-3 space-y-2 text-sm">
            {p.items.map((it) => {
              const prior = priorMarks[it.tradeline_id]
              return (
                <li
                  key={`${p.id}-${it.tradeline_id}`}
                  className={`rounded-lg p-3 ${
                    prior ? 'border border-amber-200 bg-amber-50' : 'bg-neutral-50'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-2">
                    <strong>{it.creditor}</strong>
                    <span className="text-brand-dim">— {it.account_number}</span>
                    {prior && (
                      <span className="rounded bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-950">
                        {prior.label}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-brand-dim">{it.dispute_reason}</p>
                </li>
              )
            })}
          </ul>
          {p.missing_address && (
            <label className="mt-3 block text-sm">
              <span className="font-medium text-brand-text">Furnisher address (one line per row)</span>
              <textarea
                className="mt-1 w-full rounded-lg border border-brand-border px-3 py-2 text-sm min-h-[80px]"
                value={overrides[p.recipient_name] || ''}
                onChange={(e) => setOverrides({ ...overrides, [p.recipient_name]: e.target.value })}
              />
            </label>
          )}
        </div>
      ))}

      {loading && status && <ProgressPanel status={status} />}
      {error && <p className="text-sm text-red-600">{error}</p>}

      <div className="flex flex-wrap gap-3">
        {identityReady === false && canBypassIdentity ? (
          <label className="w-full flex items-start gap-2 text-sm text-brand-text">
            <input
              type="checkbox"
              className="mt-1"
              checked={bypassMissingIdentity}
              onChange={(event) => setBypassMissingIdentity(event.target.checked)}
            />
            <span>
              <span className="font-medium">Bypass required documents:</span> generate without the
              missing file(s). Letters will omit any enclosure that is still missing.
            </span>
          </label>
        ) : null}
        <button
          type="button"
          className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90 disabled:opacity-50"
          disabled={loading || (identityReady !== true && !(bypassMissingIdentity && canBypassIdentity))}
          onClick={() => void generate()}
        >
          Generate letters
        </button>
        {identityReady === false && !bypassMissingIdentity && (
          <p className="w-full text-sm text-amber-800">
            Add a government photo ID, a photo of mail, and a Social Security card, or email a request, first.
            {canBypassIdentity ? ' Or enable the bypass above.' : ''}
          </p>
        )}
        {embedded && onStepChange ? (
          <button
            type="button"
            className="rounded-lg border border-brand-border px-4 py-2 text-sm font-medium text-brand-text hover:bg-neutral-50"
            onClick={() => onStepChange('review')}
          >
            Back
          </button>
        ) : (
          <Link
            href={disputeLettersStandaloneHref(sessionId, 'review')}
            className="rounded-lg border border-brand-border px-4 py-2 text-sm font-medium text-brand-text hover:bg-neutral-50"
          >
            Back
          </Link>
        )}
      </div>
    </div>
  )
}
