// Builds public/sales-materials/closer-training-sop.pdf from the same training data the app shows.
// Run: npx tsx scripts/build-closer-training-pdf.ts
// Brand and layout follow src/lib/icp-audit-pdf.ts (cream pages, paper cards, ink cover band, Fraunces + Montserrat).
import { createWriteStream, existsSync } from 'node:fs'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import { packagePriceDisplay, packages } from '@/lib/data'
import { DAILY_CALL_TARGET } from '@/lib/marketing-workspace'
import { OUTREACH_MAILING_ADDRESS } from '@/lib/outreach/constants'
import { CLOSER_QUIZ_PASS_SCORE, CLOSER_TRAINING_PDF_PATH, closerSopModules, closerSopQuiz } from '@/lib/training-data'

const C = {
  cream: '#fbf7f0', soft: '#f6efe2', paper: '#fffdf8', line: '#e6dbc6', ink: '#1b1a17', muted: '#4a463e', dim: '#6a665e',
  gold: '#b8943f', goldText: '#7f6427', onInk: '#fbf7f0', onInkMuted: '#cfc4b0',
}
const PAGE = { w: 612, h: 792, m: 48 }
const W = PAGE.w - PAGE.m * 2
const PAD = 20
const INNER = W - PAD * 2
const BOTTOM = PAGE.h - 60
const PHONE = '(609) 400-4459'

function safe(text: string): string {
  return text
    .replace(/★/g, ' stars').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/→/g, '>').replace(/ /g, ' ')
    .replace(/[^\x20-\x7e\xa0-\xff\n–—·]/g, '')
}

type Block =
  | { p: string }
  | { sub: string }
  | { bullets: string[] }
  | { steps: string[] }
  | { script: string }
  | { rows: Array<[string, string]>; head?: [string, string]; split?: number }

type Card = { kicker: string; title: string; blocks: Block[] }

const doc = new PDFDocument({ size: 'LETTER', margin: PAGE.m, bufferPages: true, info: { Title: 'Closer Training Manual', Author: 'Sunday Harmony' } })
const dir = path.join(process.cwd(), 'src', 'assets', 'fonts')
for (const [name, file] of [
  ['serif', 'fraunces-latin-600-normal.woff'],
  ['sans', 'montserrat-latin-400-normal.woff'],
  ['sans-semi', 'montserrat-latin-600-normal.woff'],
  ['sans-bold', 'montserrat-latin-700-normal.woff'],
] as const) {
  const full = path.join(dir, file)
  if (!existsSync(full)) throw new Error(`Missing brand font ${full}`)
  doc.registerFont(name, full)
}

const paint = () => {
  doc.save().rect(0, 0, PAGE.w, PAGE.h).fill(C.cream).restore()
  doc.y = PAGE.m
}
paint()
doc.on('pageAdded', paint)

const label = (text: string, x: number, y: number, color = C.goldText) => {
  doc.font('sans-bold').fontSize(7.5).fillColor(color).text(text.toUpperCase(), x, y, { characterSpacing: 1.6, lineBreak: false })
}

