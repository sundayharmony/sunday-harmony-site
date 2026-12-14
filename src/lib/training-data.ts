// ══════════════════════════════════════════════════════════
// Sales Training Data — Company info, role expectations, workflow
// ══════════════════════════════════════════════════════════

import { DISPUTE_OPS_TASK_TEMPLATES } from '@/lib/dispute-letters/dispute-lifecycle'
import { packagePriceDisplay, packages } from '@/lib/data'
import { STAFF_PIPELINE_STAGES, STAGE_LABELS } from '@/lib/marketing-pipeline'
import { DAILY_CALL_TARGET } from '@/lib/marketing-workspace'

// ══════════ COMPANY OVERVIEW ══════════
export const companyInfo = {
  name: 'Sunday Harmony',
  tagline: 'Brand, strategy, and systems.',
  mission: 'Sunday Harmony Consulting is an online agency. We design the brand, implement the strategy and build the systems a small business runs on, for owners anywhere in the US. Consulting is the public face; credit repair and business funding are separate doors behind the same site.',
}

export const services = [
  {
    name: 'Brand & Story',
    description: 'Who the business is, what it stands for, and how it looks and sounds, so every touchpoint feels like the same business.',
    keyPoints: ['Logo design or redesign', 'Colors and type', 'Brand guidelines', 'Business cards and social branding'],
  },
  {
    name: 'Outreach & Presence',
    description: 'Showing up where customers already look, with a consistent, intentional presence.',
    keyPoints: ['Websites that work on a phone', 'Google profile setup and upkeep', 'Social media', 'Reviews'],
  },
  {
    name: 'Strategy & Rhythm',
    description: 'A simple plan and a steady monthly rhythm the owner can actually run.',
    keyPoints: ['Monthly strategy call and report', 'Campaign graphics', 'Website updates', 'Tracking what brings customers in'],
  },
  {
    name: 'Digital + Physical',
    description: 'Online and offline under one roof, quoted as Custom Solutions.',
    keyPoints: ['E-commerce and web apps', 'Print and apparel', 'Vehicle wraps', 'Ads and business systems'],
  },
]

export const companyProcess = [
  {
    step: 1,
    title: 'Free audit',
    description: 'We check the Google profile, website, branding, social media, marketing and systems, and rank what to fix first. Every fit lead with an email gets it automatically.',
  },
  {
    step: 2,
    title: 'Custom plan',
    description: 'On the call, we match a package to what the audit found and what the owner told us. No cookie-cutter pitches.',
  },
  {
    step: 3,
    title: 'First things first',
    description: 'Once they sign and pay, we start with the fixes the audit ranked highest, and show the owner what we did.',
  },
  {
    step: 4,
    title: 'Grow together',
    description: 'Monthly strategy calls, plain-English reports and steady improvement for Marketing Partner clients.',
  },
]

// ══════════ ROLE EXPECTATIONS ══════════
export const roleQualities = [
  {
    title: 'Self-motivated',
    description: 'You run your own day from the Growth desk and hit the daily call target without being chased.',
    details: [
      `Aim for ${DAILY_CALL_TARGET} calls a day from the Today queue`,
      'Work the queue from the top: replies, callbacks, offers, quiet emails, then the call list',
      'Take initiative to improve your opener and your close',
      'Hold yourself to the follow-ups you set',
    ],
  },
  {
    title: 'Resilient',
    description: 'You hear "no" often and stay calm, kind and consistent.',
    details: [
      'Treat "no" as part of the process, not a personal failure',
      'Keep your energy up after hard calls',
      'Learn from objections; answer them honestly',
      'Stay steady on slow days',
    ],
  },
  {
    title: 'Organized',
    description: 'Every call is logged and every lead is in the right stage, so nothing slips.',
    details: [
      'Log every call outcome on the desk; the next follow-up books itself',
      'Keep notes on the lead\u2019s file, not on paper',
      'Move stages honestly, including Inactive',
      'Fill the handoff fields before a client goes to client relations',
    ],
  },
  {
    title: 'Results-driven',
    description: 'You focus on booked calls, offers and signed agreements, the steps that bring revenue in.',
    details: [
      'Check your calls and conversations on the desk\u2019s Insights view',
      'Notice which industries and ICP bands answer and close',
      'Celebrate wins and look honestly at losses',
      'Spend your time on calls, not busywork',
    ],
  },
]

