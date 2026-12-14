'use client'

import { useEffect, useId, useState } from 'react'
import { todayDateOnly } from '@/lib/date-only'
import BusinessInfoSection from '@/components/credit-funding/BusinessInfoSection'
import SsnInputField from '@/components/credit-funding/SsnInputField'
import {
  CREDIT_GOAL_OPTIONS,
  CREDIT_PROVIDERS,
  FUNDING_TIMEFRAMES,
  requiresBusinessSection,
  type BusinessProfile,
  type ConsentData,
  type CreditProfile,
  type DocumentType,
} from '@/lib/credit-funding-types'
import { IDENTITY_DOCUMENTS, BUSINESS_DOCUMENTS } from '@/lib/credit-funding-document-steps'
import AnnualCreditReportGuide from '@/components/credit-funding/AnnualCreditReportGuide'
import type { IntakeFormPayload } from '@/lib/credit-funding-validation'

const inputClass =
  'w-full py-2.5 px-3 bg-neutral-50 border border-brand-border rounded-lg text-sm text-brand-text outline-none focus:border-accent'
const labelClass = 'block text-xs font-semibold text-brand-muted mb-1'

/** Same shape as the intake payload the API validates. */
type DraftFormState = Omit<IntakeFormPayload, 'intakeKind'>

const emptyForm = (): DraftFormState => ({
  fullName: '',
  dateOfBirth: '',
  ssn: '',
  email: '',
  phone: '',
  address: '',
  city: '',
  state: '',
  zipCode: '',
  creditProfile: {},
  selectedCreditProvider: '',
  providerUsername: '',
  providerPassword: '',
  experianEmail: '',
  experianPassword: '',
  experianSecurityAnswer: '',
  experianPin: '',
  cfpbEmail: '',
  cfpbPassword: '',
  primaryCreditGoalsText: '',
  creditGoals: [],
  fundingAmount: '',
  fundingUse: '',
  ownsBusiness: false,
  businessName: '',
  fundingTimeframe: '',
  goalsNotes: '',
  referredBy: '',
  businessProfile: {},
  consent: { accurateInfo: false, authorizeReview: false, agreeTerms: false },
  typedSignature: '',
  signatureDate: todayDateOnly(),
})

type UploadedDoc = {
  id: string
  document_type: string
  file_name: string
  file_size: number
  scan_status: string
}

type EditorMode = 'draft' | 'admin-intake'

type Props = {
  draftId: string | null
  /** draft = staff drafts; admin-intake = admin corrections on submitted apps */
  mode?: EditorMode
  onClose: () => void
  onSaved: (id: string) => void
  onFinalized: (id: string) => void
}

type SecretsOnFile = {
  ssnSet: boolean
  dateOfBirthSet: boolean
  providerUsernameSet: boolean
  providerPasswordSet: boolean
  experianEmailSet: boolean
  experianPasswordSet: boolean
  experianSecurityAnswerSet: boolean
  experianPinSet: boolean
  cfpbEmailSet: boolean
  cfpbPasswordSet: boolean
  typedSignatureSet: boolean
}

const emptySecretsOnFile = (): SecretsOnFile => ({
  ssnSet: false,
  dateOfBirthSet: false,
  providerUsernameSet: false,
  providerPasswordSet: false,
  experianEmailSet: false,
  experianPasswordSet: false,
  experianSecurityAnswerSet: false,
  experianPinSet: false,
  cfpbEmailSet: false,
  cfpbPasswordSet: false,
  typedSignatureSet: false,
})

function secretsFromDraft(draft: Record<string, unknown>): SecretsOnFile {
  return {
    ssnSet: Boolean(draft.ssnSet),
    dateOfBirthSet: Boolean(draft.dateOfBirthSet),
    providerUsernameSet: Boolean(draft.providerUsernameSet),
    providerPasswordSet: Boolean(draft.providerPasswordSet),
    experianEmailSet: Boolean(draft.experianEmailSet),
    experianPasswordSet: Boolean(draft.experianPasswordSet),
    experianSecurityAnswerSet: Boolean(draft.experianSecurityAnswerSet),
    experianPinSet: Boolean(draft.experianPinSet),
    cfpbEmailSet: Boolean(draft.cfpbEmailSet),
    cfpbPasswordSet: Boolean(draft.cfpbPasswordSet),
    typedSignatureSet: Boolean(draft.typedSignatureSet),
  }
}

