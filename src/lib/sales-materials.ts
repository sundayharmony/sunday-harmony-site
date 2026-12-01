// Sales Materials — Data for admin sales toolkit
// Company presentation, proposal template, service agreement, outreach emails, social posts

import { packagePriceDisplay, packages as marketingPackages } from '@/lib/data'

export interface SalesMaterial {
  id: string
  title: string
  description: string
  pdfPath: string
  category: 'presentation' | 'proposal' | 'agreement' | 'email' | 'social' | 'training'
  forRoles: Array<'admin' | 'sales' | 'marketing'>
}

export const MATERIAL_CATEGORY_LABELS: Record<SalesMaterial['category'], string> = {
  presentation: 'Presentation',
  proposal: 'Proposal',
  agreement: 'Agreement',
  email: 'Email',
  social: 'Social',
  training: 'Training',
}

export const salesMaterials: SalesMaterial[] = [
  {
    id: 'company-presentation',
    title: 'Company Presentation',
    description: '7-slide deck covering who we are, services, packages, process, and CTA.',
    pdfPath: '/sales-materials/company-presentation.pdf',
    category: 'presentation',
    forRoles: ['admin', 'sales'],
  },
  {
    id: 'proposal-template',
    title: 'Client Proposal Template',
    description: '6-page proposal with audit findings, goals, package recommendation, scope, timeline, and investment.',
    pdfPath: '/sales-materials/proposal-template.pdf',
    category: 'proposal',
    forRoles: ['admin', 'sales'],
  },
  {
    id: 'service-agreement',
    title: 'Client Service Agreement',
    description: '4-page agreement covering scope, fees, payment, IP, confidentiality, and signatures.',
    pdfPath: '/sales-materials/service-agreement-template.pdf',
    category: 'agreement',
    forRoles: ['admin', 'sales'],
  },
  {
    id: 'outreach-emails',
    title: 'Email Playbook',
    description: 'How the automatic free-audit emails work, plus six replies for after a lead writes back.',
    pdfPath: '/sales-materials/outreach-emails.pdf',
    category: 'email',
    forRoles: ['admin', 'sales'],
  },
  {
    id: 'social-posts',
    title: 'Social Media Posts',
    description: '10 ready-to-design posts for Instagram and Facebook with captions and hashtags.',
    pdfPath: '/sales-materials/social-posts.pdf',
    category: 'social',
    forRoles: ['admin', 'marketing'],
  },
  {
    id: 'closer-training-sop',
    title: 'Closer Training Manual',
    description: 'How we sell now: the Growth desk, ICP score, the automatic free audit, the call, and the close.',
    pdfPath: '/sales-materials/closer-training-sop.pdf',
    category: 'training',
    forRoles: ['admin', 'sales'],
  },
]

/** What to say on the call. Shared by the Sales Kit page and the Closer Training Manual PDF. */
export const callScripts = {
  opener: 'Hi [First name], this is [Your name] with Sunday Harmony. We sent you a free audit of [Business]\u2019s online presence. Did you get a chance to look at it? The first thing we flagged was [Fix #1]. Do you have two minutes for me to walk you through it?',
  voicemail: 'Hi [First name], it\u2019s [Your name] from Sunday Harmony, calling about the free audit we sent for [Business]. The first fix is a quick one: [Fix #1]. Call me back at (609) 400-4459, or just reply to the email. Thanks.',
  questions: [
    'Where do most new customers find you today?',
    'What does a good month look like for you?',
    'What have you tried for marketing, and what happened?',
    'If we fixed [Fix #1], what would that change for you?',
    'Who else would weigh in on a decision like this?',
  ],
  objections: [
    { says: 'Too expensive.', answer: 'Prices are starting points shaped by the audit. Offer Business Essentials or a phased Business Launch if budget is the only blocker. Never invent a discount.' },
    { says: 'We already have someone.', answer: 'Respect it. The audit is theirs to keep as a second opinion. Stay warm for later.' },
    { says: 'Can you guarantee leads?', answer: 'Honestly, no. Nobody controls rankings or buyers. We show our work and report in plain English.' },
    { says: 'Send me pricing.', answer: 'Gladly, on a short call first so the number matches what they need. Prices never go out by email.' },
    { says: 'Is there a contract?', answer: 'No long-term contracts. Projects have a set scope; Marketing Partner is month to month with 30 days\u2019 notice.' },
    { says: 'I need to think about it.', answer: 'Fine. Ask what they are weighing, answer one open question, and log a callback.' },
  ],
}

