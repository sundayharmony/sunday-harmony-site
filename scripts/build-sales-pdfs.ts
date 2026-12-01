// Builds the Sales Kit and Content Kit PDFs in public/sales-materials from the app's own data
// (packages and prices, reply templates, social posts), so the PDFs never drift from the site.
// Run: npx tsx scripts/build-sales-pdfs.ts   (the training manual: scripts/build-closer-training-pdf.ts)
import { packagePriceDisplay, packages } from '@/lib/data'
import { outreachEmailTemplates, socialPostTemplates } from '@/lib/sales-materials'
import { PHONE, createBrandDoc, salesMaterialPath, type Card } from './lib/brand-pdf'

const SITE = 'sundayharmony.com'
const month = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'America/New_York' })

function price(tier: string): string {
  const pkg = packages.find((p) => p.tier === tier)
  if (!pkg) throw new Error(`Unknown package ${tier}`)
  const shown = packagePriceDisplay(pkg)
  if (pkg.priceSuffix === 'monthly') return `${shown}/mo`
  if (pkg.priceSuffix === 'one-time') return `${shown.replace(/^From /, 'from ')} one-time`
  return shown === 'Custom' ? 'Custom quote' : shown
}
const includes = (tier: string) => packages.find((p) => p.tier === tier)!.features.filter((f) => f.included).map((f) => f.text)

const AUDIT_AREAS: Array<[string, string]> = [
  ['Google profile', 'Is the listing claimed, complete and current, with real photos and reviews answered?'],
  ['Website', 'Does it work on a phone, load fast, say what you do, and make it easy to call or book?'],
  ['Branding', 'Do the logo, colors and look match the quality of the work, everywhere?'],
  ['Social media', 'Are the pages set up, consistent, and posting where customers look?'],
  ['Marketing', 'Reviews, tracking, and what actually brings customers in.'],
  ['Systems', 'Booking, forms and payments that catch customers even when you are busy.'],
]

