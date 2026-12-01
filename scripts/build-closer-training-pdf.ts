// Builds public/sales-materials/closer-training-sop.pdf from the same training data the app shows.
// Run: npx tsx scripts/build-closer-training-pdf.ts
// Brand and layout follow src/lib/icp-audit-pdf.ts (cream pages, paper cards, ink cover band, Fraunces + Montserrat).
import { packagePriceDisplay, packages } from '@/lib/data'
import { DAILY_CALL_TARGET } from '@/lib/marketing-workspace'
import { callScripts } from '@/lib/sales-materials'
import { CLOSER_QUIZ_PASS_SCORE, CLOSER_TRAINING_PDF_PATH, closerSopModules, closerSopQuiz } from '@/lib/training-data'
import { C, createBrandDoc, safe, salesMaterialPath, type Block, type Card } from './lib/brand-pdf'

const pdf = createBrandDoc({ title: 'Closer Training Manual', footer: 'Sunday Harmony Consulting  ·  Internal' })
const { doc, PAGE, W, label } = pdf
const card = (c: Card) => pdf.card(c)

// ---- Content ----
const mod = (id: string) => {
  const found = closerSopModules.find((m) => m.id === id)
  if (!found) throw new Error(`Training module ${id} is missing`)
  return found
}
const priceOf = (tier: string) => {
  const pkg = packages.find((p) => p.tier === tier)!
  const price = packagePriceDisplay(pkg)
  if (pkg.priceSuffix === 'monthly') return `${price}/mo`
  if (pkg.priceSuffix === 'one-time') return `${price.replace(/^From /, 'from ')} one-time`
  return price === 'Custom' ? 'By quote' : price
}

pdf.cover({
  label: `Closer training  ·  ${new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'America/New_York' })}`,
  title: 'Closer Training Manual',
  sub: 'How we sell now: the Growth desk, the ICP score, the free audit that sends itself, and the call that closes. Read it once, then keep it open while you work.',
})

// At a glance tiles
label('At a glance', PAGE.m, doc.y)
doc.y += 14
const tiles: Array<[string, string]> = [
  [String(DAILY_CALL_TARGET), 'calls a day, worked from the Today queue'],
  ['70+', 'ICP score: call, then email. 50–69: email only'],
  ['Day 0 · 3 · 7', 'free audit, nudge, last note. Sent for you'],
  ['$0', 'prices in email. Prices come up on the call'],
]
{
  const gap = 12
  const tw = (W - gap) / 2
  const th = 62
  const top = doc.y
  tiles.forEach(([big, small], i) => {
    const x = PAGE.m + (i % 2) * (tw + gap)
    const y = top + Math.floor(i / 2) * (th + gap)
    doc.save().roundedRect(x, y, tw, th, 12).fillAndStroke(C.paper, C.line).restore()
    doc.font('serif').fontSize(20).fillColor(C.ink).text(big, x + 14, y + 11, { width: tw - 28, lineBreak: false })
    doc.font('sans').fontSize(9).fillColor(C.muted).text(safe(small), x + 14, y + 38, { width: tw - 28, lineBreak: false })
  })
  doc.y = top + th * 2 + gap + 22
}

card({
  kicker: '01 · Who we are',
  title: 'Who we are and how we sound',
  blocks: [
    { p: 'Sunday Harmony Consulting is an online agency. We design the brand, implement the strategy and build the systems a small business runs on, for clients anywhere in the US. Consulting is the public face; credit repair and funding are separate doors.' },
    { bullets: [
      'Plain English, calm and direct. No jargon, no vanity metrics, no long-term contracts.',
      'Show your work: say what the audit found and why it matters to their business.',
      'Never guarantee results. Never invent stats, reviews, testimonials or deadlines. Urgency only when it is true.',
      'Every email signs as Sunday Harmony, not a personal name.',
    ] },
  ],
})

const desk = mod('growth-desk')
card({ kicker: '02 · Your day', title: desk.title, blocks: [{ p: desk.summary }, { bullets: desk.bullets }] })

const icp = mod('icp-score')
card({
  kicker: '03 · Who to call',
  title: icp.title,
  blocks: [
    { p: icp.summary },
    { table: { rows: [
      ['Industry', '25 points'],
      ['Google reviews', '20 points: 4.3 stars or better with 30+ reviews scores highest'],
      ['Visible online gap', '20 points: no or broken site, weak Google profile, mismatched brand'],
      ['Pays for software or ads', '15 points'],
      ['Size', '10 points'],
      ['Owner reachable', '10 points'],
    ], head: ['Part of the score', 'Weight'], widths: [150, 314] } },
    { table: { rows: [
      ['70 and up', 'Call, then email. On your call list and gets the free audit.'],
      ['50 to 69', 'Email only. Call only to ask for an email when none is on file.'],
      ['Under 50', 'Do not contact.'],
    ], head: ['Score', 'What happens'], widths: [150, 314] } },
    { bullets: icp.bullets.slice(0, 1).concat(icp.bullets.slice(3)) },
  ],
})