export interface OutreachEmailTemplate {
  id: string
  title: string
  useWhen: string
  whenToSend: string
  subjectOptions: string[]
  body: string
  tip: string
}

/**
 * Replies for after a lead writes back. The cold free-audit emails (day 0, 3, 7)
 * send automatically from sales@, so there are no cold templates here.
 * Rules: no prices in email, sign as Sunday Harmony, book at /book.
 */
export const outreachEmailTemplates: OutreachEmailTemplate[] = [
  {
    id: 'reply-interested',
    title: 'They want to talk',
    useWhen: 'They replied to the audit email with interest: "this is helpful", "can we talk", or a question about getting started.',
    whenToSend: 'The same day. Reply in the same Gmail thread.',
    subjectOptions: ['Re: (keep their subject line)', 'Your free audit: next step'],
    body: `Hi [First name],

Glad the audit was useful. The quickest way to go through it is a free 30-minute call. We'll walk through what we found for [Business Name] and what to fix first.

Pick a time that works for you: https://www.sundayharmony.com/book

Or reply with a couple of times and we'll send an invite.

Sunday Harmony`,
    tip: 'Answer the same day. A reply is the warmest a lead ever gets. Then call them if you have a number.',
  },
  {
    id: 'reply-question',
    title: 'They asked about a finding',
    useWhen: 'They asked what one of the audit findings means or how to fix it.',
    whenToSend: 'The same day, in the same thread.',
    subjectOptions: ['Re: (keep their subject line)', 'About [the finding] on your audit'],
    body: `Hi [First name],

Good question. [One or two plain sentences on what the finding means and why it matters, e.g. "Your Google profile lists closing at 5, but your website says 7. Customers and Google both trust a listing more when the two match."]

The fix: [one specific step they could take].

If you'd like, we can go through the rest of the audit on a free 30-minute call: https://www.sundayharmony.com/book

Sunday Harmony`,
    tip: 'Give the real answer, even if they could do the fix themselves. Showing our work is how we earn the call.',
  },
  {
    id: 'reply-pricing',
    title: 'They asked what it costs',
    useWhen: 'They asked for prices or a quote by email.',
    whenToSend: 'The same day, in the same thread.',
    subjectOptions: ['Re: (keep their subject line)', 'Pricing for [Business Name]'],
    body: `Hi [First name],

Happy to. The price depends on what [Business Name] actually needs, and the audit is a good start. A short call lets us match the right package to it, so the number you get is the real one.

Grab a free 30-minute slot here: https://www.sundayharmony.com/book

No long-term contracts, and no obligation.

Sunday Harmony`,
    tip: 'Prices never go out by email. Book the call and give the number there, with the audit in front of you.',
  },
  {
    id: 'after-call-agreement',
    title: 'After the call: agreement is ready',
    useWhen: 'They said yes on the call and you sent the Client Service Agreement from Sales Kit.',
    whenToSend: 'Right after the call, once the agreement is sent for e-signature.',
    subjectOptions: ['Your agreement with Sunday Harmony', 'Next step for [Business Name]'],
    body: `Hi [First name],

Thanks for the time today. Your agreement for [Package] is ready to sign; the link is in a separate email from our signing service.

Once it's signed and the first payment is in, we'll set up your kickoff and start on the first fixes from your audit.

Any questions, just reply here.

Sunday Harmony`,
    tip: 'Name the package they chose, not the price. The agreement already has the numbers.',
  },
  {
    id: 'missed-call',
    title: 'They missed the booked call',
    useWhen: 'A booked call came and went with no answer.',
    whenToSend: 'Within the hour after the missed call.',
    subjectOptions: ['Sorry we missed you', 'Let\'s find another time'],
    body: `Hi [First name],

We missed each other today. No problem, the day gets busy.

Here's the link to pick a new time: https://www.sundayharmony.com/book

Or reply with a time that works and we'll call you.

Sunday Harmony`,
    tip: 'Keep it light. Log the missed call on the desk so the follow-up books itself.',
  },
  {
    id: 'reply-not-now',
    title: 'They said not now',
    useWhen: 'They replied that the timing is wrong or they are not interested.',
    whenToSend: 'The same day. Then log it on the desk.',
    subjectOptions: ['Re: (keep their subject line)', 'Thanks for letting us know'],
    body: `Hi [First name],

Understood, and thanks for letting us know. The audit is yours to keep, and the first fix is worth doing either way.

If you'd like help with any of it later, reply here or book a time at https://www.sundayharmony.com/book.

Sunday Harmony`,
    tip: 'No guilt, no pressure. If they asked not to be contacted, mark them Inactive and stop.',
  },
]

