'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { packagePriceDisplay, packages } from '@/lib/data'
import {
  MATERIAL_CATEGORY_LABELS,
  callScripts,
  outreachEmailTemplates,
  salesMaterials,
  type OutreachEmailTemplate,
} from '@/lib/sales-materials'
import type { ServiceDocument } from '@/lib/service-documents'
import type { DocumentStatus } from '@/lib/document-status'

type Tab = 'call' | 'send' | 'emails' | 'library'

const TABS: { id: Tab; label: string }[] = [
  { id: 'call', label: 'On the call' },
  { id: 'send', label: 'Send' },
  { id: 'emails', label: 'Emails' },
  { id: 'library', label: 'Library' },
]

const kicker = 'text-[11px] font-bold uppercase tracking-[0.16em] text-accent-ink'
const card = 'rounded-[22px] border border-brand-border bg-brand-paper'
const title = 'font-serif text-2xl font-semibold tracking-[-0.015em] text-brand-text'
const inkPill = 'inline-flex min-h-12 items-center justify-center rounded-full bg-brand-text px-6 text-[15px] font-semibold text-brand-bg transition hover:opacity-90'
const outlinePill = 'inline-flex min-h-12 items-center justify-center rounded-full border border-brand-text px-6 text-[15px] font-semibold text-brand-text transition hover:border-accent'
const smallOutline = 'inline-flex min-h-11 shrink-0 items-center justify-center rounded-full border border-brand-text px-4 text-sm font-semibold text-brand-text transition hover:border-accent'

function priceLine(tier: string): string {
  const pkg = packages.find((p) => p.tier === tier)
  if (!pkg) return ''
  const price = packagePriceDisplay(pkg)
  if (pkg.priceSuffix === 'monthly') return `${price} / month`
  if (pkg.priceSuffix === 'one-time') return `${price.replace(/^From /, 'From ')} · one-time`
  return 'Scoped on the call'
}

