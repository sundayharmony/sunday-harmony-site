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
  tagline: 'Helping small businesses grow their online presence',
  mission: 'Sunday Harmony is a full-service marketing agency focused on helping small and local businesses grow their online presence and generate more leads. We partner with business owners who are ready to stop guessing and start growing.',
}

export const services = [
  {
    name: 'Local SEO',
    icon: '📍',
    description: 'Improving Google Business Profiles and helping businesses rank in local/"near me" searches.',
    keyPoints: ['Google Business Profile optimization', 'Local search rankings', 'Citation building', 'Map pack visibility'],
  },
  {
    name: 'Social Media Management',
    icon: '📱',
    description: 'Creating content, scheduling posts, and engaging with customers across platforms.',
    keyPoints: ['Content creation', 'Post scheduling', 'Community engagement', 'Brand consistency'],
  },
  {
    name: 'Google & Meta Ads',
    icon: '📊',
    description: 'Running and optimizing paid advertising campaigns to drive targeted leads.',
    keyPoints: ['Campaign setup', 'Audience targeting', 'Budget optimization', 'Performance tracking'],
  },
  {
    name: 'Review Management',
    icon: '⭐',
    description: 'Helping businesses collect and respond to Google and Yelp reviews.',
    keyPoints: ['Review collection', 'Response management', 'Reputation monitoring', 'Rating improvement'],
  },
  {
    name: 'Email Marketing',
    icon: '✉️',
    description: 'Newsletters and automated campaigns to nurture leads and retain customers.',
    keyPoints: ['Newsletter design', 'Automated sequences', 'List management', 'Campaign analytics'],
  },
  {
    name: 'Physical Marketing',
    icon: '🖨️',
    description: 'Business cards, flyers, signage, and direct mail to complement digital efforts.',
    keyPoints: ['Business cards', 'Flyers & brochures', 'Signage', 'Direct mail campaigns'],
  },
]

export const companyProcess = [
  {
    step: 1,
    title: 'Free Marketing Audit',
    description: 'We start with a comprehensive review of the business\'s current online presence, identifying gaps and opportunities.',
    color: '#3a8bc2',
  },
  {
    step: 2,
    title: 'Custom Marketing Plan',
    description: 'Based on the audit, we create a tailored strategy designed specifically for their business goals and budget.',
    color: '#4a9e7d',
  },
  {
    step: 3,
    title: 'Quick Implementation',
    description: 'We move fast to implement the plan, delivering early wins that demonstrate value within the first 30 days.',
    color: '#c9a96e',
  },
  {
    step: 4,
    title: 'Ongoing Reporting & Optimization',
    description: 'Regular performance reports and continuous optimization ensure sustained growth and ROI.',
    color: '#7b68c9',
  },
]

// ══════════ ROLE EXPECTATIONS ══════════
export const roleQualities = [
  {
    title: 'Self-Motivated',
    icon: '🎯',
    description: 'You manage your own schedule and consistently hit KPI targets without needing constant supervision.',
    details: [
      'Set and track your own daily goals',
      'Stay productive during remote/independent work',
      'Take initiative to improve your results',
      'Hold yourself accountable to commitments',
    ],
  },
  {
    title: 'Resilient',
    icon: '💪',
    description: 'You handle rejection well and remain persistent in a sales-driven environment.',
    details: [
      'View "no" as part of the process, not a personal failure',
      'Maintain positive energy after difficult calls',
      'Learn from objections to improve your pitch',
      'Stay consistent even during slow periods',
    ],
  },
  {
    title: 'Organized',
    icon: '📋',
    description: 'Strong organizational skills including accurate records and detailed reporting.',
    details: [
      'Maintain accurate call recordings and notes',
      'Keep the lead list updated in real-time',
      'Provide detailed activity and performance reports',
      'Track all prospect interactions systematically',
    ],
  },
  {
    title: 'Results-Driven',
    icon: '📈',
    description: 'You focus on outcomes and consistently work toward meeting and exceeding targets.',
    details: [
      'Understand and prioritize KPI metrics',
      'Continuously seek ways to improve conversion',
      'Celebrate wins and analyze losses',
      'Stay focused on revenue-generating activities',
    ],
  },
]

export const successTraits = [
  'Comfortable making 30-50+ outreach attempts per day',
  'Excellent verbal and written communication skills',
  'Ability to quickly understand client pain points',
  'Genuine interest in helping small businesses succeed',
  'Coachable and open to feedback',
  'Basic understanding of digital marketing concepts',
]

// ══════════ WORK GUIDELINES ══════════
export const workSchedule = {
  timezone: 'U.S. Eastern Time (ET)',
  hours: '10:00 AM – 7:00 PM ET',
  days: 'Monday through Friday',
  note: 'These hours align with when most small businesses are active and available to take calls.',
}