export const successTraits = [
  `Comfortable making ${DAILY_CALL_TARGET} calls a day`,
  'Clear, friendly, plain-English speaking and writing',
  'Quick to understand what an owner actually needs',
  'Genuine interest in helping small businesses succeed',
  'Coachable and open to feedback',
  'Honest: never promises results or invents numbers',
]

// ══════════ WORK GUIDELINES ══════════
export const workSchedule = {
  timezone: 'Eastern Time',
  hours: '10:00 AM – 7:00 PM ET',
  days: 'Monday through Friday',
  note: 'These hours match when most small-business owners pick up. Audit emails go out Tuesday to Thursday, so replies tend to come in midweek.',
}

export const leadListWorkflow = {
  overview: 'You don\u2019t build lists or write cold emails. Leads are found, scored out of 100 against our ideal customer, and sent a free audit automatically. Your list is the Today queue on the Growth desk.',
  responsibilities: [
    {
      title: 'Work the queue',
      description: 'Start at the top of Today: answer replies, make callbacks, close open offers, call the quiet emails, then the call list.',
    },
    {
      title: 'Call about the audit',
      description: 'Read the lead\u2019s audit first and open with fix #1. Ask before you pitch.',
    },
    {
      title: 'Book or offer',
      description: 'Book the free 30-minute call or make the offer. Send the agreement from Sales Kit when they say yes.',
    },
    {
      title: 'Log everything',
      description: 'Log each call outcome and keep the stage honest. The desk books the next follow-up for you.',
    },
  ],
}

export const recordKeepingRequirements = [
  {
    requirement: 'Call outcomes',
    description: 'Log every call on the Growth desk: No answer, Left voicemail, Talked, Call back later, Not interested or Wrong number.',
  },
  {
    requirement: 'Notes',
    description: 'Add a short note to the lead\u2019s file after any real conversation: what they need, who decides, what you offered.',
  },
  {
    requirement: 'Stages',
    description: 'Log every call on the Growth desk; the stage moves with it (Uncontacted, Emailed, Contacted, Offer made, Active client, Inactive).',
  },
  {
    requirement: 'Handoff fields',
    description: 'Before client relations takes over: services, scope, deliverables, deadline, promises, expectations, agreement signed and payment status.',
  },
]

export const bestPractices = [
  {
    title: 'Read the audit first',
    tip: 'Every lead has a free audit. Read its "Fix these first" list before you dial, so your opener is specific.',
  },
  {
    title: 'Lead with fix #1',
    tip: 'Open with the most important thing the audit found, not a list of services.',
  },
  {
    title: 'Ask before you pitch',
    tip: 'Ask where customers come from, what a good month looks like, and who decides. Listen more than you talk.',
  },
  {
    title: 'Follow up on time',
    tip: 'Logging a call books the next follow-up. When it shows up on Today, make that call first.',
  },
  {
    title: 'Answer objections honestly',
    tip: 'Acknowledge the concern, ask one clarifying question, and answer with what the audit found. Never promise results.',
  },
  {
    title: 'No prices in email',
    tip: 'If they ask by email, book the call. Give the number on the phone with the audit in front of you.',
  },
]