function mapDraftToForm(draft: Record<string, unknown>): DraftFormState {
  const base = emptyForm()
  return {
    ...base,
    fullName: String(draft.full_name || ''),
    dateOfBirth: String(draft.date_of_birth || ''),
    ssn: String(draft.ssn || ''),
    email: String(draft.email || ''),
    phone: String(draft.phone || ''),
    address: String(draft.address || ''),
    city: String(draft.city || ''),
    state: String(draft.state || ''),
    zipCode: String(draft.zip_code || ''),
    creditProfile: (draft.credit_profile as CreditProfile) || {},
    selectedCreditProvider:
      draft.selected_credit_provider && draft.selected_credit_provider !== 'Pending'
        ? String(draft.selected_credit_provider)
        : '',
    providerUsername: String(draft.provider_username || ''),
    providerPassword: '',
    experianEmail: String(draft.experian_email || ''),
    experianPassword: '',
    experianSecurityAnswer: '',
    experianPin: '',
    cfpbEmail: String(draft.cfpb_email || ''),
    cfpbPassword: '',
    primaryCreditGoalsText: String(draft.primary_credit_goals_text || ''),
    creditGoals: Array.isArray(draft.credit_goals) ? (draft.credit_goals as string[]) : [],
    fundingAmount: String(draft.funding_amount || ''),
    fundingUse: String(draft.funding_use || ''),
    ownsBusiness: Boolean(draft.owns_business),
    businessName: String(draft.business_name || ''),
    fundingTimeframe: String(draft.funding_timeframe || ''),
    goalsNotes: String(draft.goals_notes || ''),
    referredBy: String(draft.referred_by || ''),
    businessProfile: (draft.business_profile as BusinessProfile) || {},
    consent: (draft.consent_data as ConsentData) || base.consent,
    typedSignature: '',
    signatureDate: String(draft.signature_date || base.signatureDate),
  }
}