// ---- Measuring and drawing share one walk so heights always match. ----
function walk(blocks: Block[], x: number, y0: number, draw: boolean): number {
  let y = y0
  const text = (font: string, size: number, color: string, s: string, tx: number, w: number, gap = 1.5) => {
    doc.font(font).fontSize(size)
    const h = doc.heightOfString(safe(s), { width: w, lineGap: gap })
    if (draw) doc.fillColor(color).text(safe(s), tx, y, { width: w, lineGap: gap })
    return h
  }
  for (const b of blocks) {
    if ('p' in b) y += text('sans', 9.5, C.ink, b.p, x, INNER) + 8
    else if ('sub' in b) y += text('sans-semi', 10, C.ink, b.sub, x, INNER) + 5
    else if ('bullets' in b) {
      for (const item of b.bullets) {
        if (draw) doc.save().circle(x + 3, y + 5.5, 2).fill(C.gold).restore()
        y += text('sans', 9.5, C.ink, item, x + 14, INNER - 14) + 5
      }
      y += 4
    } else if ('steps' in b) {
      b.steps.forEach((item, i) => {
        if (draw) {
          doc.save().circle(x + 8, y + 7, 8).fill(C.gold).restore()
          doc.font('sans-bold').fontSize(8).fillColor(C.ink).text(String(i + 1), x, y + 3.2, { width: 16, align: 'center', lineBreak: false })
        }
        y += Math.max(18, text('sans', 9.5, C.ink, item, x + 26, INNER - 26) + 6)
      })
      y += 2
    } else if ('script' in b) {
      doc.font('sans').fontSize(9.5)
      const h = doc.heightOfString(safe(b.script), { width: INNER - 28, lineGap: 2 }) + 22
      if (draw) {
        doc.save().roundedRect(x, y, INNER, h, 10).fill(C.soft).restore()
        doc.font('sans').fontSize(9.5).fillColor(C.ink).text(safe(b.script), x + 14, y + 11, { width: INNER - 28, lineGap: 2 })
      }
      y += h + 10
    } else if ('rows' in b) {
      const left = b.split ?? 150
      const rw = INNER - left - 12
      if (b.head) {
        if (draw) {
          label(b.head[0], x, y)
          label(b.head[1], x + left + 12, y)
        }
        y += 14
      }
      for (const [k, v] of b.rows) {
        doc.font('sans-semi').fontSize(9.5)
        const hk = doc.heightOfString(safe(k), { width: left })
        doc.font('sans').fontSize(9.5)
        const hv = doc.heightOfString(safe(v), { width: rw, lineGap: 1.5 })
        const h = Math.max(hk, hv) + 10
        if (draw) {
          doc.save().moveTo(x, y).lineTo(x + INNER, y).lineWidth(0.6).strokeColor(C.line).stroke().restore()
          doc.font('sans-semi').fontSize(9.5).fillColor(C.ink).text(safe(k), x, y + 5, { width: left })
          doc.font('sans').fontSize(9.5).fillColor(C.muted).text(safe(v), x + left + 12, y + 5, { width: rw, lineGap: 1.5 })
        }
        y += h
      }
      y += 8
    }
  }
  return y - y0
}

function card(c: Card) {
  doc.font('serif').fontSize(18)
  const titleH = doc.heightOfString(c.title, { width: INNER })
  const h = 18 + 14 + titleH + 12 + walk(c.blocks, 0, 0, false) + 8
  if (h > BOTTOM - PAGE.m) throw new Error(`Card "${c.title}" is taller than a page; split it.`)
  if (doc.y + h > BOTTOM) doc.addPage()
  const top = doc.y
  doc.save().roundedRect(PAGE.m, top, W, h, 16).fillAndStroke(C.paper, C.line).restore()
  label(c.kicker, PAGE.m + PAD, top + 18)
  doc.font('serif').fontSize(18).fillColor(C.ink).text(c.title, PAGE.m + PAD, top + 32, { width: INNER })
  walk(c.blocks, PAGE.m + PAD, top + 32 + titleH + 12, true)
  doc.y = top + h + 14
}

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

// ---- Cover band ----
const bandH = 250
doc.save().rect(0, 0, PAGE.w, bandH).fill(C.ink).restore()
const logo = path.join(process.cwd(), 'public', 'logo-white.png')
if (existsSync(logo)) doc.image(logo, PAGE.m - 6, 26, { width: 78 })
label(`Closer training  ·  ${new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'America/New_York' })}`, PAGE.m, 92, C.gold)
doc.font('serif').fontSize(34).fillColor(C.onInk).text('Closer Training Manual', PAGE.m, 110, { width: W })
doc.font('sans').fontSize(10.5).fillColor(C.onInkMuted)
  .text('How we sell now: the Growth desk, the ICP score, the free audit that sends itself, and the call that closes. Read it once, then keep it open while you work.', PAGE.m, doc.y + 8, { width: W - 120, lineGap: 2 })
doc.y = bandH + 24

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
    { rows: [
      ['Industry', '25 points'],
      ['Google reviews', '20 points: 4.3 stars or better with 30+ reviews scores highest'],
      ['Visible online gap', '20 points: no or broken site, weak Google profile, mismatched brand'],
      ['Pays for software or ads', '15 points'],
      ['Size', '10 points'],
      ['Owner reachable', '10 points'],
    ], head: ['Part of the score', 'Weight'], split: 150 },
    { rows: [
      ['70 and up', 'Call, then email. On your call list and gets the free audit.'],
      ['50 to 69', 'Email only. Call only to ask for an email when none is on file.'],
      ['Under 50', 'Do not contact.'],
    ], head: ['Score', 'What happens'], split: 150 },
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
    { rows: packages.map((p) => [`${p.tier}\n${priceOf(p.tier)}`, `${p.ideal} Includes: ${p.features.filter((f) => f.included).map((f) => f.text).join('; ')}.`] as [string, string]), head: ['Package', 'Best for and includes'], split: 140 },
    { bullets: pitch.bullets.slice(4) },
  ],
})