// ══════════ CREDIT REPAIR / DISPUTE OPS (Phase 7) ══════════
export const disputeOpsTraining = {
  title: 'Credit Repair / Dispute Ops',
  overview:
    'Dispute ops works each credit-funding application in rounds: upload the client\u2019s bureau reports, run Credit Intelligence, pick the items, generate letters, mail them, log the outcomes, then build the next round. Credit repair is a separate door from consulting; never promise deletions or score changes.',
  narrative: [
    {
      round: 'Round 1',
      summary:
        'Upload a report for each bureau and run Credit Intelligence. Pick evidence-grounded cross-bureau inconsistencies first; absent reporting on another bureau is not an error. Only the bureaus are ticked by default; add a furnisher letter per account only when it helps. Letters split at 7 items each, so a long list becomes more than one letter. Use Download PDF (the packet includes the client\u2019s photo ID, photo of mail and Social Security card), print, mail certified or priority, log tracking, and set the 30-day deadline from delivery (or mail date).',
    },
    {
      round: 'Round 2',
      summary:
        'Log each outcome (deleted / verified / updated / no response). Once mismatches are deleted or aligned, target inaccuracies that are consistent across the reporting bureaus. Route verified \u2192 method of verification, no response \u2192 warning of intent, collections \u2192 debt validation. Mail and refresh the deadline.',
    },
    {
      round: 'Round 3+',
      summary:
        'Escalate stubborn verified or no-response items to a CFPB complaint draft built from the unresolved items. The client files it on consumerfinance.gov themselves. Upload follow-up bureau reports in Report history; they are the round\u2019s responses.',
    },
  ],
  taskTemplates: DISPUTE_OPS_TASK_TEMPLATES,
  tips: [
    'Clients file CFPB complaints themselves on consumerfinance.gov; staff never log in as the client.',
    'Mark a round mailed / awaiting response before opening the next round.',
    'Upload follow-up bureau reports in Report history. Those files are the round responses.',
    'Release a round to the client portal when the letters are ready; the client downloads them and uploads bureau replies.',
    'Never put credit reports, DOB, SSN, addresses or bureau logins into any AI tool. Letters are built from templates.',
    'Never promise deletions, timelines or score changes, in writing or on the phone.',
    'Admins: the Credit Ops Playbooks PDF on this tab has the full round checklists (inconsistency-first Round 1).',
  ],
  staffPdfHref: '/api/admin/ops-playbooks/pdf',
}

// ══════════ CLOSER SOP (interactive Training hub) ══════════
export const CLOSER_TRAINING_PDF_PATH = '/sales-materials/closer-training-sop.pdf'
export const CLOSER_QUIZ_PASS_SCORE = 6

export type CloserSopLink = {
  href: string
  label: string
  external?: boolean
}

export type CloserSopModule = {
  id: string
  title: string
  sopSections: string
  summary: string
  bullets: string[]
  links: CloserSopLink[]
}

export type CloserQuizOption = { id: string; label: string }
export type CloserQuizQuestion = {
  id: string
  prompt: string
  options: CloserQuizOption[]
  correctId: string
}

export type TrainingProgress = {
  modulesCompleted: string[]
  quizScore?: number
  quizPassedAt?: string
}

function packageLine(tier: string, fallback: string): string {
  const pkg = packages.find((item) => item.tier === tier)
  if (!pkg) return fallback
  const price = packagePriceDisplay(pkg)
  if (pkg.priceSuffix === 'quote') return `${pkg.tier} — ${price}. ${pkg.tagline}`
  const suffix = pkg.priceSuffix === 'monthly' ? '/mo' : ' one-time'
  const investment = /^from /i.test(price) || pkg.priceSuffix === 'monthly'
    ? `${price}${suffix}`
    : `from ${price}${suffix}`
  return `${pkg.tier} — ${investment}. ${pkg.tagline}`
}

function quizPrice(tier: string): string {
  const pkg = packages.find((item) => item.tier === tier)!
  const price = packagePriceDisplay(pkg)
  if (pkg.priceSuffix === 'monthly') return `${pkg.tier}, ${price}/mo`
  if (pkg.priceSuffix === 'one-time') return `${pkg.tier}, ${price.replace(/^From /, 'from ')} one-time`
  return `${pkg.tier}, ${price}`
}

