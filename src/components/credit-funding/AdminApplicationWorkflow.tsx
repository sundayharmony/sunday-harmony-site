'use client'

import { useEffect, useId, useRef, useState } from 'react'
import StatusBadge from '@/components/ui/StatusBadge'
import { WorkflowStepStrip } from '@/components/credit-funding/WorkflowStepStrip'
import { buildWorkflowSteps, type WorkflowHistoryItem } from '@/lib/credit-funding-workflow-steps'
import { getCreditFundingFileValidationError, defaultDocumentDisplayTitle } from '@/lib/credit-funding-types'
import {
  APPLICATION_STATUSES,
  FUNDING_WORKFLOW_ONLY_STATUSES,
  STATUS_ACTION_HINTS,
  STATUS_DESCRIPTIONS,
  STATUS_LABELS,
  getNextWorkflowStatus,
  getPreviousWorkflowStatus,
  getWorkflowStepDistance,
  isInWorkflow,
  isSideWorkflowStatus,
  isTerminalStatus,
  type ApplicationStatus,
} from '@/lib/credit-funding-types'

const inputClass =
  'w-full py-2 px-3 bg-neutral-50 border border-brand-border rounded-lg text-sm outline-none focus:border-accent'

export interface WorkflowAttachment {
  file: File
  title: string
}

export interface WorkflowStepPayload {
  status: ApplicationStatus
  notes?: string
  attachments?: WorkflowAttachment[]
  notifyClient: boolean
}

interface Props {
  currentStatus: ApplicationStatus
  history?: WorkflowHistoryItem[]
  statusNotes: string
  onStatusNotesChange: (notes: string) => void
  onStatusChange: (payload: WorkflowStepPayload) => Promise<boolean>
  saving?: boolean
  pendingDocCount?: number
  /** When true, include funding_review → approved on the linear path. */
  needsFunding?: boolean
}