const seq = mod('audit-sequence')
card({ kicker: '04 · Outreach', title: seq.title, blocks: [{ p: seq.summary }, { bullets: seq.bullets }] })

const pitch = mod('packages-pitching')
card({
  kicker: '05 · What we sell',
  title: 'Packages and when to offer each',
  blocks: [
    { p: pitch.summary },
    { table: { rows: packages.map((p) => [`${p.tier}\n${priceOf(p.tier)}`, `${p.ideal} Includes: ${p.features.filter((f) => f.included).map((f) => f.text).join('; ')}.`] ), head: ['Package', 'Best for and includes'], widths: [140, 324] } },
    { bullets: pitch.bullets.slice(4) },
  ],
})

card({
  kicker: '06 · The call',
  title: 'Opener and voicemail',
  blocks: [
    { p: 'Read the lead’s audit first, above all its “Fix these first” list. Lead with what you found, not the pitch.' },
    { sub: 'They pick up' },
    { script: callScripts.opener },
    { sub: 'No answer' },
    { script: callScripts.voicemail },
    { p: 'Then log the outcome on the desk. The next follow-up books itself.' },
  ],
})

card({
  kicker: '06 · The call',
  title: 'Questions to ask before you pitch',
  blocks: [
    { steps: callScripts.questions },
    { p: 'Then recommend one package from what they said plus the audit. If they need more time, book the free 30-minute call at sundayharmony.com/book. Otherwise make the offer now.' },
  ],
})

card({
  kicker: '07 · Pushback',
  title: 'Honest answers to common objections',
  blocks: [
    { table: { rows: callScripts.objections.map((o) => [`"${o.says}"`, o.answer]), head: ['They say', 'You answer'], widths: [140, 324] } },
  ],
})

const close = mod('call-to-agreement')
card({
  kicker: '08 · The close',
  title: 'Offer, agreement, payment, handoff',
  blocks: [
    { steps: close.bullets.slice(2, 5) },
    { sub: 'Payment terms (from the agreement)' },
    { bullets: [
      'One-time work: about a 50% deposit before work starts; the balance at milestones or on delivery. Ownership transfers on full payment.',
      'Monthly work: billed in advance; the first month is paid before work begins. Cancel with 30 days’ written notice.',
      'Invoices are due in about 7 days. One-time deliverables usually include up to 2 rounds of revisions.',
      'Printing, hosting, domains, plugins, stock, ad spend and video are extra unless quoted.',
    ] },
    { p: close.bullets[5] },
  ],
})

card({
  kicker: '09 · Sales Kit',
  title: 'Which file to use when',
  blocks: [
    { table: { rows: [
      ['Company presentation', 'Screen-share on the call: who we are, services, packages, process and next step.'],
      ['Proposal template', 'When they want it in writing: audit findings, goals, package, scope, timeline and investment.'],
      ['Service agreement', 'When they say yes. Send it from Sales Kit for e-signature.'],
      ['Reply templates', 'In Sales Kit for after a lead writes back. Never resend the audit emails.'],
      ['This manual', 'Your daily reference. The interactive version and the self-check are on the Training page.'],
    ], head: ['File', 'When'], widths: [140, 324] } },
  ],
})

card({
  kicker: '10 · Week one',
  title: 'First-week checklist',
  blocks: [
    { steps: [
      'Sign in at sundayharmony.com/admin and open the Growth desk, Sales Kit, Training and Messages.',
      'Read this manual once and finish the five Training modules.',
      'Open three leads on your call list and read each one’s audit and ICP score.',
      'Practice the opener and voicemail out loud with a real audit in front of you.',
      'Log a practice call and watch the follow-up book itself.',
      'Walk through sending an agreement from Sales Kit, and the handoff fields on a lead’s file.',
      `Pass the Training self-check (${CLOSER_QUIZ_PASS_SCORE} of ${closerSopQuiz.length}).`,
    ] },
  ],
})

card({
  kicker: 'Appendix',
  title: 'Self-check answers',
  blocks: closerSopQuiz.flatMap((q, i) => {
    const answer = q.options.find((o) => o.id === q.correctId)!.label
    return [{ sub: `${i + 1}. ${q.prompt}` }, { p: answer }] as Block[]
  }),
})

const pages = pdf.finish(salesMaterialPath(CLOSER_TRAINING_PDF_PATH.split('/').pop()!))
console.log(`Wrote ${CLOSER_TRAINING_PDF_PATH} (${pages} pages)`)