export interface SocialPostTemplate {
  id: string
  number: number
  title: string
  category: string
  platform: string
  format: string
  designDirection: string
  caption: string
  hashtags: string
}

function packageAdLine(tier: string, detail: string): string {
  const pkg = marketingPackages.find((item) => item.tier === tier)
  if (!pkg || pkg.priceSuffix === 'quote') return `${tier}: ${detail}`
  const price = packagePriceDisplay(pkg)
  if (pkg.priceSuffix === 'monthly') return `${tier}, ${price}/month: ${detail}`
  return `${tier}, ${price.replace(/^From /, 'from ')} one-time: ${detail}`
}

export const socialPostTemplates: SocialPostTemplate[] = [
  {
    id: 'brand-story',
    number: 1,
    title: 'Does your business look like one business?',
    category: 'Pillar · Brand & Story',
    platform: 'Instagram + Facebook',
    format: 'Single image · 1080×1350 (4:5)',
    designDirection: 'Cream background (#fbf7f0), ink serif headline (Fraunces 600), small gold eyebrow label. Optional: a 2×2 grid of muted, desaturated photos (storefront sign, website on phone, business card, Instagram profile) behind a cream overlay to show "patchwork." SH monogram + wordmark top left; sundayharmony.com bottom. Lots of white space.',
    caption: `Your sign says one thing. Your website says another. Your Instagram has a logo from three years ago.

Customers notice, even if they can't say why.

Brand & Story is where we start: who you are, what you stand for, and how you should look and sound, so every touchpoint feels like the same business.

Not sure how consistent you look right now? We'll show you in a free audit. Link in bio.`,
    hashtags: '#BrandStrategy #SmallBusinessBranding #LogoDesign #BrandIdentity #MarketingAgency #SundayHarmony #SmallBusinessMarketing',
  },
  {
    id: 'outreach-presence',
    number: 2,
    title: 'Show up where customers already look',
    category: 'Pillar · Outreach & Presence',
    platform: 'Instagram + Facebook',
    format: 'Carousel · 3 slides · 1080×1350',
    designDirection: 'Slide 1: ink background (#1b1a17), a thin gold rule, cream serif headline, gold numbered list. Slide 2: four simple line icons (map pin, browser, phone, storefront) in gold on black, one short line each. Slide 3: "Free audit: see where you show up." CTA with sundayharmony.com and "Link in bio."',
    caption: `You don't need to be everywhere. You need to be where your customers already look.

For most small businesses, that's Google, your website, a social page or two, and out in the community.

Outreach & Presence means showing up in those places consistently and on purpose, without drowning in tactics. Digital and physical, one brand.

Want to know where you're missing customers? Start with a free audit. Link in bio.`,
    hashtags: '#LocalMarketing #GoogleBusinessProfile #SocialMediaMarketing #DigitalMarketing #SmallBusinessTips #SundayHarmony #SmallBusinessMarketing',
  },
  {
    id: 'strategy-rhythm',
    number: 3,
    title: 'A plan you can actually run',
    category: 'Pillar · Strategy & Rhythm',
    platform: 'Instagram + Facebook',
    format: 'Single image · 1080×1350',
    designDirection: 'White background with a thin gold rule. Bold black serif headline across three lines. Below: a minimal weekly planner graphic (three rows, gold day labels) to suggest rhythm. Keep icons line-only. Brand mark top left; no stock photos.',
    caption: `Most owners don't need more marketing ideas. They need a simple plan and a steady rhythm.

What to say. Where to show up. How to keep it going while you run the business.

That's Strategy & Rhythm: we turn your brand into a plan you can actually follow, then meet with you monthly to see what's working and adjust. Plain English. No jargon.

Ready to stop doing it all yourself? Free audit, link in bio.`,
    hashtags: '#MarketingStrategy #SmallBusinessOwner #BusinessGrowth #MarketingPlan #Entrepreneur #SundayHarmony #SmallBusinessMarketing',
  },
  {
    id: 'free-audit-5things',
    number: 4,
    title: 'Free audit: six things we look at',
    category: 'Free Audit',
    platform: 'Instagram + Facebook',
    format: 'Single image · 1080×1350',
    designDirection: 'Black background, gold "FREE" tag top right, white serif headline. Numbered list in gold numerals with thin gold dividers (mirrors the contact page). Footer: "Reply in about 1 business day · sundayharmony.com."',
    caption: `Before we recommend anything, we look. And we show you what we found.

Our free audit covers:
1. Your Google profile and "near me" visibility
2. Your website: does it work on a phone, load fast, and make it easy to call or book?
3. Your branding: does it look like one business everywhere?
4. Your social media
5. Your marketing: reviews, tracking, and what brings customers in
6. Your systems: booking, forms, and payments

Then we rank what to fix first, in plain English.

Free. No obligation. You'll hear back in about 1 business day. Request yours at sundayharmony.com (link in bio).`,
    hashtags: '#FreeAudit #MarketingAudit #GoogleBusinessProfile #WebsiteTips #SmallBusinessMarketing #SundayHarmony',
  },
  {
    id: 'free-audit-whats',
    number: 5,
    title: "What's working, what's not, what to fix first",
    category: 'Free Audit',
    platform: 'Instagram + Facebook',
    format: 'Single image or Reel cover · 1080×1350',
    designDirection: 'Solid brand gold background (#B8943F), black serif headline stacked on three lines. Optional Reel: 3 quick text cards over a slow pan of a laptop with a Google Maps listing. Keep the CTA as text, not a button graphic.',
    caption: `Customers are already searching. Are they finding you?

Send us a quick note with your name, your business, and what feels stuck. We'll review your Google listing, website, and social pages and send back a written audit: what's working, what's not, and what to fix first.

It takes about a business day. It's free. And you can do the fixes yourself, with us, or not at all. No pressure.

Sunday Harmony works with clients anywhere. Link in bio.`,
    hashtags: '#FreeMarketingAudit #LocalBusiness #SmallBusinessSupport #GrowYourBusiness #MarketingHelp #SundayHarmony #SmallBusinessMarketing',
  },
  {
    id: 'gbp-fixes',
    number: 6,
    title: '5 Google Business Profile fixes',
    category: 'Tip · Google Business Profile',
    platform: 'Instagram + Facebook',
    format: 'Carousel · 6 slides · 1080×1350',
    designDirection: 'Slide 1: cream background, serif headline, numbered checklist preview. Slides 2–6: one tip per slide; large gold numeral, short headline, one sentence. Use a simple phone outline showing a map listing. Final slide: "Want us to check yours? Free audit · link in bio." Add a "Save this" bookmark icon on slide 1.',
    caption: `When someone searches "near me," your Google Business Profile is often the first thing they see.

Five fixes you can do this week:
1. Make your hours match your website and your door
2. Choose the most accurate primary category
3. Add real photos of your space, team, and work
4. Reply to every review, good or bad, kindly and quickly
5. Post an update or offer once a week

Save this for later. Want us to check yours? Free audit, link in bio.`,
    hashtags: '#GoogleBusinessProfile #GoogleMaps #LocalSEO #SmallBusinessTips #NearMe #MarketingTips #SundayHarmony #SmallBusinessMarketing',
  },
  {
    id: 'website-test',
    number: 7,
    title: 'The 5-second website test',
    category: 'Tip · Website basics',
    platform: 'Instagram + Facebook',
    format: 'Carousel · 6 slides · 1080×1350',
    designDirection: 'Slide 1: white background, serif question headline, short checklist preview. Inner slides: a clean phone mockup with a simple wireframe; gold circles highlight the area each tip refers to. Optional stopwatch icon on slide 1 for "5 seconds." End with free audit CTA slide.',
    caption: `Pull up your website on your phone and count to five. Can a stranger tell what you do, where you are, and how to reach you?

The basics that matter most:
1. Say what you do and where, right at the top
2. Make it easy to use on a phone
3. One clear button: call, book, or get a quote
4. Fast loading (big photos slow you down)
5. Phone, address, and hours on every page

Not sure how yours stacks up? We'll check it in your free audit. Link in bio.`,
    hashtags: '#WebsiteDesign #SmallBusinessWebsite #WebDesignTips #MobileFriendly #WebsiteTips #SundayHarmony #SmallBusinessMarketing',
  },
  {
    id: 'process',
    number: 8,
    title: 'From first call to first results',
    category: 'Process',
    platform: 'Instagram + Facebook',
    format: 'Carousel · 5 slides · 1080×1350',
    designDirection: 'Slide 1: ink background, four numbered steps with gold numerals. Slides 2–5: one step per slide, a large gold numeral, the step name in serif, one sentence, and a thin gold line connecting to the next slide. Final slide CTA: "Step one is free."',
    caption: `Here's exactly what happens when you reach out:

1. Free Audit: we review your Google presence, website, and competitors, and show you what to fix.
2. Custom Plan: a strategy built for your business, goals, and budget. No cookie-cutter pitches.
3. Fix first things first: we start with the fixes the audit ranked highest, and show you what we did.
4. Grow Together: monthly strategy calls, plain-English reports, and steady improvements.

No long-term contracts. We show our work. Start with step one, link in bio.`,
    hashtags: '#HowWeWork #MarketingProcess #MarketingAgency #SmallBusinessGrowth #ClientExperience #SundayHarmony #SmallBusinessMarketing',
  },
  {
    id: 'packages',
    number: 9,
    title: 'A package for every stage',
    category: 'Packages',
    platform: 'Instagram + Facebook',
    format: 'Carousel · 5 slides · 1080×1350',
    designDirection: 'Slide 1: cream background, serif headline, four packages listed with gold bullets. Slides 2–5: one package per slide; name in serif, "from" price in gold Montserrat bold, 4–5 key inclusions. Marketing Partner slide inverted (black background) as the featured plan. Small footnote on the last slide: "Printing, hosting, ad spend, and video not included unless quoted."',
    caption: `Wherever your business is, there's a starting point:

${packageAdLine('Business Essentials', 'logo, colors, fonts, brand guidelines, business card, and social branding.')}

${packageAdLine('Business Launch', 'brand identity, a website up to 5 pages, Google Business Profile, and launch graphics.')}

${packageAdLine('Marketing Partner', 'monthly strategy, social posts and graphics, website updates, and Google upkeep.')}

${packageAdLine('Custom Solutions', 'e-commerce, print, apparel, vehicle wraps, ads, and more.')}

Not sure which fits? Your free audit will tell you. Link in bio.`,
    hashtags: '#MarketingPackages #BrandingPackage #WebsiteDesign #SmallBusinessMarketing #StartupBranding #SundayHarmony',
  },
  {
    id: 'why-sh',
    number: 10,
    title: 'We treat every client like our only client',
    category: 'Why Sunday Harmony',
    platform: 'Instagram + Facebook',
    format: 'Single image (founder photo) · 1080×1350',
    designDirection: 'Top half: a warm, natural photo of the founder at work (desk, laptop, or with a client at a local storefront). Swap the placeholder before posting. Bottom half: black panel, gold eyebrow, cream serif quote, and the tagline "Brand, strategy, and systems." in small caps. No numbers or stats. Caption can switch to first person if the founder posts it from a personal account.',
    caption: `Why Sunday Harmony?

Because running a business is enough work on its own. You shouldn't also have to be your own designer, web developer, and social media manager.

We speak plain English. We show our work. We start with a free audit and fix what matters most first. And we treat every client like our only client.

Sunday Harmony is a digital brand. We work with clients anywhere.

Ready to stop doing it all yourself? Say hello, link in bio.`,
    hashtags: '#WhySundayHarmony #MeetTheFounder #SmallBusinessOwner #SmallBusinessSupport #SundayHarmony #SmallBusinessMarketing',
  },
]

export interface PackageOption {
  tier: string
  scopeDescription: string
  startingPrice: string
  priceType: 'one-time' | 'monthly' | 'custom'
}

export function getPackageOptionsForAgreement(): PackageOption[] {
  return marketingPackages.map((pkg) => ({
    tier: pkg.tier,
    scopeDescription: pkg.features.filter(f => f.included).map(f => f.text).join('; '),
    startingPrice: pkg.priceLabel || (pkg.price ? `$${pkg.price.toLocaleString()}` : 'Custom'),
    priceType: pkg.priceSuffix === 'monthly' ? 'monthly' : pkg.priceSuffix === 'one-time' ? 'one-time' : 'custom',
  }))
}