// ---------- Company presentation (landscape slides) ----------
function presentation() {
  const pdf = createBrandDoc({ title: 'Sunday Harmony: company presentation', footer: 'Sunday Harmony Consulting', landscape: true, margin: 40, scale: 1.3 })
  pdf.cover({
    label: 'Who we are',
    title: 'Stop guessing. Start growing with a clear strategy.',
    sub: 'Sunday Harmony Consulting is an online agency. We design the brand, implement the strategy and build the systems a small business runs on, for owners anywhere in the US.',
    height: 300,
  })
  pdf.row([
    { kicker: 'Free audit up front', blocks: [{ p: 'See where you stand before you spend a dollar. No obligation.' }] },
    { kicker: 'Plain English', blocks: [{ p: 'No jargon, no vanity metrics. We show our work and explain why.' }] },
    { kicker: 'No long-term contracts', blocks: [{ p: 'Projects have a set scope. Monthly work cancels with 30 days’ notice.' }] },
  ])

  pdf.newPage()
  pdf.heading('The problem', 'Most owners are doing it all themselves.', 'Customers are already searching. Between running the business and serving customers, the brand, the website and the outreach slip. The result looks like a patchwork, not one business.')
  pdf.row([
    { kicker: 'Established businesses', title: 'The website and branding stopped keeping up.', blocks: [{ p: 'A dated look and an old site quietly send customers to a competitor, even when your work is better.' }] },
    { kicker: 'Small businesses', title: 'People search, but they don’t find you.', blocks: [{ p: 'No website, a thin Google profile, or social pages that went quiet. Word of mouth only goes so far.' }] },
    { kicker: 'Startups and new openings', title: 'Opening soon, starting from zero.', blocks: [{ p: 'No logo, no site, and no plan yet for how customers will hear about you.' }] },
  ])

  pdf.newPage()
  pdf.heading('Our services', 'Three pillars hold the work.', 'Sharpen the brand, show up with intention, and keep outreach steady, without a laundry list of tactics.')
  pdf.row([
    { kicker: '01', title: 'Brand & Story', blocks: [{ p: 'Who you are, what you stand for, and how you look and sound, so every touchpoint feels like the same business. Logos, color, type and brand guidelines.' }] },
    { kicker: '02', title: 'Outreach & Presence', blocks: [{ p: 'Show up where customers already look: your website, Google profile and social media, with a consistent, intentional presence.' }] },
    { kicker: '03', title: 'Strategy & Rhythm', blocks: [{ p: 'A simple plan and a steady rhythm: what to say, where to show up, and how to keep it going while you run the business.' }] },
  ])
  pdf.card({ ink: true, kicker: 'Digital + physical', blocks: [{ p: 'Websites, Google, social and ads, plus print design, apparel and vehicle wraps. One partner, one consistent brand.' }] })

  pdf.newPage()
  pdf.heading('Packages', 'A package for every stage.', 'Prices are starting points; your free audit shapes the final quote. Printing, hosting, domains, plugins, stock, ad spend and video are extra unless quoted. No long-term contracts.')
  pdf.row(['Business Essentials', 'Business Launch', 'Marketing Partner', 'Custom Solutions'].map((tier): Card => ({
    kicker: packages.find((p) => p.tier === tier)!.tagline,
    title: tier,
    blocks: [{ sub: price(tier) }, { p: includes(tier).join(' · '), size: 8.5 }],
  })), 10)

  pdf.newPage()
  pdf.heading('How we work', 'From first call to first results.', 'Getting started is simple. Here is what happens when you reach out.')
  pdf.row([
    { kicker: '01', title: 'Free audit', blocks: [{ p: 'We check your Google profile, website, branding, social media, marketing and systems, and show you what to fix first.' }] },
    { kicker: '02', title: 'Custom plan', blocks: [{ p: 'A plan built around your business, goals and budget. No cookie-cutter pitches.' }] },
    { kicker: '03', title: 'First things first', blocks: [{ p: 'We start with the fixes the audit ranked highest, and show you what we did.' }] },
    { kicker: '04', title: 'Grow together', blocks: [{ p: 'Monthly strategy calls, plain-English reports and steady improvement.' }] },
  ], 10)

  pdf.newPage()
  pdf.heading('Why Sunday Harmony', 'We treat every client like our only client.', 'Plain English, calm guidance, and a plan you can run. A partner who explains the work and stands behind it.')
  pdf.row([
    { kicker: '1', title: 'Free audit up front', blocks: [{ p: 'See where you stand before you spend a dollar.' }] },
    { kicker: '2', title: 'First things first', blocks: [{ p: 'We fix what matters most to your customers before anything else.' }] },
    { kicker: '3', title: 'Monthly calls', blocks: [{ p: 'A real person who knows your business, on the calendar every month.' }] },
  ])
  pdf.row([
    { kicker: '4', title: 'Transparent reporting', blocks: [{ p: 'No vanity metrics. You always know what we did and why.' }] },
    { kicker: '5', title: 'Digital + physical', blocks: [{ p: 'Online and offline under one roof, so the brand stays consistent.' }] },
    { kicker: '6', title: 'No long-term contracts', blocks: [{ p: 'Monthly work cancels with 30 days’ notice. We earn the next month.' }] },
  ])

  pdf.newPage()
  pdf.heading('Your free audit', 'Ready to stop doing it all yourself?', 'A free, written audit of your online presence: what is working, what is not, and what to fix first. No obligation.')
  pdf.row([
    { kicker: 'Six things we check', blocks: [{ table: { rows: AUDIT_AREAS.map(([a, b]) => [a, b]), widths: [90, 260] } }] },
    { ink: true, kicker: 'Start the conversation', title: 'Book your free 30-minute call', blocks: [
      { p: `${SITE}/book` },
      { p: `sales@sundayharmony.com  ·  ${PHONE}` },
      { p: 'Implement with us, on your own, or pause. No pressure and no obligation.' },
      { note: 'We work with businesses anywhere in the US.' },
    ] },
  ])
  return pdf.finish(salesMaterialPath('company-presentation.pdf'))
}