export const closerSopModules: CloserSopModule[] = [
  {
    id: 'growth-desk',
    title: 'Your day on the Growth desk',
    sopSections: '01, 06, 07',
    summary: `Start every day on the Growth desk (Marketing → Today). Work the queue from the top and aim for ${DAILY_CALL_TARGET} calls.`,
    bullets: [
      'Today lists, in order: replies to answer, callbacks due, open offers, emails with no reply after 3 days, paid clients to hand to client relations, then today’s call list.',
      'The call list is ICP 70+ leads, plus 50–69 leads with no email on file, highest score first. Ask those for an email so the audit can go out.',
      'Open a lead to see its audit, notes and history. Log every call outcome: No answer, Left voicemail, Talked, Call back later, Not interested or Wrong number.',
      'Logging a call books the next follow-up for you (no answer: 2 days, voicemail: 3 days, talked or call back: next day) and moves an early lead to Contacted. Not interested moves it to Inactive.',
      'The Free-audit emails card shows what the automatic sequence sent today and whether it is paused. Check replies pulls new Gmail replies on demand; Gmail is also checked daily.',
      'Pipeline shows every lead by stage. Sales Kit has scripts, agreements and PDFs. Messages is your inbox.',
    ],
    links: [
      { href: '/admin/marketing', label: 'Open the Growth desk' },
      { href: '/admin/marketing?view=pipeline', label: 'Open Pipeline' },
      { href: '/admin/sales-kit', label: 'Open Sales Kit' },
    ],
  },
  {
    id: 'icp-score',
    title: 'ICP score & who to call',
    sopSections: '05',
    summary: 'Every lead is scored out of 100 against our ideal customer. The score decides who gets called, who gets email only, and who we leave alone.',
    bullets: [
      'Ideal customer: an established US service business, high-ticket or repeat ($300+ sale), 2+ years open, 4.3★+ with 30+ Google reviews, and a visible online gap (no or broken site, weak Google profile, mismatched brand).',
      'Score out of 100: industry 25 · reviews 20 · visible gap 20 · pays for software or ads 15 · size 10 · owner reachable 10.',
      '70+: call, then email. 50–69: email only (call only if there is no email on file). Under 50: do not contact.',
      'Lower fit: pizzerias, diners, bakeries, coffee shops, single-chair barbers and nail salons. Disqualified: unclaimed listings, corporate-branded franchises, owners you cannot reach.',
      `Stages: ${STAFF_PIPELINE_STAGES.map((stage) => STAGE_LABELS[stage]).join(' → ')}. Emailed = the audit went out. Contacted = called, no conversation yet. Offer made = you talked and made an offer. Active client = accepted and paid. Inactive = not moving forward.`,
    ],
    links: [
      { href: '/admin/marketing?view=pipeline', label: 'Open Pipeline' },
      { href: '/admin/marketing?view=insights', label: 'See results by ICP band' },
    ],
  },
  {
    id: 'audit-sequence',
    title: 'The free audit sends itself',
    sopSections: '03, 08',
    summary: 'Every fit lead with an email gets a free online audit from sales@ automatically. You do not write or send cold emails.',
    bullets: [
      'The sequence: the audit on day 0, a nudge on day 3, a last note on day 7, all in one thread. It sends Tue–Thu only, best scores first, within a daily warm-up cap.',
      'The audit checks six areas: Google profile, website, branding, social media, marketing, and systems (booking, forms, payments). Each area names the package that fixes it.',
      'A reply stops the sequence and puts the lead at the top of your Today queue. Answer it the same day.',
      'No reply after 3 days? The lead shows up as “Call the quiet emails”. Call about the audit.',
      'Sending pauses on its own if more than 3% bounced on the last send day. Never resend audit emails by hand.',
      'Any email you write yourself: no prices, sign as Sunday Harmony, link to /book for the free 30-minute call. Honor every opt-out at once.',
    ],
    links: [
      { href: '/admin/marketing', label: 'See the Free-audit emails card' },
      { href: '/admin/sales-kit', label: 'Open reply templates' },
    ],
  },
  {
    id: 'packages-pitching',
    title: 'Packages & pitching',
    sopSections: '04',
    summary: 'Sell the fix the audit found, not a laundry list. Prices come up on the call, never in email.',
    bullets: [
      packageLine('Business Essentials', 'Business Essentials — brand foundation.'),
      packageLine('Business Launch', 'Business Launch — brand identity plus a website, Google profile, and launch graphics.'),
      packageLine('Marketing Partner', 'Marketing Partner — monthly strategy, social, website updates, and Google profile upkeep.'),
      packageLine('Custom Solutions', 'Custom Solutions by quote — e-commerce, print, apparel, wraps, ads, and systems.'),
      'Use the audit: no site or a broken one, or a weak Google profile → Business Launch. A site that works but a brand that doesn’t match → Business Essentials. Social and steady marketing → Marketing Partner. Anything else → custom quote.',
      'Prices are starting points; the audit shapes the final quote. Printing, hosting, domains, plugins, stock, ad spend, and video are extra unless quoted. No long-term contracts: monthly work is month-to-month with 30 days’ written notice.',
      'Only say what is true: urgency only when it is real, and never invent deadlines, results, reviews or numbers.',
    ],
    links: [
      { href: '/admin/sales-kit', label: 'Open Sales Kit' },
      { href: CLOSER_TRAINING_PDF_PATH, label: 'Open training PDF', external: true },
    ],
  },
  {
    id: 'call-to-agreement',
    title: 'Call → offer → agreement → handoff',
    sopSections: '05, 09, 10',
    summary: 'Open with the audit, ask before you pitch, make one clear offer, then get the agreement signed and the client handed off.',
    bullets: [
      'Before you dial, read the lead’s audit and its “Fix these first” list. Open with fix #1: “We sent you a free audit of [Business]. The first thing we flagged was…”',
      'Ask before you pitch: where new customers come from, what a good month looks like, what they have tried, what fixing #1 would change, and who else decides.',
      'Book the free 30-minute call (/book) or make the offer on the spot. An offer they don’t accept on the call moves the lead to Offer made.',
      'When they say yes, send the Client Service Agreement from Sales Kit for e-signature. One-time work: about 50% deposit before work; ownership transfers on full payment. Monthly: billed in advance.',
      'Once they accept, move the lead to Active client, bill it from the lead\u2019s full file, fill the handoff fields (services, scope, deliverables, deadline, promises, payment status), and hand it to client relations.',
      'Never guarantee rankings, leads, or sales.',
    ],
    links: [
      { href: '/admin/sales-kit', label: 'Open Sales Kit' },
      { href: '/admin/marketing', label: 'Open the Growth desk' },
    ],
  },
]