export default function SalesKitPage() {
  const [tab, setTab] = useState<Tab>('call')
  const [documents, setDocuments] = useState<ServiceDocument[]>([])
  const [loadingDocs, setLoadingDocs] = useState(true)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  useEffect(() => {
    void (async () => {
      try {
        const res = await fetch('/api/admin/service-documents')
        if (res.ok) {
          const data = await res.json()
          setDocuments(data.documents || [])
        }
      } catch {
        // The Send tab shows its empty state.
      } finally {
        setLoadingDocs(false)
      }
    })()
  }, [])

  async function copy(text: string, id: string) {
    try {
      await navigator.clipboard.writeText(text)
      setCopiedId(id)
      window.setTimeout(() => setCopiedId((current) => (current === id ? null : current)), 2000)
    } catch {
      setCopiedId(null)
    }
  }

  const materials = salesMaterials.filter((m) => m.forRoles.includes('sales'))

  return (
    <div className="space-y-7">
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="min-w-0">
          <p className={kicker}>Sales</p>
          <h1 className="mt-1 font-serif text-4xl font-semibold tracking-[-0.02em] text-brand-text sm:text-[44px]">Sales kit</h1>
          <p className="mt-2 max-w-2xl text-[15px] leading-relaxed text-brand-muted">
            What to say on the call, what to send after, and the files behind it. The free audit and its follow-ups go out on their own.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link href="/admin/marketing" className={outlinePill}>Open Growth desk</Link>
          <Link href="/admin/sales-kit/agreement/new" className={inkPill}>New agreement</Link>
        </div>
      </header>

      <section aria-label="How a call goes" className="rounded-[28px] bg-brand-text px-5 py-7 text-brand-bg sm:px-8">
        <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-accent">Every call, three steps</p>
        <ol className="mt-5 grid grid-cols-1 gap-6 md:grid-cols-3">
          {[
            ['Open their audit', 'Leads scored 50+ already got it by email. Read “Fix these first” before you dial.'],
            ['Talk about fix #1', 'Lead with what you found, not the pitch. Ask, then listen.'],
            ['Book or offer, then log it', 'Book the free 30-minute call or make the offer. Logging the call books the next follow-up.'],
          ].map(([heading, body], i) => (
            <li key={heading} className="flex items-start gap-3.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-accent text-[15px] font-bold text-brand-text">{i + 1}</span>
              <div className="min-w-0">
                <p className="font-serif text-lg font-semibold tracking-[-0.015em]">{heading}</p>
                <p className="mt-1 text-sm leading-relaxed text-brand-border">{body}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <nav aria-label="Sales kit sections" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <div className="inline-flex min-w-max gap-1 rounded-full border border-brand-border bg-brand-paper p-1">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              aria-current={tab === item.id ? 'page' : undefined}
              className={`inline-flex min-h-11 items-center rounded-full px-5 text-sm font-semibold transition ${
                tab === item.id ? 'bg-brand-text text-brand-bg' : 'text-brand-muted hover:text-brand-text'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </nav>

      <div key={tab} className="fade-in">
        {tab === 'call' && <CallTab copiedId={copiedId} onCopy={copy} />}
        {tab === 'send' && <SendTab documents={documents} loading={loadingDocs} />}
        {tab === 'emails' && <EmailsTab copiedId={copiedId} onCopy={copy} />}
        {tab === 'library' && (
          <ul className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {materials.map((m) => (
              <li key={m.id} className={`${card} flex flex-col gap-2 p-6`}>
                <p className={kicker}>{MATERIAL_CATEGORY_LABELS[m.category]}</p>
                <h3 className="font-serif text-xl font-semibold tracking-[-0.015em] text-brand-text">{m.title}</h3>
                <p className="flex-1 text-sm leading-relaxed text-brand-muted">{m.description}</p>
                <div className="mt-3 flex gap-2.5">
                  <a href={m.pdfPath} target="_blank" rel="noopener noreferrer" className={`${smallOutline} flex-1`}>View</a>
                  <a href={m.pdfPath} download className="inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-brand-text px-4 text-sm font-semibold text-brand-bg hover:opacity-90">Download</a>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

function CopyButton({ id, text, copiedId, onCopy, label = 'Copy' }: { id: string; text: string; copiedId: string | null; onCopy: (text: string, id: string) => void; label?: string }) {
  return (
    <button type="button" onClick={() => onCopy(text, id)} className={smallOutline} aria-live="polite">
      {copiedId === id ? 'Copied' : label}
    </button>
  )
}

function ScriptCard({ id, label, heading, text, copiedId, onCopy }: { id: string; label: string; heading: string; text: string; copiedId: string | null; onCopy: (text: string, id: string) => void }) {
  return (
    <article className={`${card} flex flex-col gap-4 p-6`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className={kicker}>{label}</p>
          <h2 className={`mt-1 ${title}`}>{heading}</h2>
        </div>
        <CopyButton id={id} text={text} copiedId={copiedId} onCopy={onCopy} />
      </div>
      <p className="rounded-2xl bg-brand-bg-soft px-5 py-4 text-[15px] leading-relaxed text-brand-text">{text}</p>
    </article>
  )
}

function CallTab({ copiedId, onCopy }: { copiedId: string | null; onCopy: (text: string, id: string) => void }) {
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <ScriptCard id="opener" label="They pick up" heading="Opener" text={callScripts.opener} copiedId={copiedId} onCopy={onCopy} />
        <ScriptCard id="voicemail" label="No answer" heading="Voicemail" text={callScripts.voicemail} copiedId={copiedId} onCopy={onCopy} />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <article className={`${card} p-6`}>
          <p className={kicker}>Discovery</p>
          <h2 className={`mt-1 ${title}`}>Questions to ask</h2>
          <ol className="mt-4 space-y-2.5 pl-5 text-[15px] leading-relaxed text-brand-text marker:font-semibold marker:text-accent-ink list-decimal">
            {callScripts.questions.map((q) => <li key={q}>{q}</li>)}
          </ol>
        </article>
        <article className={`${card} p-6`}>
          <p className={kicker}>Pushback</p>
          <h2 className={`mt-1 ${title}`}>Honest answers</h2>
          <dl className="mt-4 space-y-3.5">
            {callScripts.objections.map((o) => (
              <div key={o.says}>
                <dt className="text-[15px] font-semibold text-brand-text">&ldquo;{o.says}&rdquo;</dt>
                <dd className="mt-1 text-sm leading-relaxed text-brand-muted">{o.answer}</dd>
              </div>
            ))}
          </dl>
        </article>
      </div>

      <section aria-labelledby="match-title" className="rounded-[28px] bg-brand-bg-soft px-5 py-7 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className={kicker}>The offer</p>
            <h2 id="match-title" className="mt-1 font-serif text-[28px] font-semibold tracking-[-0.015em] text-brand-text">Match the package to the audit</h2>
          </div>
          <p className="text-[13px] font-medium text-brand-muted">Prices are for the call. Never put them in an email.</p>
        </div>
        <ul className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {packages.map((pkg) => (
            <li key={pkg.tier} className={`flex flex-col gap-2 rounded-[20px] border bg-brand-paper p-5 ${pkg.popular ? 'border-accent' : 'border-brand-border'}`}>
              <p className={kicker}>{pkg.tagline}</p>
              <h3 className="font-serif text-xl font-semibold tracking-[-0.015em] text-brand-text">{pkg.tier}</h3>
              <p className="text-[15px] font-semibold text-brand-text">{priceLine(pkg.tier)}</p>
              <p className="text-sm leading-relaxed text-brand-muted">{pkg.ideal}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}

const STATUS: Record<DocumentStatus, { label: string; className: string }> = {
  draft: { label: 'Draft', className: 'bg-brand-bg-soft text-brand-muted' },
  sent: { label: 'Sent', className: 'bg-blue-50 text-brand-blue' },
  viewed: { label: 'Viewed', className: 'bg-accent-soft text-accent-ink' },
  signed: { label: 'Signed', className: 'bg-emerald-50 text-brand-green' },
  expired: { label: 'Expired', className: 'bg-red-50 text-brand-red' },
  cancelled: { label: 'Cancelled', className: 'bg-brand-bg-soft text-brand-dim' },
}

function SendTab({ documents, loading }: { documents: ServiceDocument[]; loading: boolean }) {
  return (
    <section aria-labelledby="send-title" className={`${card} overflow-hidden`}>
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-brand-border px-6 py-5">
        <div>
          <p className={kicker}>After the yes</p>
          <h2 id="send-title" className={`mt-1 ${title}`}>Agreements</h2>
          <p className="mt-1 text-sm text-brand-muted">Send for e-signature. Signed ones download as PDF.</p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <a href="/sales-materials/proposal-template.pdf" target="_blank" rel="noopener noreferrer" className={smallOutline}>Proposal template</a>
          <Link href="/admin/sales-kit/agreement/new" className="inline-flex min-h-11 items-center rounded-full bg-brand-text px-5 text-sm font-semibold text-brand-bg hover:opacity-90">New agreement</Link>
        </div>
      </div>
      {loading ? (
        <p className="px-6 py-8 text-sm text-brand-muted">Loading documents…</p>
      ) : documents.length === 0 ? (
        <div className="px-6 py-8">
          <p className="font-serif text-xl text-brand-text">No agreements yet.</p>
          <p className="mt-1 text-sm text-brand-muted">When a lead says yes, create an agreement and send it for e-signature.</p>
        </div>
      ) : (
        <ul className="divide-y divide-brand-border">
          {documents.map((doc) => {
            const status = STATUS[doc.status] || STATUS.draft
            return (
              <li key={doc.id} className="flex flex-wrap items-center gap-x-5 gap-y-3 px-6 py-4">
                <div className="min-w-0 flex-[1_1_220px]">
                  <p className="truncate text-[15px] font-semibold text-brand-text">{doc.business_name}</p>
                  <p className="mt-0.5 truncate text-[13px] text-brand-dim">
                    {doc.document_number} · {doc.client_name} · {new Date(doc.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </p>
                </div>
                <p className="flex-[0_1_220px] text-sm text-brand-muted">
                  {doc.package_tier} · ${doc.package_price.toLocaleString()}{doc.price_type === 'monthly' ? '/mo' : ''}
                </p>
                <span className={`inline-flex min-h-7 items-center rounded-full px-3 text-xs font-bold ${status.className}`}>{status.label}</span>
                <div className="flex gap-2">
                  {doc.status === 'signed' && <a href={`/api/documents/${doc.id}/download`} className={smallOutline}>Download</a>}
                  <Link href={`/admin/sales-kit/${doc.document_type}/${doc.id}`} className={smallOutline}>Open</Link>
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

function EmailsTab({ copiedId, onCopy }: { copiedId: string | null; onCopy: (text: string, id: string) => void }) {
  return (
    <div className="space-y-5">
      <section aria-labelledby="auto-title" className={`${card} p-6`}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className={kicker}>Sent for you from sales@</p>
            <h2 id="auto-title" className={`mt-1 ${title}`}>The free-audit sequence</h2>
          </div>
          <a href="/sales-materials/outreach-emails.pdf" target="_blank" rel="noopener noreferrer" className={smallOutline}>Email playbook PDF</a>
        </div>
        <p className="mt-2 text-sm leading-relaxed text-brand-muted">
          Tue–Thu only. Don&apos;t resend these by hand. A reply stops the sequence and puts the lead at the top of your Today queue.
        </p>
        <ol className="mt-5 grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {[
            ['Day 0', 'Free audit', 'One real finding and the link to their audit.'],
            ['Day 3', 'Nudge', 'Same thread. Points back to the audit.'],
            ['Day 7', 'Last note', 'Closes the loop. Then it’s yours to call.'],
          ].map(([day, name, body]) => (
            <li key={day} className="rounded-2xl border border-brand-border bg-brand-bg p-4">
              <p className="text-xs font-bold text-accent-ink">{day}</p>
              <p className="mt-1 text-[15px] font-semibold text-brand-text">{name}</p>
              <p className="mt-1 text-[13px] leading-relaxed text-brand-muted">{body}</p>
            </li>
          ))}
        </ol>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {outreachEmailTemplates.map((t) => <ReplyCard key={t.id} template={t} copiedId={copiedId} onCopy={onCopy} />)}
      </div>
      <p className="text-[13px] text-brand-dim">Every reply signs as Sunday Harmony. No prices in email; they come up on the call.</p>
    </div>
  )
}

function ReplyCard({ template, copiedId, onCopy }: { template: OutreachEmailTemplate; copiedId: string | null; onCopy: (text: string, id: string) => void }) {
  return (
    <article className={`${card} flex flex-col gap-3 p-6`}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className={kicker}>When they write back</p>
          <h3 className="mt-1 font-serif text-xl font-semibold tracking-[-0.015em] text-brand-text">{template.title}</h3>
        </div>
        <CopyButton id={`${template.id}-body`} text={template.body} copiedId={copiedId} onCopy={onCopy} label="Copy email" />
      </div>
      <p className="text-sm leading-relaxed text-brand-muted">{template.useWhen} {template.whenToSend}</p>
      <div className="flex flex-wrap gap-2">
        {template.subjectOptions.map((subject, i) => (
          <button
            key={subject}
            type="button"
            onClick={() => onCopy(subject, `${template.id}-subject-${i}`)}
            className="inline-flex min-h-11 items-center rounded-full border border-brand-border px-4 text-left text-[13px] text-brand-text hover:border-accent"
            title="Copy subject line"
          >
            {copiedId === `${template.id}-subject-${i}` ? 'Copied' : subject}
          </button>
        ))}
      </div>
      <p className="whitespace-pre-line rounded-2xl bg-brand-bg-soft px-5 py-4 text-sm leading-relaxed text-brand-text [overflow-wrap:anywhere]">{template.body}</p>
      <p className="text-[13px] leading-relaxed text-brand-dim">{template.tip}</p>
    </article>
  )
}