// ---------- Client proposal template ----------
function proposal() {
  const pdf = createBrandDoc({ title: 'Marketing proposal template', footer: 'Sunday Harmony  ·  Proposal' })
  pdf.cover({ label: 'Client proposal', title: 'Marketing Proposal', sub: 'A clear plan for [Business Name]: what we found, what we recommend, and what it costs. Plain English, no jargon.', height: 230 })
  pdf.card({ blocks: [{ table: { rows: [
    ['Prepared for', '[Client Name], [Business Name]'],
    ['Prepared by', 'Sunday Harmony Consulting'],
    ['Date', '[Date]  ·  Proposal # [Number]'],
    ['Valid until', '[Date + 30 days]'],
  ], widths: [100, 360] } }] })
  pdf.card({ kicker: '01', title: 'A note before we start', blocks: [
    { p: 'Hi [Client First Name],' },
    { p: 'Thank you for the time on [meeting date], and for letting us take a close look at [Business Name]. This proposal lays out what our free audit found, the goals you shared with us, and the plan we recommend to get there.' },
    { p: 'We keep it simple: we show our work, we fix what matters most first, and we treat every client like our only client. If anything here is unclear, ask. We would rather answer a question now than leave you guessing later.' },
    { p: 'Sunday Harmony' },
  ] })
  pdf.card({ kicker: '02', title: 'Where you are today: audit findings', blocks: [
    { p: 'We checked the six areas below on [audit date]. Priorities are ranked by expected impact on getting found and getting contacted.' },
    { table: { head: ['Area', 'What we found', 'Priority', 'What we recommend'], rows: AUDIT_AREAS.map(([a]) => [a, '[Finding]', '[High / Med / Low]', '[Recommended fix]']), widths: [90, 150, 80, 150] } },
    { script: 'The short version: [One or two sentences on the biggest opportunity, e.g. "Customers searching for your service nearby find three competitors before they find you."]' },
  ] })
  pdf.card({ kicker: '03', title: 'Your goals', blocks: [
    { table: { head: ['Goal', 'How we’ll know it’s working', 'Timeframe'], rows: [
      ['[Goal 1, e.g. more calls from Google]', '[Measure, e.g. calls and direction requests in your Google profile]', '[e.g. 90 days]'],
      ['[Goal 2]', '[Measure]', '[Timeframe]'],
      ['[Goal 3]', '[Measure]', '[Timeframe]'],
    ], widths: [160, 220, 90] } },
    { note: 'We report on measures tied to your business, not vanity metrics. We do not guarantee rankings, leads or sales.' },
  ] })
  pdf.card({ kicker: '04', title: 'Recommended package', blocks: [
    { script: '[Package Name]\n[Two or three sentences on why this package fits the client’s stage, goals and budget, tied to the audit findings above.]' },
    { table: { head: ['Package', 'Investment', 'Best for'], rows: packages.map((p) => [p.tier, price(p.tier), p.ideal]), widths: [120, 110, 240] } },
  ] })
  pdf.card({ kicker: '05', title: 'Scope of work', blocks: [
    { sub: 'What’s included' },
    { note: 'Keep the lines for the selected package, delete the rest, and add any custom items.' },
    { table: { head: ['Package', 'Inclusions'], rows: [
      ...['Business Essentials', 'Business Launch', 'Marketing Partner'].map((t) => [t, includes(t).join('; ')]),
      ['Custom items', '[Describe custom deliverables, quantities and specs]'],
    ], widths: [120, 350] } },
    { sub: 'What’s not included' },
    { bullets: [
      'Printing and production costs (we design; the printer prints)',
      'Website hosting, domain names, and paid software or plugins',
      'Advertising spend paid to Google, Meta or other platforms',
      'Video production and stock assets',
      'Anything not listed under “What’s included”',
    ] },
  ] })
  pdf.card({ kicker: '06', title: 'Timeline', blocks: [
    { table: { head: ['Phase', 'What happens', 'Target date'], rows: [
      ['Kickoff', 'Signed agreement and deposit received; kickoff call; we collect logins, files and your input', '[Date]'],
      ['Plan', 'Brand questions, a competitor look, and the plan confirmed with you', '[Date]'],
      ['First fixes', 'The highest-priority fixes from the audit, e.g. [Google profile completed, site contact form working]', '[Date]'],
      ['Build & review', 'Design and build, with review rounds and your approvals', '[Date]'],
      ['Launch / handoff', 'Final files delivered, site or assets live, walkthrough of what we did and why', '[Date]'],
      ['Grow together', 'Monthly strategy call, plain-English report and ongoing improvements (monthly plans)', '[Monthly, from date]'],
    ], widths: [100, 270, 100] } },
    { note: 'Dates assume timely feedback and content from your team. We will flag anything that could move a date as soon as we see it.' },
  ] })
  pdf.card({ kicker: '07', title: 'Investment', blocks: [
    { table: { head: ['Item', 'Type', 'Amount'], rows: [
      ['[Package Name]', '[One-time / Monthly]', '[$0,000]'],
      ['[Add-on or custom item]', '[One-time / Monthly]', '[$0,000]'],
      ['[Add-on or custom item]', '[One-time / Monthly]', '[$0,000]'],
      ['Total one-time', '', '[$0,000]'],
      ['Total monthly', '', '[$000] /mo'],
    ], widths: [220, 140, 110] } },
    { note: 'Third-party costs such as printing, hosting, domains, software and ad spend are paid directly by you or billed at cost with your approval. No hidden fees.' },
  ] })
  pdf.card({ kicker: '08', title: 'Payment terms', blocks: [{ bullets: [
    'One-time projects: [50]% deposit to begin, with the balance due at milestones: [e.g. 25% at design approval and 25% at launch]. Final files and ownership transfer on full payment.',
    'Custom Solutions: milestone payments available, as set out in the investment table above.',
    'Monthly work: billed in advance on the [1st] of each month. No long-term contract; cancel with 30 days’ written notice.',
    'Invoices are due within [7] days. We accept [payment methods].',
    'This proposal is valid until [date]. Full terms are in the Client Service Agreement.',
  ] }] })
  pdf.card({ kicker: '09', title: 'Next steps', blocks: [{ steps: [
    'Review this proposal and send us any questions.',
    'Sign the acceptance below and the Client Service Agreement.',
    'Pay the deposit or first month’s invoice.',
    'We schedule your kickoff call within [2] business days and start on the first fixes.',
  ] }] })
  pdf.card({ kicker: '10', title: 'Acceptance', blocks: [
    { p: 'By signing below, [Business Name] accepts this proposal, including the recommended package, scope, timeline, investment and payment terms, subject to the Client Service Agreement.' },
    { sign: [['Client signature', 'Sunday Harmony signature'], ['Printed name and title', 'Printed name and title'], ['Business name', 'sales@sundayharmony.com'], ['Date', 'Date']] },
  ] })
  return pdf.finish(salesMaterialPath('proposal-template.pdf'))
}