export const CLOSER_SOP_MODULE_IDS = closerSopModules.map((module) => module.id)

export const closerSopQuiz: CloserQuizQuestion[] = [
  {
    id: 'call-band',
    prompt: 'A lead scores 74 on the ICP score. What happens?',
    options: [
      { id: 'a', label: 'Do not contact it' },
      { id: 'b', label: 'Email only, never call' },
      { id: 'c', label: 'Call, then email: it gets the audit and lands on the call list' },
      { id: 'd', label: 'Send the price list first' },
    ],
    correctId: 'c',
  },
  {
    id: 'email-band',
    prompt: 'A lead scores 58 and has no email on file. What do you do?',
    options: [
      { id: 'a', label: 'Skip it: 50–69 is email only' },
      { id: 'b', label: 'Call and ask for an email so the free audit can go out' },
      { id: 'c', label: 'Mark it Inactive' },
      { id: 'd', label: 'Walk in the same day' },
    ],
    correctId: 'b',
  },
  {
    id: 'sequence',
    prompt: 'How does the free-audit email sequence work?',
    options: [
      { id: 'a', label: 'You write and send three emails by hand over two weeks' },
      { id: 'b', label: 'It sends every day, as many as possible' },
      { id: 'c', label: 'Audit on day 0, nudge on day 3, last note on day 7, Tue–Thu only, sent automatically from sales@' },
      { id: 'd', label: 'One email, then a call the same afternoon' },
    ],
    correctId: 'c',
  },
  {
    id: 'reply',
    prompt: 'A lead replies to the audit email. What happens next?',
    options: [
      { id: 'a', label: 'The sequence stops and the lead goes to the top of your Today queue; answer the same day' },
      { id: 'b', label: 'Nothing until the day-7 email goes out' },
      { id: 'c', label: 'Send the full price list by email' },
      { id: 'd', label: 'Hand it to client relations' },
    ],
    correctId: 'a',
  },
  {
    id: 'launch-price',
    prompt: 'Name the primary one-time package we lead with, and its starting price.',
    options: [
      { id: 'a', label: quizPrice('Business Essentials') },
      { id: 'b', label: quizPrice('Marketing Partner') },
      { id: 'c', label: quizPrice('Business Launch') },
      { id: 'd', label: 'Custom Solutions, from $4,500/mo' },
    ],
    correctId: 'c',
  },
  {
    id: 'prices-in-email',
    prompt: 'Where do prices come up?',
    options: [
      { id: 'a', label: 'In the first audit email' },
      { id: 'b', label: 'On the call, never in email' },
      { id: 'c', label: 'In every follow-up' },
      { id: 'd', label: 'Only on the invoice' },
    ],
    correctId: 'b',
  },
  {
    id: 'log-call',
    prompt: 'You call and leave a voicemail. What do you do in the desk?',
    options: [
      { id: 'a', label: 'Nothing; voicemails don’t count' },
      { id: 'b', label: 'Set a reminder in your own calendar' },
      { id: 'c', label: 'Log “Left voicemail”: the lead moves to Contacted and the follow-up books itself for 3 days out' },
      { id: 'd', label: 'Mark the lead Inactive' },
    ],
    correctId: 'c',
  },
  {
    id: 'ownership',
    prompt: 'When does ownership of deliverables transfer to the client?',
    options: [
      { id: 'a', label: 'When the proposal is viewed' },
      { id: 'b', label: 'On full payment of fees for that deliverable' },
      { id: 'c', label: 'On the discovery call, before any deposit' },
      { id: 'd', label: 'Thirty days after the first email, automatically' },
    ],
    correctId: 'b',
  },
]