export const leadListWorkflow = {
  overview: 'You will work from an actively updated lead list that provides the types of companies we\'re targeting, along with their business and contact information whenever available.',
  responsibilities: [
    {
      title: 'Identify Prospects',
      description: 'Use the provided lead list to find qualified businesses that match our target criteria.',
      icon: '🔍',
    },
    {
      title: 'Contact & Engage',
      description: 'Reach out via phone, email, or other approved channels to introduce Sunday Harmony\'s services.',
      icon: '📞',
    },
    {
      title: 'Qualify Leads',
      description: 'Determine if prospects are a good fit based on their needs, budget, and timeline.',
      icon: '✅',
    },
    {
      title: 'Maintain Records',
      description: 'Keep all contact information and interaction notes accurate and up to date.',
      icon: '📝',
    },
  ],
}

export const recordKeepingRequirements = [
  {
    requirement: 'Call Recordings',
    description: 'Maintain accurate recordings of all sales calls for quality assurance and training purposes.',
  },
  {
    requirement: 'Activity Logs',
    description: 'Document all outreach attempts including calls, emails, and follow-ups with timestamps.',
  },
  {
    requirement: 'Lead Status Updates',
    description: 'Log every call on the Growth desk; the stage moves with it (Uncontacted, Emailed, Contacted, Offer made, Active client, Inactive).',
  },
  {
    requirement: 'Performance Reports',
    description: 'Provide detailed weekly reports on activities, conversions, and pipeline status.',
  },
]

export const bestPractices = [
  {
    title: 'Research Before Calling',
    tip: 'Spend 2-3 minutes reviewing the business\'s online presence before each call. Note specific observations to personalize your pitch.',
  },
  {
    title: 'Lead with Value',
    tip: 'Focus on how Sunday Harmony can solve their specific problems, not just listing our services.',
  },
  {
    title: 'Ask Questions',
    tip: 'The best salespeople listen more than they talk. Ask about their challenges and goals.',
  },
  {
    title: 'Follow Up Consistently',
    tip: 'Most sales require 5-7 touchpoints. Create a follow-up schedule and stick to it.',
  },
  {
    title: 'Handle Objections Gracefully',
    tip: 'Acknowledge concerns, ask clarifying questions, and address them with relevant benefits.',
  },
]

// ══════════ RESOURCES (Coming Soon) ══════════
export const comingSoonResources = [
  {
    title: 'Payment Processing',
    description: 'Step-by-step guide on how to process client payments through the website.',
    icon: '💳',
  },
  {
    title: 'Website Navigation',
    description: 'Complete walkthrough of the admin dashboard and client management features.',
    icon: '🖥️',
  },
]

// ══════════ CREDIT REPAIR / DISPUTE OPS (Phase 7) ══════════
export const disputeOpsTraining = {
  title: 'Credit Repair / Dispute Ops',
  overview:
    'Dispute ops runs Round 1 → Round N letters against the bureaus and furnishers, logs outcomes, and escalates stubborn items (including CFPB drafts). Use the Dispute Letters workflow plus the rounds panel on each credit-funding application.',
  narrative: [
    {
      round: 'Round 1',
      summary:
        'Generate letters for all three bureaus (≤7 items each). Prioritize evidence-grounded cross-bureau inconsistencies first. Absent reporting on another bureau is not an error. Print the packet with ID/address proof, mail certified/priority, log tracking, and set the 30-day response deadline from delivery (or mail date).',
    },
    {
      round: 'Round 2',
      summary:
        'After mismatches are deleted or aligned, focus consistent-across-reporting-bureaus inaccuracies. Log outcomes (deleted / verified / updated / no response). Route verified → method of verification, no response → warning/intent, collections → debt validation. Keep follow-ups tight, then mail and refresh the deadline.',
    },
    {
      round: 'Round 3+',
      summary:
        'Escalate stubborn verified/no-response items toward CFPB complaint drafts. Staff still print/mail letters from Credit Intelligence. Follow-up bureau reports go in Report history.',
    },
  ],
  taskTemplates: DISPUTE_OPS_TASK_TEMPLATES,
  tips: [
    'Never store client consumerfinance.gov passwords — clients submit CFPB complaints themselves.',
    'Mark rounds mailed / awaiting response before opening the next round.',
    'Upload follow-up bureau reports in Report history. Those files are the round responses.',
    'Download the admin-only Credit Ops Playbooks PDF from this tab for Stephen Smith method checklists (inconsistency-first Round 1).',
    'Do not put DOB, full SSN, or street address into any AI prompt — letter templates already handle identity blocks.',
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
  icon: string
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
    icon: '🖥️',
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
    icon: '📈',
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
    icon: '✉️',
    sopSections: '03, 08',
    summary: 'Leads scored 50+ with an email get a free online audit from sales@ automatically. You do not write or send cold emails.',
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
    icon: '✦',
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
    icon: '📝',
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
  icon: string
  external?: boolean
}> = [
  {
    title: 'Closer Training Manual',
    description: 'Full PDF: the Growth desk, ICP score, the automatic free audit, call scripts, packages, and the close.',
    href: CLOSER_TRAINING_PDF_PATH,
    icon: '📘',
    external: true,
  },
  {
    title: 'Sales Kit Materials',
    description: 'Download the training manual next to the presentation, proposal, agreement, and outreach PDFs.',
    href: '/admin/sales-kit',
    icon: '💼',
  },
  {
    title: 'Pipeline board',
    description: 'Every lead by stage, with its ICP score and audit.',
    href: '/admin/marketing?view=pipeline',
    icon: '📈',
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