// ---------- Client service agreement template ----------
function agreement() {
  const pdf = createBrandDoc({ title: 'Client service agreement template', footer: 'Sunday Harmony  ·  Agreement' })
  pdf.cover({ label: 'Template  ·  have an attorney review before use', title: 'Client Service Agreement', sub: 'Agreement # [Number]  ·  Effective date: [Date]', height: 210 })
  pdf.card({ ink: true, kicker: 'Before you send this', blocks: [{ p: 'This document is a starting point, not legal advice. Have a New Jersey attorney review and adapt it before sending it to any client. For live deals, send the agreement from Sales Kit for e-signature.' }] })
  const sections: Array<[string, Card['blocks']]> = [
    ['Parties', [{ p: 'This Client Service Agreement (the “Agreement”) is between [Sunday Harmony legal entity name], doing business as Sunday Harmony Consulting, [address], sales@sundayharmony.com (“Sunday Harmony,” “we,” “us”), and [Client legal business name], [client address], represented by [client contact name and title] (“Client,” “you”). Together, the “Parties.”' }]],
    ['Scope of services', [
      { p: 'We will provide the marketing services for the package(s) checked below, as further described in the proposal dated [date] (the “Proposal”), which is part of this Agreement. If the Proposal and this Agreement conflict, this Agreement controls.' },
      { table: { head: ['Package', 'Scope', 'Fee'], rows: [
        ...['Business Essentials', 'Business Launch', 'Marketing Partner'].map((t) => [t, includes(t).join('; '), `[$ amount]\n${price(t)}`]),
        ['Custom Solutions', '[Describe: e.g. e-commerce or web app, print design, apparel, vehicle wrap design, SEO and ads management, business systems, campaigns]', '[$ amount]\nper quote'],
      ], widths: [110, 250, 110] } },
      { note: 'Monthly allowances (posts, graphics, website hours) do not roll over unless we agree in writing. Work outside the scope above needs a written change order or new quote before we begin.' },
    ]],
    ['Deliverables', [{ p: 'Deliverables are the items listed for the selected package(s) and in the Proposal. We will deliver final files in standard formats (for example, AI/EPS/SVG, PDF and PNG for brand assets; live website and admin access for websites). Target dates are in the Proposal’s timeline and depend on timely Client feedback and materials.' }]],
    ['Client responsibilities', [{ p: 'You agree to:' }, { bullets: [
      'Provide accurate information, content, photos, logins and approvals within [3] business days of a request, or as agreed;',
      'Name one point of contact with authority to give feedback and approve work;',
      'Confirm you own or have the right to use any materials you give us (logos, photos, text, trademarks);',
      'Review work for accuracy, including prices, contact details, claims, and legal or licensing statements, before approving it; and',
      'Pay invoices and third-party costs on time.',
    ] }, { note: 'Delays in Client materials or approvals may move timelines; we will tell you when that happens.' }]],
    ['Fees and payment', [{ bullets: [
      'One-time projects (Business Essentials, Business Launch): a non-refundable deposit of [50]% is due before work begins. The balance is due [at the milestones listed in the Proposal / on delivery of final files].',
      'Custom Solutions: payable by milestone as set out in the Proposal or quote.',
      'Monthly retainer (Marketing Partner): billed in advance on the [1st] of each month. The first month is due before work begins.',
      'Invoices are due within [7] days. Accepted methods: [methods]. Balances more than [15] days late may incur a fee of [1.5% per month or the maximum allowed by law, whichever is less], and we may pause work until the account is current.',
    ] }]],
    ['Term and monthly cancellation', [{ p: 'There is no long-term contract. One-time projects run until the deliverables are complete and paid. Monthly services continue month to month until either Party gives 30 days’ written notice of cancellation (email to the addresses in Section 1 is enough). Fees for the notice period are due, and we will complete the work planned for that period.' }]],
    ['Revisions', [{ p: 'Each one-time deliverable includes up to [2] rounds of revisions. A round is one consolidated set of feedback from your point of contact. Additional rounds, or changes after final approval, are billed at [$ rate]/hour or quoted in advance. For monthly services, revisions are handled within that month’s allowance.' }]],
    ['Third-party costs', [{ p: 'Fees do not include printing and production, website hosting, domain names, paid software, plugins, stock assets, advertising spend or video production, unless quoted. You will pay these directly to the provider, or we will bill them at cost with your prior approval. We are not responsible for third-party platforms’ outages, policy changes, ad approvals or pricing.' }]],
    ['Intellectual property and file ownership', [{ p: 'Upon full payment of all fees for a deliverable, ownership of the final, approved deliverable (including final logo and brand files and website content created for you) transfers to you, and we will deliver the final files. Until full payment, we retain ownership and you may not use the work beyond review. We keep ownership of our pre-existing tools, templates, know-how and unused concepts. Third-party items (fonts, stock images, plugins, themes) remain subject to their own licenses. Unless you opt out in writing, we may show completed work in our portfolio after it is public.' }]],
    ['Confidentiality', [{ p: 'Each Party will keep the other’s non-public business information confidential, use it only to perform this Agreement, and share it only with people who need it for that purpose and are bound to similar duties. This does not cover information that is public, already known, independently developed, or required to be disclosed by law. Logins you share will be used only for your work and you may change them at any time. This section survives the end of the Agreement.' }]],
    ['No guarantee of results', [{ p: 'We will perform the services professionally and in good faith. Because search rankings, platform algorithms and customer behavior are outside our control, we do not guarantee specific rankings, traffic, leads or sales.' }]],
    ['Limitation of liability', [{ p: 'To the fullest extent allowed by law, neither Party is liable for indirect, incidental, special or consequential damages, or lost profits. Sunday Harmony’s total liability under this Agreement will not exceed the fees you paid us in the [three (3)] months before the claim. You are responsible for, and will indemnify us against claims arising from, materials you provide and content you approve.' }]],
    ['Termination', [{ p: 'Either Party may end this Agreement with 30 days’ written notice, or immediately if the other Party materially breaches it and does not fix the breach within [10] days of written notice. On termination, you pay for work completed and costs incurred through the termination date, and any deposit is applied to that work. Files transfer as described in Section 9 once paid in full.' }]],
    ['General terms', [{ p: 'Governing law: this Agreement is governed by the laws of the State of New Jersey, and any dispute will be heard in the state or federal courts located in [County], New Jersey. Independent contractor: we are an independent contractor, not your employee or agent. Entire agreement: this Agreement and the Proposal are the complete agreement and replace prior discussions; changes must be in writing and signed (email acceptance counts). Severability: if any part is unenforceable, the rest remains in effect. Signatures: electronic signatures and counterparts are valid.' }]],
    ['Signatures', [{ p: 'By signing, the Parties agree to this Agreement as of the effective date.' }, { sign: [['Client signature', 'Sunday Harmony signature'], ['Printed name and title', 'Printed name and title'], ['Business legal name', 'Legal entity name'], ['Date', 'Date']] }]],
  ]
  sections.forEach(([title, blocks], i) => pdf.card({ kicker: String(i + 1), title, blocks }))
  return pdf.finish(salesMaterialPath('service-agreement-template.pdf'))
}