card({
  kicker: '06 · The call',
  title: 'Opener and voicemail',
  blocks: [
    { p: 'Read the lead’s audit first, above all its “Fix these first” list. Lead with what you found, not the pitch.' },
    { sub: 'They pick up' },
    { script: 'Hi [First name], this is [Your name] with Sunday Harmony. We sent you a free audit of [Business]’s online presence. Did you get a chance to look at it? The first thing we flagged was [Fix #1]. Do you have two minutes for me to walk you through it?' },
    { sub: 'No answer' },
    { script: `Hi [First name], it’s [Your name] from Sunday Harmony, calling about the free audit we sent for [Business]. The first fix is a quick one: [Fix #1]. Call me back at ${PHONE}, or just reply to the email. Thanks.` },
    { p: 'Then log the outcome on the desk. The next follow-up books itself.' },
  ],
})

card({
  kicker: '06 · The call',
  title: 'Questions to ask before you pitch',
  blocks: [
    { steps: [
      'Where do most new customers find you today?',
      'What does a good month look like for you?',
      'What have you tried for marketing, and what happened?',
      'If we fixed [Fix #1], what would that change for you?',
      'Who else would weigh in on a decision like this?',
    ] },
    { p: 'Then recommend one package from what they said plus the audit. If they need more time, book the free 30-minute call at sundayharmony.com/book. Otherwise make the offer now.' },
  ],
})

card({
  kicker: '07 · Pushback',
  title: 'Honest answers to common objections',
  blocks: [
    { rows: [
      ['"Too expensive."', 'Prices are starting points shaped by the audit. Offer Business Essentials or a phased Business Launch if budget is the only blocker. Never invent a discount.'],
      ['"We already have someone."', 'Respect it. The audit is theirs to keep as a second opinion. Stay warm for later.'],
      ['"Can you guarantee leads?"', 'Honestly, no. Nobody controls rankings or buyers. We show our work and report in plain English.'],
      ['"Send me pricing."', 'Gladly, on a short call first so the number matches what they need. Prices never go out by email.'],
      ['"Is there a contract?"', 'No long-term contracts. Projects have a set scope; Marketing Partner is month to month with 30 days’ notice.'],
      ['"I need to think about it."', 'Fine. Ask what they are weighing, answer one open question, and log a callback.'],
    ], head: ['They say', 'You answer'], split: 140 },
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
    { rows: [
      ['Company presentation', 'Screen-share on the call: who we are, services, packages, process and next step.'],
      ['Proposal template', 'When they want it in writing: audit findings, goals, package, scope, timeline and investment.'],
      ['Service agreement', 'When they say yes. Send it from Sales Kit for e-signature.'],
      ['Reply templates', 'In Sales Kit for after a lead writes back. Never resend the audit emails.'],
      ['This manual', 'Your daily reference. The interactive version and the self-check are on the Training page.'],
    ], head: ['File', 'When'], split: 140 },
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

// ---- Footers ----
const range = doc.bufferedPageRange()
for (let i = 0; i < range.count; i++) {
  doc.switchToPage(range.start + i)
  doc.page.margins.bottom = 0
  doc.save().moveTo(PAGE.m, PAGE.h - 42).lineTo(PAGE.w - PAGE.m, PAGE.h - 42).lineWidth(0.6).strokeColor(C.line).stroke().restore()
  doc.font('sans').fontSize(7.5).fillColor(C.dim)
    .text(`Sunday Harmony Consulting  ·  Internal  ·  sales@sundayharmony.com  ·  ${PHONE}  ·  ${OUTREACH_MAILING_ADDRESS}`, PAGE.m, PAGE.h - 34, { width: W - 50, lineBreak: false })
    .text(`${i + 1} / ${range.count}`, PAGE.w - PAGE.m - 50, PAGE.h - 34, { width: 50, align: 'right', lineBreak: false })
}

const out = path.join(process.cwd(), 'public', CLOSER_TRAINING_PDF_PATH.replace(/^\//, ''))
doc.pipe(createWriteStream(out))
doc.end()
console.log(`Wrote ${out} (${range.count} pages)`)