export const liveTrainingResources: Array<{
  title: string
  description: string
  href: string
  external?: boolean
}> = [
  {
    title: 'Closer Training Manual',
    description: 'Full PDF: the Growth desk, ICP score, the automatic free audit, call scripts, packages, and the close.',
    href: CLOSER_TRAINING_PDF_PATH,
    external: true,
  },
  {
    title: 'Sales Kit Materials',
    description: 'Call scripts, reply templates, agreements, and the presentation, proposal and email playbook PDFs.',
    href: '/admin/sales-kit',
  },
  {
    title: 'Pipeline board',
    description: 'Every lead by stage, with its ICP score and audit.',
    href: '/admin/marketing?view=pipeline',
  },
]

export function emptyTrainingProgress(): TrainingProgress {
  return { modulesCompleted: [] }
}

export function trainingProgressStorageKey(userId: string): string {
  return `sh-training-progress:v2:${userId}`
}

export function parseTrainingProgress(raw: string | null | undefined): TrainingProgress {
  const empty = emptyTrainingProgress()
  if (!raw) return empty
  try {
    const parsed = JSON.parse(raw) as Partial<TrainingProgress>
    if (!parsed || !Array.isArray(parsed.modulesCompleted)) return empty
    return {
      modulesCompleted: parsed.modulesCompleted.filter((id): id is string => typeof id === 'string'),
      quizScore: typeof parsed.quizScore === 'number' ? parsed.quizScore : undefined,
      quizPassedAt: typeof parsed.quizPassedAt === 'string' ? parsed.quizPassedAt : undefined,
    }
  } catch {
    return empty
  }
}

export function toggleTrainingModule(progress: TrainingProgress, moduleId: string): TrainingProgress {
  const completed = new Set(progress.modulesCompleted)
  if (completed.has(moduleId)) completed.delete(moduleId)
  else completed.add(moduleId)
  return { ...progress, modulesCompleted: CLOSER_SOP_MODULE_IDS.filter((id) => completed.has(id)) }
}

export function gradeCloserQuiz(answers: Record<string, string>): {
  score: number
  total: number
  passed: boolean
  results: Array<{ id: string; correct: boolean; correctId: string }>
} {
  const results = closerSopQuiz.map((question) => ({
    id: question.id,
    correct: answers[question.id] === question.correctId,
    correctId: question.correctId,
  }))
  const score = results.filter((result) => result.correct).length
  return {
    score,
    total: closerSopQuiz.length,
    passed: score >= CLOSER_QUIZ_PASS_SCORE,
    results,
  }
}

export function applyQuizResult(progress: TrainingProgress, result: ReturnType<typeof gradeCloserQuiz>, passedAt: string): TrainingProgress {
  return {
    ...progress,
    quizScore: result.score,
    quizPassedAt: result.passed ? passedAt : undefined,
  }
}

export function closerTrainingComplete(progress: TrainingProgress): boolean {
  return (
    CLOSER_SOP_MODULE_IDS.every((id) => progress.modulesCompleted.includes(id)) &&
    Boolean(progress.quizPassedAt)
  )
}