// ---------- Email playbook (was outreach email templates) ----------
function emailPlaybook() {
  const pdf = createBrandDoc({ title: 'Email playbook', footer: 'Sunday Harmony Consulting  ·  Internal' })
  pdf.cover({ label: `Sales kit  ·  ${month}`, title: 'Email Playbook', sub: 'The free-audit emails send themselves. This is how they work, and what to write when a lead writes back.', height: 230 })
  pdf.card({ kicker: 'Sent for you from sales@', title: 'The free-audit sequence', blocks: [
    { table: { head: ['When', 'Email', 'What it does'], rows: [
      ['Day 0', 'Free audit', 'One real finding from their audit and the link to the full audit.'],
      ['Day 3', 'Nudge', 'Same thread. Points back to the audit.'],
      ['Day 7', 'Last note', 'Closes the loop. After this, the lead is yours to call.'],
    ], widths: [60, 90, 320] } },
    { bullets: [
      'Who gets it: leads with an ICP score of 50 or more and an email on file, best scores first.',
      'When: Tuesday to Thursday only, within a daily warm-up cap that grows while bounces stay under 3%.',
      'A reply stops the sequence and puts the lead at the top of your Today queue. Answer the same day.',
      'No reply after 3 days? The lead shows up as “Call the quiet emails” on the Growth desk.',
      'Never resend these by hand. Each one is checked before it goes: no blank fields, footer and unsubscribe present, audit link working, address not suppressed.',
    ] },
  ] })
  pdf.card({ kicker: 'Rules for every email you write', title: 'Short, plain, no prices', blocks: [{ bullets: [
    'No prices in email. Prices come up on the call.',
    'Sign as Sunday Harmony, never a personal name.',
    'Book calls at sundayharmony.com/book (free, 30 minutes).',
    'One ask per email. Keep it short and in plain English.',
    'Honor every opt-out at once: mark the lead Inactive and stop.',
    'Only real proof. No invented results, reviews or deadlines.',
  ] }] })
  for (const t of outreachEmailTemplates) {
    pdf.card({ kicker: 'When they write back', title: t.title, blocks: [
      { table: { rows: [['Use when', t.useWhen], ['Send', t.whenToSend], ['Subject', t.subjectOptions.join('  ·  ')]], widths: [80, 390] } },
      { script: t.body },
      { note: `Tip: ${t.tip}` },
    ] })
  }
  return pdf.finish(salesMaterialPath('outreach-emails.pdf'))
}