export default function StaffDraftEditor({
  draftId,
  mode = 'draft',
  onClose,
  onSaved,
  onFinalized,
}: Props) {
  const fid = useId()
  const isAdminIntake = mode === 'admin-intake'
  const [form, setForm] = useState<DraftFormState>(emptyForm)
  const [documents, setDocuments] = useState<UploadedDoc[]>([])
  const [applicationId, setApplicationId] = useState('')
  const [editable, setEditable] = useState(true)
  const [status, setStatus] = useState('draft')
  const [loading, setLoading] = useState(Boolean(draftId))
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [personalMessage, setPersonalMessage] = useState('')
  const [secretsOnFile, setSecretsOnFile] = useState<SecretsOnFile>(emptySecretsOnFile)

  const currentId = draftId
  const showBusiness = requiresBusinessSection(form.ownsBusiness, form.fundingUse, form.creditProfile)

  useEffect(() => {
    if (!draftId) {
      if (isAdminIntake) {
        setError('Select an application to edit intake.')
        setLoading(false)
        return
      }
      setForm(emptyForm())
      setSecretsOnFile(emptySecretsOnFile())
      setDocuments([])
      setApplicationId('')
      setEditable(true)
      setStatus('draft')
      setLoading(false)
      return
    }

    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError('')
      try {
        const url = isAdminIntake
          ? `/api/admin/credit-funding/${draftId}/intake`
          : `/api/admin/credit-funding/drafts/${draftId}`
        const r = await fetch(url)
        const data = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(data.error || (isAdminIntake ? 'Failed to load intake' : 'Failed to load draft'))
        if (cancelled) return
        setApplicationId(data.application_id || '')
        setStatus(data.status || (isAdminIntake ? 'submitted' : 'draft'))
        setEditable(Boolean(data.editable))
        setDocuments(data.documents || [])
        if (data.draft) {
          setForm(mapDraftToForm(data.draft))
          setSecretsOnFile(secretsFromDraft(data.draft))
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : isAdminIntake ? 'Failed to load intake' : 'Failed to load draft')
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()

    return () => {
      cancelled = true
    }
  }, [draftId, isAdminIntake])

  const update = <K extends keyof DraftFormState>(key: K, value: DraftFormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }))
  }

  const buildBody = () => ({
    fullName: form.fullName,
    dateOfBirth: form.dateOfBirth,
    ssn: form.ssn,
    email: form.email,
    phone: form.phone,
    address: form.address,
    city: form.city,
    state: form.state,
    zipCode: form.zipCode,
    creditProfile: form.creditProfile,
    selectedCreditProvider: form.selectedCreditProvider,
    providerUsername: form.providerUsername,
    providerPassword: form.providerPassword,
    experianEmail: form.experianEmail,
    experianPassword: form.experianPassword,
    experianSecurityAnswer: form.experianSecurityAnswer,
    experianPin: form.experianPin,
    cfpbEmail: form.cfpbEmail,
    cfpbPassword: form.cfpbPassword,
    primaryCreditGoalsText: form.primaryCreditGoalsText,
    creditGoals: form.creditGoals,
    fundingAmount: form.fundingAmount,
    fundingUse: form.fundingUse,
    ownsBusiness: form.ownsBusiness,
    businessName: form.businessName,
    fundingTimeframe: form.fundingTimeframe,
    goalsNotes: form.goalsNotes,
    referredBy: form.referredBy,
    businessProfile: form.businessProfile,
    consent: form.consent,
    typedSignature: form.typedSignature,
    signatureDate: form.signatureDate,
    ...secretsOnFile,
  })

  const saveDraft = async () => {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const body = buildBody()
      let r: Response
      if (isAdminIntake) {
        if (!currentId) throw new Error('Application id required')
        r = await fetch(`/api/admin/credit-funding/${currentId}/intake`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        })
      } else {
        r = await fetch(
          currentId ? `/api/admin/credit-funding/drafts/${currentId}` : '/api/admin/credit-funding/drafts',
          {
            method: currentId ? 'PATCH' : 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(body),
          }
        )
      }
      const data = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(data.error || 'Save failed')
      setNotice(isAdminIntake ? 'Intake corrections saved.' : currentId ? 'Draft saved.' : 'Draft created.')
      setApplicationId(data.application_id || applicationId)
      setStatus(data.status || (isAdminIntake ? status : 'draft'))
      setEditable(true)
      if (data.draft) {
        setForm(mapDraftToForm(data.draft))
        setSecretsOnFile(secretsFromDraft(data.draft))
      }
      onSaved(data.id || currentId || '')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Save failed')
    } finally {
      setSaving(false)
    }
  }

  const runAction = async (action: string, extra?: Record<string, unknown>) => {
    if (!currentId) {
      setError('Save the draft first.')
      return
    }
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const r = await fetch(`/api/admin/credit-funding/drafts/${currentId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, ...buildBody(), ...extra }),
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(data.error || 'Action failed')

      if (action === 'finalize') {
        setNotice(data.message || 'Draft finalized.')
        onFinalized(data.id || currentId)
        return
      }
      if (action === 'send-finish-link') {
        setNotice(`Finish link emailed to ${data.email || form.email}.`)
        setStatus('invitation_pending')
        setEditable(false)
        onSaved(currentId)
        return
      }
      if (action === 'cancel-finish-link') {
        setNotice('Finish link cancelled. Draft is editable again.')
        setStatus('draft')
        setEditable(true)
        if (data.draft) {
          setForm(mapDraftToForm(data.draft))
          setSecretsOnFile(secretsFromDraft(data.draft))
        }
        onSaved(currentId)
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Action failed')
    } finally {
      setSaving(false)
    }
  }

  const uploadDoc = async (documentType: DocumentType, file: File) => {
    if (!currentId) {
      setError('Save the draft before uploading documents.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const fd = new FormData()
      fd.append('documentType', documentType)
      fd.append('file', file)
      const r = await fetch(`/api/admin/credit-funding/drafts/${currentId}/documents`, {
        method: 'POST',
        body: fd,
      })
      const data = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(data.error || 'Upload failed')
      setNotice(`Uploaded ${documentType.replace(/_/g, ' ')}.`)
      const refresh = await fetch(`/api/admin/credit-funding/drafts/${currentId}`)
      const refreshed = await refresh.json().catch(() => ({}))
      if (refresh.ok) setDocuments(refreshed.documents || [])
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed')
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="p-6 text-sm text-brand-muted">
        {isAdminIntake ? 'Loading intake…' : 'Loading draft…'}
      </div>
    )
  }

  return (
    <div className="bg-white border border-brand-border rounded-xl p-5 space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-brand-text">
            {isAdminIntake
              ? 'Edit Client Intake'
              : currentId
                ? 'Edit Draft Application'
                : 'New Draft Application'}
          </h2>
          <p className="text-sm text-brand-muted mt-1">
            {isAdminIntake
              ? 'Correct submitted intake answers. Sensitive values already on file stay unless you replace them.'
              : 'Save incomplete applications and return later. Finalize when ready, or email the client to finish.'}
          </p>
          {applicationId && (
            <p className="text-xs font-semibold text-brand-text mt-2">
              {applicationId} ·{' '}
              {isAdminIntake
                ? status.replace(/_/g, ' ')
                : status === 'draft'
                  ? 'Draft'
                  : 'Waiting on client'}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="px-3 py-1.5 text-sm font-semibold border border-brand-border rounded-lg hover:bg-neutral-50"
        >
          Close
        </button>
      </div>

      {error && <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-sm text-red-800">{error}</div>}
      {notice && <div className="p-3 bg-green-50 border border-green-200 rounded-lg text-sm text-green-800">{notice}</div>}

      {!editable && !isAdminIntake && (
        <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-900">
          A finish link was sent to the client. Editing is locked until you cancel the link or they submit.
        </div>
      )}

      <fieldset disabled={!editable || saving} className="space-y-6 disabled:opacity-70">
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor={`${fid}-fullName`}>Full legal name *</label>
            <input id={`${fid}-fullName`} className={inputClass} value={form.fullName} onChange={(e) => update('fullName', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-email`}>Email *</label>
            <input id={`${fid}-email`} className={inputClass} type="email" value={form.email} onChange={(e) => update('email', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-phone`}>Phone</label>
            <input id={`${fid}-phone`} className={inputClass} value={form.phone} onChange={(e) => update('phone', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-dateOfBirth`}>Date of birth {secretsOnFile.dateOfBirthSet ? '(on file)' : ''}</label>
            <input id={`${fid}-dateOfBirth`} className={inputClass} type="date" value={form.dateOfBirth} onChange={(e) => update('dateOfBirth', e.target.value)} />
          </div>
          <div>
            <label className={labelClass}>SSN {secretsOnFile.ssnSet ? '(on file — leave blank to keep)' : ''}</label>
            <SsnInputField value={form.ssn} onChange={(v) => update('ssn', v)} className={inputClass} />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor={`${fid}-referredBy`}>Referred by</label>
            <input id={`${fid}-referredBy`}
              className={inputClass}
              value={form.referredBy}
              placeholder="Name of the person who referred you"
              onChange={(e) => update('referredBy', e.target.value)}
            />
          </div>
          <div className="sm:col-span-2">
            <label className={labelClass} htmlFor={`${fid}-address`}>Address</label>
            <input id={`${fid}-address`} className={inputClass} value={form.address} onChange={(e) => update('address', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-city`}>City</label>
            <input id={`${fid}-city`} className={inputClass} value={form.city} onChange={(e) => update('city', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-state`}>State</label>
            <input id={`${fid}-state`} className={inputClass} maxLength={2} value={form.state} onChange={(e) => update('state', e.target.value.toUpperCase())} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-zipCode`}>ZIP</label>
            <input id={`${fid}-zipCode`} className={inputClass} value={form.zipCode} onChange={(e) => update('zipCode', e.target.value)} />
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass} htmlFor={`${fid}-selectedCreditProvider`}>Credit provider</label>
            <select id={`${fid}-selectedCreditProvider`} className={inputClass} value={form.selectedCreditProvider} onChange={(e) => update('selectedCreditProvider', e.target.value)}>
              <option value="">Select…</option>
              {CREDIT_PROVIDERS.map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-providerUsername`}>Provider username {secretsOnFile.providerUsernameSet ? '(on file)' : ''}</label>
            <input id={`${fid}-providerUsername`} className={inputClass} value={form.providerUsername} onChange={(e) => update('providerUsername', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-providerPassword`}>Provider password {secretsOnFile.providerPasswordSet ? '(leave blank to keep)' : ''}</label>
            <input id={`${fid}-providerPassword`} className={inputClass} type="password" value={form.providerPassword} onChange={(e) => update('providerPassword', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-experianEmail`}>Experian email</label>
            <input id={`${fid}-experianEmail`} className={inputClass} value={form.experianEmail} onChange={(e) => update('experianEmail', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-experianPassword`}>Experian password {secretsOnFile.experianPasswordSet ? '(leave blank to keep)' : ''}</label>
            <input id={`${fid}-experianPassword`} className={inputClass} type="password" value={form.experianPassword} onChange={(e) => update('experianPassword', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-experianSecurityAnswer`}>Experian security question answer {secretsOnFile.experianSecurityAnswerSet ? '(leave blank to keep)' : ''}</label>
            <input id={`${fid}-experianSecurityAnswer`} className={inputClass} type="text" autoComplete="off" value={form.experianSecurityAnswer} onChange={(e) => update('experianSecurityAnswer', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-experianPin`}>Experian 4-digit code {secretsOnFile.experianPinSet ? '(leave blank to keep)' : ''}</label>
            <input
              id={`${fid}-experianPin`}
              className={inputClass}
              type="text"
              inputMode="numeric"
              maxLength={4}
              autoComplete="off"
              value={form.experianPin}
              onChange={(e) => update('experianPin', e.target.value.replace(/\D/g, '').slice(0, 4))}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-cfpbEmail`}>CFPB email</label>
            <input id={`${fid}-cfpbEmail`} className={inputClass} value={form.cfpbEmail} onChange={(e) => update('cfpbEmail', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-cfpbPassword`}>CFPB password {secretsOnFile.cfpbPasswordSet ? '(leave blank to keep)' : ''}</label>
            <input id={`${fid}-cfpbPassword`} className={inputClass} type="password" value={form.cfpbPassword} onChange={(e) => update('cfpbPassword', e.target.value)} />
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <label className={labelClass} htmlFor={`${fid}-primaryCreditGoalsText`}>Primary credit goals</label>
            <textarea id={`${fid}-primaryCreditGoalsText`} className={`${inputClass} min-h-[80px]`} value={form.primaryCreditGoalsText} onChange={(e) => update('primaryCreditGoalsText', e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-2">
            {CREDIT_GOAL_OPTIONS.map((goal) => (
              <label key={goal} className="inline-flex items-center gap-1.5 text-xs text-brand-text border border-brand-border rounded-full px-3 py-1">
                <input
                  type="checkbox"
                  checked={form.creditGoals.includes(goal)}
                  onChange={() =>
                    update(
                      'creditGoals',
                      form.creditGoals.includes(goal)
                        ? form.creditGoals.filter((g) => g !== goal)
                        : [...form.creditGoals, goal]
                    )
                  }
                />
                {goal}
              </label>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className={labelClass} htmlFor={`${fid}-fundingAmount`}>Funding amount</label>
              <input id={`${fid}-fundingAmount`} className={inputClass} value={form.fundingAmount} onChange={(e) => update('fundingAmount', e.target.value)} />
            </div>
            <div>
              <label className={labelClass} htmlFor={`${fid}-fundingUse`}>Funding use</label>
              <select id={`${fid}-fundingUse`} className={inputClass} value={form.fundingUse} onChange={(e) => update('fundingUse', e.target.value)}>
                <option value="">Select…</option>
                <option value="Personal">Personal</option>
                <option value="Business">Business</option>
                <option value="Both">Both</option>
              </select>
            </div>
            <div>
              <label className={labelClass} htmlFor={`${fid}-fundingTimeframe`}>Timeframe</label>
              <select id={`${fid}-fundingTimeframe`} className={inputClass} value={form.fundingTimeframe} onChange={(e) => update('fundingTimeframe', e.target.value)}>
                <option value="">Select…</option>
                {FUNDING_TIMEFRAMES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>
          <label className="inline-flex items-center gap-2 text-sm text-brand-text">
            <input type="checkbox" checked={form.ownsBusiness} onChange={(e) => update('ownsBusiness', e.target.checked)} />
            Owns a business
          </label>
          {form.ownsBusiness && (
            <div>
              <label className={labelClass} htmlFor={`${fid}-businessName`}>Business name</label>
              <input id={`${fid}-businessName`} className={inputClass} value={form.businessName} onChange={(e) => update('businessName', e.target.value)} />
            </div>
          )}
          <div>
            <label className={labelClass} htmlFor={`${fid}-goalsNotes`}>Notes</label>
            <textarea id={`${fid}-goalsNotes`} className={`${inputClass} min-h-[70px]`} value={form.goalsNotes} onChange={(e) => update('goalsNotes', e.target.value)} />
          </div>
        </section>

        {showBusiness && (
          <BusinessInfoSection
            profile={form.businessProfile}
            onChange={(bp) => update('businessProfile', bp)}
            errors={{}}
          />
        )}

        {!isAdminIntake && (
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-brand-text">Documents</h3>
            <p className="text-xs text-brand-muted">
              Save the draft once before uploading. Required for client intake: photo ID, mail proof, and 3-bureau credit
              report.
            </p>
            <AnnualCreditReportGuide />
            <ul className="space-y-2">
              {[...IDENTITY_DOCUMENTS, ...(showBusiness ? BUSINESS_DOCUMENTS : [])].map((doc) => {
                const existing = documents.filter((d) => d.document_type === doc.type)
                return (
                  <li key={doc.type} className="flex flex-wrap items-center justify-between gap-2 border border-brand-border rounded-lg p-3">
                    <div>
                      <p className="text-sm font-semibold text-brand-text">
                        {doc.label}{doc.required ? ' *' : ''}
                      </p>
                      {existing.length > 0 ? (
                        <p className="text-xs text-green-700">{existing.map((d) => d.file_name).join(', ')}</p>
                      ) : (
                        <p className="text-xs text-brand-muted">Not uploaded</p>
                      )}
                    </div>
                    <input
                      type="file"
                      accept=".pdf,.jpg,.jpeg,.png,.txt,image/*,application/pdf"
                      disabled={!currentId || !editable}
                      onChange={(e) => {
                        const file = e.target.files?.[0]
                        if (file) void uploadDoc(doc.type, file)
                        e.target.value = ''
                      }}
                    />
                  </li>
                )
              })}
            </ul>
          </section>
        )}

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className={labelClass} htmlFor={`${fid}-typedSignature`}>Typed signature {secretsOnFile.typedSignatureSet ? '(on file)' : ''}</label>
            <input id={`${fid}-typedSignature`} className={inputClass} value={form.typedSignature} onChange={(e) => update('typedSignature', e.target.value)} />
          </div>
          <div>
            <label className={labelClass} htmlFor={`${fid}-signatureDate`}>Signature date</label>
            <input id={`${fid}-signatureDate`} className={inputClass} type="date" value={form.signatureDate} onChange={(e) => update('signatureDate', e.target.value)} />
          </div>
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.consent.accurateInfo} onChange={(e) => update('consent', { ...form.consent, accurateInfo: e.target.checked })} />
            Accurate info
          </label>
          <label className="inline-flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.consent.authorizeReview} onChange={(e) => update('consent', { ...form.consent, authorizeReview: e.target.checked })} />
            Authorize review
          </label>
          <label className="inline-flex items-center gap-2 text-sm sm:col-span-2">
            <input type="checkbox" checked={form.consent.agreeTerms} onChange={(e) => update('consent', { ...form.consent, agreeTerms: e.target.checked })} />
            Agree to terms / privacy
          </label>
        </section>
      </fieldset>

      <div className="space-y-3 border-t border-brand-border pt-4">
        {editable && !isAdminIntake && (
          <div>
            <label className={labelClass} htmlFor={`${fid}-personalMessage`}>Message for client finish email (optional)</label>
            <textarea
              id={`${fid}-personalMessage`}
              className={`${inputClass} min-h-[70px]`}
              value={personalMessage}
              onChange={(e) => setPersonalMessage(e.target.value)}
              placeholder="Sunday Harmony started your application…"
            />
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {editable && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void saveDraft()}
              className="px-4 py-2 text-sm font-semibold bg-brand-text text-white rounded-lg disabled:opacity-50"
            >
              {saving
                ? 'Saving…'
                : isAdminIntake
                  ? 'Save Intake Corrections'
                  : currentId
                    ? 'Save Draft'
                    : 'Create Draft'}
            </button>
          )}
          {editable && currentId && !isAdminIntake && (
            <>
              <button
                type="button"
                disabled={saving}
                onClick={() => void runAction('finalize')}
                className="px-4 py-2 text-sm font-semibold border border-brand-border rounded-lg hover:bg-neutral-50 disabled:opacity-50"
              >
                Finalize into System
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => void runAction('send-finish-link', { personal_message: personalMessage })}
                className="px-4 py-2 text-sm font-semibold border border-brand-border rounded-lg hover:bg-neutral-50 disabled:opacity-50"
              >
                Email Client to Finish
              </button>
            </>
          )}
          {!editable && !isAdminIntake && status === 'invitation_pending' && currentId && (
            <button
              type="button"
              disabled={saving}
              onClick={() => void runAction('cancel-finish-link')}
              className="px-4 py-2 text-sm font-semibold border border-brand-border rounded-lg hover:bg-neutral-50 disabled:opacity-50"
            >
              Cancel Finish Link
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
