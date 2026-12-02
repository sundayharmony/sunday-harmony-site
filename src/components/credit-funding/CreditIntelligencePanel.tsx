'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import { BureauScoresPanel } from '@/components/dispute-letters/BureauScoresPanel'
import CreditIntelligenceDashboard from '@/components/dispute-letters/CreditIntelligenceDashboard'
import CreditProgressPanel from '@/components/dispute-letters/CreditProgressPanel'
import DisputeLettersWorkflow from '@/components/dispute-letters/DisputeLettersWorkflow'
import DisputeRoundsPanel from '@/components/dispute-letters/DisputeRoundsPanel'
import { ProgressPanel } from '@/components/dispute-letters/ProgressPanel'
import { DISPUTE_LETTER_MAX_MB } from '@/lib/dispute-letters-storage'
import CreditReportsOnFile, { useViewDisputeSessionReport } from '@/components/credit-funding/CreditReportsOnFile'
import {
  fetchDisputeSessionsForApplication,
  rebuildDisputeIntelligence,
  analyzeReport,
  deleteDisputeSession,
  resetApplicationDisputeWork,
} from '@/lib/dispute-letters/client-api'
import {
  buildAllBureauProgress,
  formatProgressDate,
  snapshotFromSession,
} from '@/lib/dispute-letters/credit-progress'
import {
  formatBureauCoverageLabel,
  getSessionBureauCoverage,
  intelligenceFromSession,
  sessionReportDate,
} from '@/lib/dispute-letters/bureau-coverage'
import {
  hasAnyBureauScore,
  resolveBureauScoresAcrossReports,
} from '@/lib/dispute-letters/bureau-score-history'
import { uploadDisputeLetterToSignedUrl } from '@/lib/dispute-letters/upload-client'
import type {
  CreditIntelligenceReport,
  DisputeSessionListItem,
  FundingContextPayload,
} from '@/lib/dispute-letters/types'
import { BUREAU_LABELS } from '@/lib/dispute-letters/types'
import { emptyReportMessage } from '@/lib/dispute-letters/empty-report'
import { canUploadAsIs, combineReportFiles, groupReportFiles } from '@/lib/dispute-letters/combine-report-files'
import { readReportPicturesInBrowser } from '@/lib/dispute-letters/browser-ocr'
import { type DisputeLetterStep } from '@/lib/dispute-letters/workflow'

function shortFileName(name: string): string {
  if (name.length <= 28) return name
  const ext = name.includes('.') ? name.slice(name.lastIndexOf('.')) : ''
  return `${name.slice(0, 24 - ext.length)}…${ext}`
}

type PanelView = 'analysis' | 'letters'

export type CreditIntelligenceIntakeReport = {
  id: string
  file_name: string
  signedUrl?: string
  created_at?: string
  document_type?: string
}