// ---------- Social media posts (Content Kit) ----------
function socialPosts() {
  const pdf = createBrandDoc({ title: 'Social media posts', footer: 'Sunday Harmony Consulting  ·  Content kit' })
  pdf.cover({ label: 'Content kit  ·  Instagram + Facebook', title: 'Social Media Posts', sub: 'Ten ready-to-design posts: captions, hashtags and design direction in the Sunday Harmony look.', height: 230 })
  pdf.card({ kicker: 'Overview', title: 'The ten posts at a glance', blocks: [
    { table: { head: ['#', 'Category', 'Post', 'Format'], rows: socialPostTemplates.map((p) => [String(p.number).padStart(2, '0'), p.category, p.title, p.format]), widths: [24, 120, 170, 150] } },
    { note: 'Suggested rhythm: 2 to 3 posts a week for about 4 weeks. Alternate pillars, tips and offers so the feed never reads as all sales.' },
  ] })
  pdf.card({ kicker: 'Brand rules', title: 'Keep every graphic consistent', blocks: [
    { table: { head: ['Color', 'Hex', 'Use'], rows: [
      ['Ink', '#1b1a17', 'Headlines, dark backgrounds'],
      ['Gold', '#b8943f', 'Labels, rules, numerals, accents on ink'],
      ['Cream', '#fbf7f0', 'Light backgrounds'],
      ['Paper', '#fffdf8', 'Cards and panels on cream'],
    ], widths: [80, 80, 300] } },
    { bullets: [
      'Type: Fraunces 600 for headlines, one color; Montserrat for labels and body. Small uppercase, letter-spaced gold labels.',
      'Logo: the SH monogram and wordmark, top left. White on ink, black on light. Never recolor or redraw it.',
      'Size: 1080×1350 (4:5) for feed posts. Keep text inside the center 1080×1080 for grid previews.',
      'No gradients, glows, grid textures or emoji. One idea per graphic, lots of space.',
      'Voice: plain English, calm, confident. No jargon, no hype, no invented stats or reviews. Lead with the free audit.',
    ] },
  ] })
  for (const post of socialPostTemplates) {
    pdf.card({ kicker: `${String(post.number).padStart(2, '0')}  ·  ${post.category}`, title: post.title, blocks: [
      { table: { rows: [['Format', `${post.format}  ·  ${post.platform}`], ['Design', post.designDirection]], widths: [70, 400] } },
      { sub: 'Caption' },
      { script: post.caption },
      { note: post.hashtags },
    ] })
  }
  return pdf.finish(salesMaterialPath('social-posts.pdf'))
}

for (const [name, build] of [
  ['company-presentation', presentation],
  ['proposal-template', proposal],
  ['service-agreement-template', agreement],
  ['outreach-emails', emailPlaybook],
  ['social-posts', socialPosts],
] as const) {
  console.log(`${name}.pdf: ${build()} pages`)
}