export default function AdminApplicationWorkflow({
  currentStatus,
  history = [],
  statusNotes,
  onStatusNotesChange,
  onStatusChange,
  saving = false,
  pendingDocCount = 0,
  needsFunding = false,
}: Props) {
  const fid = useId()
  const [manualStatus, setManualStatus] = useState(currentStatus)
  const [attachments, setAttachments] = useState<WorkflowAttachment[]>([])
  const [attachmentError, setAttachmentError] = useState('')
  const [notifyClient, setNotifyClient] = useState(true)
  const fileInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    setManualStatus(currentStatus)
  }, [currentStatus])

  const steps = buildWorkflowSteps(currentStatus, history, needsFunding)
  const nextStatus = getNextWorkflowStatus(currentStatus, needsFunding)
  const prevStatus = getPreviousWorkflowStatus(currentStatus, needsFunding)
  const terminal = isTerminalStatus(currentStatus)
  const inWorkflow = isInWorkflow(currentStatus, needsFunding)
  const currentHistory = history.find((h) => h.status === currentStatus)
  const manualStatuses = APPLICATION_STATUSES.filter((s) => {
    if (isSideWorkflowStatus(s)) return true
    if (needsFunding) return true
    if (FUNDING_WORKFLOW_ONLY_STATUSES.includes(s) && s !== currentStatus) return false
    return true
  })
  const canMarkCompleted = currentStatus === 'approved'

  const buildPayload = (status: ApplicationStatus, notes?: string): WorkflowStepPayload => ({
    status,
    notes: notes || statusNotes || undefined,
    attachments: attachments.length > 0 ? attachments : undefined,
    notifyClient,
  })

  const clearStepFields = () => {
    onStatusNotesChange('')
    setAttachments([])
    setAttachmentError('')
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const submitStep = async (status: ApplicationStatus, notes?: string) => {
    const saved = await onStatusChange(buildPayload(status, notes))
    if (saved) {
      clearStepFields()
    }
  }

  const handleAdvance = () => {
    if (!nextStatus) return
    void submitStep(nextStatus)
  }

  const handleBack = () => {
    if (!prevStatus) return
    void submitStep(prevStatus)
  }

  const handleDecline = () => {
    if (!window.confirm('Decline this application? The client will be notified by email.')) return
    void submitStep('declined', statusNotes || 'Application declined')
  }

  const handleComplete = () => {
    void submitStep('completed', statusNotes || 'Application completed')
  }

  const handleArchive = () => {
    if (!window.confirm('Archive this application?')) return
    void submitStep('archived', statusNotes || 'Application archived')
  }

  const handleManualApply = () => {
    if (manualStatus === currentStatus) return
    const distance = getWorkflowStepDistance(currentStatus, manualStatus, needsFunding)
    if (distance > 1 || isTerminalStatus(manualStatus)) {
      const label = STATUS_LABELS[manualStatus]
      if (!window.confirm(`Set status to "${label}"? The client will be notified if notification is enabled.`)) return
    }
    void submitStep(manualStatus)
  }

  const handleFilesSelected = (fileList: FileList | null) => {
    setAttachmentError('')
    if (!fileList?.length) return

    const next: WorkflowAttachment[] = [...attachments]
    for (const file of Array.from(fileList)) {
      if (next.length >= 5) {
        setAttachmentError('Maximum 5 attachments per step')
        break
      }
      const err = getCreditFundingFileValidationError(file)
      if (err) {
        setAttachmentError(err)
        continue
      }
      next.push({ file, title: defaultDocumentDisplayTitle(file.name) })
    }
    setAttachments(next)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const updateAttachmentTitle = (index: number, title: string) => {
    setAttachments((prev) => prev.map((item, i) => (i === index ? { ...item, title } : item)))
  }

  const removeAttachment = (index: number) => {
    setAttachments((prev) => prev.filter((_, i) => i !== index))
  }

  const advanceLabel = nextStatus
    ? (currentStatus === 'credit_analysis_complete' && needsFunding
        ? 'Start funding review'
        : currentStatus === 'credit_analysis_complete' && !needsFunding
          ? 'Mark completed'
          : STATUS_ACTION_HINTS[currentStatus] || `Advance to ${STATUS_LABELS[nextStatus]}`)
    : null

  const hasStepContent = Boolean(statusNotes.trim()) || attachments.length > 0

  return (
    <div className="mb-5 bg-white border-2 border-brand-border rounded-2xl p-4 sm:p-6 shadow-[0_12px_28px_-20px_rgba(10,10,10,0.45)]">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-brand-text">Workflow</h3>
          <p className="text-sm text-brand-dim mt-0.5">Advance the case step by step</p>
        </div>
        <StatusBadge status={currentStatus} />
      </div>

      <WorkflowStepStrip steps={steps} layout="horizontal" size="prominent" />

      <div className="mt-4 p-4 bg-neutral-50 rounded-xl border border-brand-border">
        <p className="text-base font-semibold text-brand-text">
          {STATUS_LABELS[currentStatus]}
          {pendingDocCount > 0 && (
            <span className="ml-2 text-xs font-bold text-orange-700 bg-orange-100 px-2 py-0.5 rounded-full">
              {pendingDocCount} doc request{pendingDocCount !== 1 ? 's' : ''} pending
            </span>
          )}
        </p>
        <p className="text-xs text-brand-muted mt-1 leading-relaxed">
          {STATUS_DESCRIPTIONS[currentStatus]}
        </p>
        {currentHistory && (
          <p className="text-xs text-brand-dim mt-2">
            Last updated: {new Date(currentHistory.created_at).toLocaleString()}
            {currentHistory.notes ? ` — ${currentHistory.notes}` : ''}
          </p>
        )}

        <div className="mt-3 space-y-3">
          <div>
            <label htmlFor={`${fid}-note`} className="text-xs font-semibold text-brand-dim">Note for client (optional)</label>
            <textarea id={`${fid}-note`}
              className={`${inputClass} mt-1 min-h-[72px] resize-y`}
              placeholder="Included in the client portal and email when you notify them"
              value={statusNotes}
              onChange={(e) => onStatusNotesChange(e.target.value)}
              disabled={saving}
            />
          </div>

          <div>
            <label htmlFor={`${fid}-files`} className="text-xs font-semibold text-brand-dim">Attach documents (optional)</label>
            <p className="text-[11px] text-brand-dim mt-0.5 mb-1.5">
              PDF, JPG, PNG, or TXT — up to 5 files. Shared in portal and referenced in email.
            </p>
            <input id={`${fid}-files`}
              ref={fileInputRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.txt"
              multiple
              disabled={saving || attachments.length >= 5}
              onChange={(e) => handleFilesSelected(e.target.files)}
              className="block w-full text-xs text-brand-muted file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-white file:text-brand-text hover:file:bg-neutral-100"
            />
            {attachmentError && <p className="text-xs text-red-600 mt-1">{attachmentError}</p>}
            {attachments.length > 0 && (
              <ul className="mt-2 space-y-2">
                {attachments.map((attachment, index) => (
                  <li
                    key={`${attachment.file.name}-${index}`}
                    className="bg-white border border-brand-border rounded-lg px-2 py-2 space-y-1.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-[11px] text-brand-dim">{attachment.file.name}</span>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => removeAttachment(index)}
                        className="text-red-600 font-semibold shrink-0 hover:underline text-xs"
                      >
                        Remove
                      </button>
                    </div>
                    <div>
                      <label htmlFor={`${fid}-title-${index}`} className="text-[11px] font-semibold text-brand-dim">Title</label>
                      <input id={`${fid}-title-${index}`}
                        type="text"
                        value={attachment.title}
                        onChange={(e) => updateAttachmentTitle(index, e.target.value)}
                        disabled={saving}
                        placeholder="Document title shown to client"
                        maxLength={200}
                        className={`${inputClass} mt-0.5 text-xs`}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <label className="flex items-start gap-2 text-xs text-brand-muted cursor-pointer">
            <input
              type="checkbox"
              checked={notifyClient}
              onChange={(e) => setNotifyClient(e.target.checked)}
              disabled={saving}
              className="mt-0.5"
            />
            <span>
              Notify client by email and portal
              {hasStepContent && notifyClient && (
                <span className="block text-brand-dim mt-0.5">Note and attachments will be sent with this step</span>
              )}
            </span>
          </label>
        </div>

        {inWorkflow && !terminal && (
          <div className="mt-4 flex flex-wrap gap-2">
            {prevStatus && (
              <button
                type="button"
                disabled={saving}
                onClick={handleBack}
                className="px-3 py-2 text-xs font-semibold border border-brand-border rounded-lg hover:bg-white disabled:opacity-50 transition-colors"
              >
                ← {STATUS_LABELS[prevStatus]}
              </button>
            )}
            {nextStatus && (
              <button
                type="button"
                disabled={saving}
                onClick={handleAdvance}
                className="px-4 py-2 text-xs font-semibold bg-brand-text text-white rounded-lg hover:bg-neutral-800 disabled:opacity-50 transition-colors"
              >
                {advanceLabel} →
              </button>
            )}
          </div>
        )}

        <div className="mt-4 pt-4 border-t border-brand-border flex flex-wrap gap-2">
          {canMarkCompleted && (
            <button
              type="button"
              disabled={saving}
              onClick={handleComplete}
              className="px-3 py-2 text-xs font-semibold bg-emerald-700 text-white rounded-lg hover:bg-emerald-800 disabled:opacity-50"
            >
              Mark completed
            </button>
          )}
          {!terminal && currentStatus !== 'declined' && (
            <button
              type="button"
              disabled={saving}
              onClick={handleDecline}
              className="px-3 py-2 text-xs font-semibold text-red-700 border border-red-200 rounded-lg hover:bg-red-50 disabled:opacity-50"
            >
              Decline application
            </button>
          )}
          {(terminal || currentStatus === 'completed') && currentStatus !== 'archived' && (
            <button
              type="button"
              disabled={saving}
              onClick={handleArchive}
              className="px-3 py-2 text-xs font-semibold text-brand-muted border border-brand-border rounded-lg hover:bg-neutral-100 disabled:opacity-50"
            >
              Archive
            </button>
          )}
        </div>
      </div>

      <details className="mt-3 group">
        <summary className="text-xs font-semibold text-brand-dim cursor-pointer hover:text-brand-text list-none flex items-center gap-1">
          <span className="group-open:rotate-90 transition-transform inline-block">›</span>
          Set status manually
        </summary>
        <div className="mt-2 flex flex-wrap gap-2 items-end">
          <div className="flex-1 min-w-[180px]">
            <select
              aria-label="Status"
              className={inputClass}
              value={manualStatus}
              disabled={saving}
              onChange={(e) => setManualStatus(e.target.value as ApplicationStatus)}
            >
              {manualStatuses.map((s) => (
                <option key={s} value={s}>{STATUS_LABELS[s]}</option>
              ))}
            </select>
          </div>
          <button
            type="button"
            disabled={saving || manualStatus === currentStatus}
            onClick={handleManualApply}
            className="px-3 py-2 text-xs font-semibold border border-brand-border rounded-lg hover:bg-neutral-50 disabled:opacity-50"
          >
            Apply
          </button>
        </div>
      </details>
    </div>
  )
}