export default function CreditIntelligencePanel({
  applicationId,
  fundingContext,
  intakeCreditReports = [],
  initialView = 'analysis',
  initialLetterStep = 'health',
  initialSessionId = null,
  section,
  onOpenAnalysis,
}: {
  applicationId: string
  fundingContext: FundingContextPayload
  intakeCreditReports?: CreditIntelligenceIntakeReport[]
  initialView?: PanelView
  initialLetterStep?: DisputeLetterStep
  initialSessionId?: string | null
  section?: 'analysis' | 'disputes'
  onOpenAnalysis?: () => void
}) {
  const [sessions, setSessions] = useState<DisputeSessionListItem[]>([])
  const [activeId, setActiveId] = useState<string | null>(initialSessionId)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [intelligence, setIntelligence] = useState<CreditIntelligenceReport | null>(null)
  const [view, setView] = useState<PanelView>(initialView)
  const [letterStep, setLetterStep] = useState<DisputeLetterStep>(initialLetterStep)
  const { viewSessionReport, busySessionId, viewError, setViewError } = useViewDisputeSessionReport()

  const load = useCallback(async (preferId?: string) => {
    setLoading(true)
    setError('')
    try {
      const data = await fetchDisputeSessionsForApplication(applicationId)
      const list = data.sessions || []
      setSessions(list)
      const preferredReady = (id?: string) => {
        const match = id ? list.find((s) => s.id === id) : undefined
        return match?.status === 'ready' ? match : undefined
      }
      const preferred =
        preferredReady(preferId) ||
        preferredReady(initialSessionId || undefined) ||
        list.find((s) => s.status === 'ready') ||
        list[0]
      if (preferred) {
        setActiveId(preferred.id)
        setIntelligence(intelligenceFromSession(preferred))
      } else {
        setActiveId(null)
        setIntelligence(null)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load credit intelligence')
    } finally {
      setLoading(false)
    }
  }, [applicationId, initialSessionId])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    setView(section === 'disputes' ? 'letters' : section === 'analysis' ? 'analysis' : initialView)
    setLetterStep(initialLetterStep)
    if (initialSessionId) setActiveId(initialSessionId)
  }, [initialView, initialLetterStep, initialSessionId, section])

  function selectSession(id: string) {
    // Each report (often one bureau) has its own letters: start its steps from the top
    // instead of staying on the last report's Letters or Confirm step.
    if (id !== activeId) setLetterStep('health')
    setActiveId(id)
    const s = sessions.find((x) => x.id === id)
    setIntelligence(s ? intelligenceFromSession(s) : null)
    setSuccess('')
  }

  async function removeSession(sessionId: string) {
    const target = sessions.find((s) => s.id === sessionId)
    const label = target ? shortFileName(target.file_name) : 'this report'
    if (
      !window.confirm(
        `Remove “${label}” from report history? This deletes the upload and analysis so you can start fresh.`
      )
    ) {
      return
    }
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await deleteDisputeSession(sessionId)
      const remaining = sessions.filter((s) => s.id !== sessionId)
      setSessions(remaining)
      if (activeId === sessionId) {
        const next =
          remaining.find((s) => s.status === 'ready') || remaining[0] || null
        setActiveId(next?.id ?? null)
        setIntelligence(next ? intelligenceFromSession(next) : null)
        setView('analysis')
      }
      setSuccess('Report removed from history.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to remove report')
    } finally {
      setBusy(false)
    }
  }

  async function clearAllHistory() {
    if (sessions.length === 0) return
    if (
      !window.confirm(
        `Remove all ${sessions.length} report(s), generated letters, and dispute round history for this client? This returns Credit Intelligence to before the first report was uploaded.`
      )
    ) {
      return
    }
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      await resetApplicationDisputeWork(applicationId)
      await load()
      setActiveId(null)
      setIntelligence(null)
      setView('analysis')
      setSuccess('Report, letter, and round history cleared.')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to clear history')
    } finally {
      setBusy(false)
    }
  }

  function openLetters(step: DisputeLetterStep = 'health') {
    if (!activeId) return
    setLetterStep(step)
    setView('letters')
  }

  const progressByBureau = useMemo(
    () => buildAllBureauProgress(sessions, activeId),
    [sessions, activeId]
  )

  const hasBureauProgress = useMemo(
    () => Object.values(progressByBureau).some((p) => (p?.readyCount || 0) >= 1),
    [progressByBureau]
  )

  const hasComparableProgress = useMemo(
    () =>
      Object.values(progressByBureau).some(
        (p) => (p?.readyCount || 0) >= 2 && !!p?.current && !!p?.baseline
      ),
    [progressByBureau]
  )

  const [progressCompareMode, setProgressCompareMode] = useState<'baseline' | 'previous'>(
    'baseline'
  )

  const bureauScoreState = useMemo(
    () => resolveBureauScoresAcrossReports({ sessions, selectedSessionId: activeId }),
    [sessions, activeId]
  )

  const activeSession = sessions.find((s) => s.id === activeId) || null
  const emptyReportWarning =
    activeSession?.status === 'ready' ? emptyReportMessage(activeSession.report_json) : null

  const readyChronological = useMemo(() => {
    return sessions
      .filter((s) => s.status === 'ready' && snapshotFromSession(s))
      .slice()
      .sort(
        (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
      )
  }, [sessions])

  const firstReadyId = readyChronological[0]?.id ?? null
  const latestReadyId = readyChronological[readyChronological.length - 1]?.id ?? null
  const previousReadyId =
    activeId && readyChronological.length > 1
      ? (() => {
          const idx = readyChronological.findIndex((s) => s.id === activeId)
          return idx > 0 ? readyChronological[idx - 1].id : null
        })()
      : null

  async function readOneReport(picked: File[], say: (message: string) => void): Promise<string> {
    let file = picked[0]
    if (!canUploadAsIs(picked)) {
      // Screenshots and cropped page PDFs of one report become one PDF, read locally by OCR.
      say(`Combining ${picked.length} file${picked.length === 1 ? '' : 's'} into one report…`)
      file = await combineReportFiles(picked)
    }
    if (file.size > DISPUTE_LETTER_MAX_MB * 1024 * 1024) {
      throw new Error(`File too large (max ${DISPUTE_LETTER_MAX_MB} MB)`)
    }
    const urlRes = await fetch('/api/admin/dispute-letters/upload-url', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fileName: file.name,
        contentType: file.type || 'application/octet-stream',
        fileSize: file.size,
        applicationUuid: applicationId,
      }),
    })
    if (!urlRes.ok) {
      const d = await urlRes.json().catch(() => ({}))
      throw new Error(d.error || 'Upload URL failed')
    }
    const { sessionId, signedUrl, path, token } = await urlRes.json()

    // Screenshots and scans are read here, on this computer; the server only parses the text.
    let ocrText = ''
    try {
      ocrText = await readReportPicturesInBrowser(file, (m) => say(`${m} Keep this tab open.`))
    } catch {
      ocrText = '' // fall back to reading on the server
    }

    say('Uploading credit report…')
    await uploadDisputeLetterToSignedUrl(signedUrl, token, file, (pct) => {
      say(`Uploading credit report… ${pct}%`)
    })

    say('Running Credit Intelligence analysis…')
    const result = await analyzeReport(sessionId, path, file.name, say, ocrText)

    say('Merging funding application context…')
    try {
      const rebuilt = await rebuildDisputeIntelligence(sessionId, fundingContext)
      setIntelligence(rebuilt.credit_intelligence)
    } catch {
      setIntelligence(result.report.credit_intelligence || null)
    }
    return sessionId
  }

  async function onFiles(picked: File[]) {
    setError('')
    setSuccess('')
    if (!picked.length) return
    setBusy(true)
    setStatus('Preparing upload…')
    // Reports named for different bureaus are read one after another, as separate reports.
    const groups = groupReportFiles(picked)
    const failures: string[] = []
    let lastId = ''
    for (const [index, group] of groups.entries()) {
      const label = groups.length > 1 ? `Report ${index + 1} of ${groups.length} (${group[0].name}): ` : ''
      try {
        lastId = await readOneReport(group, (message) => setStatus(label + message))
        setActiveId(lastId)
        await load(lastId)
      } catch (e) {
        const message = e instanceof Error ? e.message : 'Upload/analysis failed'
        failures.push(groups.length > 1 ? `${group[0].name}: ${message}` : message)
      }
    }
    setStatus('')
    if (!lastId) await load().catch(() => undefined)
    if (failures.length) setError(failures.join(' · '))
    else if (groups.length > 1) setSuccess(`${groups.length} reports read.`)
    setBusy(false)
  }

  async function refreshWithFundingContext() {
    if (!activeId) return
    setBusy(true)
    setError('')
    setSuccess('')
    try {
      const rebuilt = await rebuildDisputeIntelligence(activeId, fundingContext)
      setIntelligence(rebuilt.credit_intelligence)
      await load()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to refresh intelligence')
    } finally {
      setBusy(false)
    }
  }

  async function downloadPdf() {
    if (!activeId) return
    setBusy(true)
    setError('')
    setSuccess('')
    setStatus('Generating PDF…')
    try {
      const res = await fetch(`/api/admin/dispute-letters/${activeId}/intelligence/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ funding_context: fundingContext }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to generate PDF')
      }
      const blob = await res.blob()
      const disposition = res.headers.get('Content-Disposition') || ''
      const match = disposition.match(/filename="([^"]+)"/)
      const filename = match?.[1] || 'Credit-Analysis.pdf'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setSuccess('PDF downloaded.')
      setStatus('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to download PDF')
      setStatus('')
    } finally {
      setBusy(false)
    }
  }

  async function sendPdfToClient() {
    if (!activeId) return
    const confirmed = window.confirm(
      'Share this Credit Profile Analysis PDF to the client portal and email the client?'
    )
    if (!confirmed) return

    setBusy(true)
    setError('')
    setSuccess('')
    setStatus('Generating and sending PDF…')
    try {
      const res = await fetch(`/api/admin/credit-funding/${applicationId}/send-intelligence-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeId,
          notifyEmail: true,
          funding_context: fundingContext,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send PDF')
      }
      setSuccess(
        data.emailed
          ? `PDF shared to portal and emailed (${data.fileName || 'Credit Analysis'}).`
          : `PDF shared to portal (${data.fileName || 'Credit Analysis'}).`
      )
      setStatus('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send PDF')
      setStatus('')
    } finally {
      setBusy(false)
    }
  }

  async function downloadProgressPdf() {
    if (!activeId) return
    setBusy(true)
    setError('')
    setSuccess('')
    setStatus('Generating credit progress PDF…')
    try {
      const res = await fetch(`/api/admin/dispute-letters/${activeId}/progress/pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ compareMode: progressCompareMode }),
      })
      if (!res.ok) {
        const data = await res.json().catch(() => ({}))
        throw new Error(data.error || 'Failed to generate progress PDF')
      }
      const blob = await res.blob()
      const disposition = res.headers.get('Content-Disposition') || ''
      const match = disposition.match(/filename="([^"]+)"/)
      const filename = match?.[1] || 'Credit-Progress.pdf'
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = filename
      document.body.appendChild(a)
      a.click()
      a.remove()
      URL.revokeObjectURL(url)
      setSuccess('Credit progress PDF downloaded.')
      setStatus('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to download progress PDF')
      setStatus('')
    } finally {
      setBusy(false)
    }
  }

  async function sendProgressPdfToClient() {
    if (!activeId) return
    const confirmed = window.confirm(
      'Share this Credit Progress Report PDF (before/after scores and account changes — no funding content) to the client portal and email the client?'
    )
    if (!confirmed) return

    setBusy(true)
    setError('')
    setSuccess('')
    setStatus('Generating and sending progress PDF…')
    try {
      const res = await fetch(`/api/admin/credit-funding/${applicationId}/send-progress-pdf`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sessionId: activeId,
          notifyEmail: true,
          compareMode: progressCompareMode,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send progress PDF')
      }
      setSuccess(
        data.emailed
          ? `Progress PDF shared to portal and emailed (${data.fileName || 'Credit Progress'}).`
          : `Progress PDF shared to portal (${data.fileName || 'Credit Progress'}).`
      )
      setStatus('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to send progress PDF')
      setStatus('')
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return <p className="text-sm text-brand-dim">Loading credit analysis…</p>
  }

  return (
    <div className="space-y-5">
      {section !== 'disputes' && (
        <CreditReportsOnFile applicationId={applicationId} intakeReports={intakeCreditReports} />
      )}

      {section !== 'disputes' && (
      <div className="rounded-xl border border-brand-border bg-white p-4">
        <h3 className="text-base font-bold text-brand-text">Credit analysis</h3>
        <p className="mt-1 text-sm text-brand-muted">
          Upload reports and review the profile analysis. Staff funding scores are on Overview.
        </p>

        <label className="mt-4 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand-border bg-neutral-50 px-4 py-8 cursor-pointer hover:bg-neutral-100 transition-colors">
          <span className="text-sm font-semibold text-brand-text">
            {busy ? 'Working…' : 'Upload credit report'}
          </span>
          <span className="text-xs text-brand-dim">PDF, HTML, DOCX, images · max {DISPUTE_LETTER_MAX_MB} MB</span>
          <span className="text-xs text-brand-dim text-center">
            Select several reports at once (e.g. Experian, Equifax and TransUnion): files named for different
            bureaus are read one after another. Screenshots of one report with no bureau in the name are read together.
          </span>
          <input
            type="file"
            className="hidden"
            disabled={busy}
            multiple
            accept=".pdf,.html,.htm,.docx,.doc,.png,.jpg,.jpeg,.webp,.heic,.heif,.gif,.bmp,.txt,image/*"
            onChange={(e) => {
              const picked = Array.from(e.target.files || [])
              if (picked.length) void onFiles(picked)
              e.target.value = ''
            }}
          />
        </label>

        {busy && status && (
          <div className="mt-3 space-y-2">
            <ProgressPanel status={status} />
            <p className="text-sm text-brand-dim">
              Scores below stay on the last completed report until this upload finishes assessment.
            </p>
          </div>
        )}
        {error && <p className="mt-3 text-sm text-brand-red">{error}</p>}
        {viewError && <p className="mt-3 text-sm text-brand-red">{viewError}</p>}
        {success && <p className="mt-3 text-sm text-emerald-700">{success}</p>}
      </div>
      )}

      {sessions.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-wrap gap-2 items-center justify-between">
            <span className="text-xs font-semibold text-brand-dim uppercase">Reports</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void clearAllHistory()}
              className="text-xs font-semibold text-brand-red hover:underline disabled:opacity-50"
            >
              Clear all
            </button>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            {sessions.map((s) => {
              const reportDate = sessionReportDate(s)
              const coverage = getSessionBureauCoverage(s)
              const badges: string[] = []
              if (s.id === firstReadyId) badges.push('First')
              if (s.id === previousReadyId && s.id !== firstReadyId) badges.push('Previous')
              if (s.id === latestReadyId && sessions.filter((x) => x.status === 'ready').length > 1) {
                badges.push('Latest')
              }
              return (
                <div
                  key={s.id}
                  className={`relative flex flex-col text-left text-xs font-semibold rounded-lg border ${
                    activeId === s.id
                      ? 'border-accent bg-accent/10 text-brand-text'
                      : 'border-brand-border text-brand-dim'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => selectSession(s.id)}
                    className="px-3 py-2 pr-8 text-left hover:bg-neutral-50/80 rounded-lg"
                  >
                    <span className="block">{formatProgressDate(reportDate)}</span>
                    <span className="block font-medium text-[11px] opacity-80">
                      {shortFileName(s.file_name)} · {s.status}
                    </span>
                    {coverage.bureaus.length > 0 && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {coverage.coverage === 'tri_merge' ? (
                          <span className="inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-sky-50 text-sky-800 border border-sky-100">
                            3-bureau
                          </span>
                        ) : (
                          coverage.bureaus.map((b) => (
                            <span
                              key={b}
                              className="inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-sky-50 text-sky-800 border border-sky-100"
                            >
                              {BUREAU_LABELS[b]}
                            </span>
                          ))
                        )}
                      </span>
                    )}
                    {coverage.bureaus.length === 0 && s.status === 'ready' && (
                      <span className="mt-1 block text-[10px] font-medium text-brand-muted">
                        {formatBureauCoverageLabel(coverage)}
                      </span>
                    )}
                    {badges.length > 0 && (
                      <span className="mt-1 flex flex-wrap gap-1">
                        {badges.map((b) => (
                          <span
                            key={b}
                            className="inline-block rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide bg-neutral-100 text-brand-dim"
                          >
                            {b}
                          </span>
                        ))}
                      </span>
                    )}
                  </button>
                  <button
                    type="button"
                    title="Remove from history"
                    aria-label={`Remove ${shortFileName(s.file_name)} from history`}
                    disabled={busy}
                    onClick={(e) => {
                      e.stopPropagation()
                      void removeSession(s.id)
                    }}
                    className="absolute top-1 right-1 flex h-6 w-6 items-center justify-center rounded text-brand-dim hover:bg-red-50 hover:text-brand-red disabled:opacity-40"
                  >
                    ×
                  </button>
                </div>
              )
            })}
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            {activeId && !section && (
              <div className="flex rounded-lg border border-brand-border overflow-hidden">
                <button
                  type="button"
                  onClick={() => setView('analysis')}
                  className={`px-3 py-1.5 text-xs font-semibold ${
                    view === 'analysis'
                      ? 'bg-brand-text text-white'
                      : 'bg-white text-brand-dim hover:bg-neutral-50'
                  }`}
                >
                  Analysis
                </button>
                <button
                  type="button"
                  disabled={!(activeId && sessions.some((s) => s.id === activeId && s.status === 'ready'))}
                  onClick={() => openLetters('health')}
                  className={`px-3 py-1.5 text-xs font-semibold border-l border-brand-border disabled:opacity-40 ${
                    view === 'letters'
                      ? 'bg-brand-text text-white'
                      : 'bg-white text-brand-dim hover:bg-neutral-50'
                  }`}
                >
                  Dispute letters
                </button>
              </div>
            )}
            {activeId && (
              <button
                type="button"
                disabled={Boolean(busySessionId)}
                onClick={() => {
                  setViewError('')
                  void viewSessionReport(activeId)
                }}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-accent text-accent hover:bg-accent/5 disabled:opacity-50"
              >
                {busySessionId === activeId ? 'Opening…' : 'View credit report'}
              </button>
            )}
            {activeId && view === 'analysis' && (
              <div className="flex flex-wrap gap-2 items-center">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void refreshWithFundingContext()}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-brand-text text-white hover:bg-neutral-800 disabled:opacity-50"
                >
                  {intelligence ? 'Refresh analysis' : 'Generate analysis'}
                </button>
                {intelligence && (
                  <>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void downloadPdf()}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-brand-border text-brand-text hover:bg-neutral-50 disabled:opacity-50"
                    >
                      Download PDF
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void sendPdfToClient()}
                      className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-brand-border text-brand-text hover:bg-neutral-50 disabled:opacity-50"
                    >
                      Send to client
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {hasBureauProgress && view === 'analysis' && (
        <div className="space-y-3">
          <CreditProgressPanel progressByBureau={progressByBureau} />
          {hasComparableProgress && activeId && (
            <div className="flex flex-wrap items-center gap-2 rounded-xl border border-brand-border bg-white px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-brand-text">Client progress PDF</p>
                <p className="text-xs text-brand-muted">
                  Compares each bureau separately: first tri-merge vs latest report for that bureau
                  (individual bureau uploads count). Scores and account changes only — no funding eligibility.
                </p>
              </div>
              <div className="flex rounded-lg border border-brand-border overflow-hidden">
                <button
                  type="button"
                  onClick={() => setProgressCompareMode('baseline')}
                  className={`px-2.5 py-1 text-[11px] font-semibold ${
                    progressCompareMode === 'baseline'
                      ? 'bg-brand-text text-white'
                      : 'bg-white text-brand-dim hover:bg-neutral-50'
                  }`}
                >
                  vs first
                </button>
                <button
                  type="button"
                  onClick={() => setProgressCompareMode('previous')}
                  className={`px-2.5 py-1 text-[11px] font-semibold border-l border-brand-border ${
                    progressCompareMode === 'previous'
                      ? 'bg-brand-text text-white'
                      : 'bg-white text-brand-dim hover:bg-neutral-50'
                  }`}
                >
                  vs previous
                </button>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void downloadProgressPdf()}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-brand-border text-brand-text hover:bg-neutral-50 disabled:opacity-50"
              >
                Download progress PDF
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void sendProgressPdfToClient()}
                className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-brand-border text-brand-text hover:bg-neutral-50 disabled:opacity-50"
              >
                Send progress PDF
              </button>
            </div>
          )}
        </div>
      )}

      {section !== 'analysis' && <DisputeRoundsPanel applicationId={applicationId} sessionId={activeId} />}

      {view === 'letters' && activeId && activeSession?.status === 'ready' ? (
        <DisputeLettersWorkflow
          sessionId={activeId}
          step={letterStep}
          onStepChange={setLetterStep}
          onBackToAnalysis={() => {
            if (onOpenAnalysis) onOpenAnalysis()
            else setView('analysis')
          }}
        />
      ) : section === 'disputes' ? (
        <div className="rounded-xl border border-dashed border-brand-border bg-neutral-50 p-8 text-center">
          <p className="text-sm font-semibold text-brand-text">
            {activeId ? 'This report is not ready for disputes yet.' : 'No dispute file is ready for this client.'}
          </p>
          <button
            type="button"
            onClick={() => onOpenAnalysis?.()}
            className="mt-3 text-sm font-semibold text-accent hover:underline"
          >
            Open analysis
          </button>
        </div>
      ) : (
        <>
          {!emptyReportWarning && (activeSession?.report_json?.read_warnings?.length ?? 0) > 0 && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            >
              <p className="font-semibold">Check this read before sending letters</p>
              <ul className="mt-1 list-disc pl-5">
                {activeSession?.report_json?.read_warnings?.map((w) => <li key={w}>{w}</li>)}
              </ul>
            </div>
          )}
          {emptyReportWarning && (
            <div
              role="alert"
              className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-950"
            >
              <p className="font-semibold">This report was not read</p>
              <p className="mt-1">{emptyReportWarning}</p>
            </div>
          )}

          <BureauScoresPanel
            scores={bureauScoreState.scores}
            origins={bureauScoreState.origins}
            title="Credit Bureau Scores"
            subtitle={
              hasAnyBureauScore(bureauScoreState.scores)
                ? 'Most recent score on file for each bureau across all uploaded reports.'
                : 'Upload a credit report to see bureau scores'
            }
          />

          {intelligence ? (
            <CreditIntelligenceDashboard
              intelligence={intelligence}
              fundingBlockTitle="Report funding readiness (advisory)"
              fundingBlockSubtitle="Generated from the credit report. It does not replace the staff assessment on Overview."
            />
          ) : (
            <div className="rounded-xl border border-dashed border-brand-border bg-neutral-50 p-8 text-center">
              <p className="text-sm font-semibold text-brand-text">No credit analysis yet</p>
              <p className="mt-1 text-sm text-brand-dim">
                Upload this client&apos;s credit report to generate a full profile analysis and dispute plan.
              </p>
            </div>
          )}
        </>
      )}
    </div>
  )
}
