const path = require('path')

const SUPABASE_HOST = 'https://*.supabase.co'
// Cloudflare Turnstile widget script and challenge iframe on public lead forms.
const TURNSTILE_HOST = 'https://challenges.cloudflare.com'

// Google Ads tag (gtag.js) and its conversion pings, per Google's CSP guide
// (developers.google.com/tag-platform/security/guides/csp, Google Ads section).
const GOOGLE_ADS_SCRIPT_HOSTS =
  'https://www.googletagmanager.com https://www.googleadservices.com https://www.google.com https://googleads.g.doubleclick.net'
const GOOGLE_ADS_PING_HOSTS =
  'https://www.googletagmanager.com https://www.googleadservices.com https://googleads.g.doubleclick.net https://pagead2.googlesyndication.com https://www.google.com'
// GA4 stream G-L9Q1N1JVH3 rides the same Google tag; its hits go to google-analytics.com
// (same guide, Google Analytics section).
const GOOGLE_ANALYTICS_HOSTS =
  'https://www.google-analytics.com https://region1.google-analytics.com https://analytics.google.com https://region1.analytics.google.com'
const GOOGLE_ADS_CONNECT_HOSTS = `${GOOGLE_ADS_PING_HOSTS} https://ad.doubleclick.net ${GOOGLE_ANALYTICS_HOSTS}`
const GOOGLE_ADS_FRAME_HOSTS = 'https://www.googletagmanager.com https://td.doubleclick.net'

function buildContentSecurityPolicy() {
  const scriptSources = [
    "'self'",
    "'unsafe-inline'",
    // Browser OCR for screenshot credit reports runs Tesseract as WebAssembly.
    "'wasm-unsafe-eval'",
    ...(process.env.NODE_ENV === 'development' ? ["'unsafe-eval'"] : []),
    'https://va.vercel-scripts.com',
    'https://js.stripe.com',
    'https://vercel.live',
    GOOGLE_ADS_SCRIPT_HOSTS,
    TURNSTILE_HOST,
  ]

  return [
    "default-src 'self'",
    `script-src ${scriptSources.join(' ')}`,
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com",
    `img-src 'self' data: blob: ${SUPABASE_HOST} https://*.stripe.com ${GOOGLE_ADS_PING_HOSTS} ${GOOGLE_ANALYTICS_HOSTS}`,
    `connect-src 'self' ${SUPABASE_HOST} https://va.vercel-scripts.com https://vitals.vercel-insights.com https://api.stripe.com https://*.stripe.com https://vercel.live ${GOOGLE_ADS_CONNECT_HOSTS}`,
    `frame-src ${SUPABASE_HOST} ${TURNSTILE_HOST} https://js.stripe.com https://hooks.stripe.com https://*.stripe.com ${GOOGLE_ADS_FRAME_HOSTS}`,
    "worker-src 'self' blob:",
    "object-src 'none'",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    'upgrade-insecure-requests',
    'report-uri /api/csp-report',
  ].join('; ')
}

const csp = buildContentSecurityPolicy()

/** @type {import('next').NextConfig} */
const OUTREACH_PRESENTATION_PDF = ['./public/sales-materials/company-presentation.pdf']

const nextConfig = {
  outputFileTracingRoot: path.join(__dirname),
  outputFileTracingIncludes: {
    '/api/admin/outreach': OUTREACH_PRESENTATION_PDF,
    '/api/internal/outreach-dispatch': OUTREACH_PRESENTATION_PDF,
    '/audit/[token]/pdf': ['./src/assets/fonts/*.woff', './public/logo-white.png'],
    // Credit progress report PDF: brand fonts + white logo (src/lib/credit-repair-progress-pdf.ts).
    '/api/admin/dispute-letters/[id]/progress/pdf': ['./src/assets/fonts/*.woff', './public/logo-white.png'],
    '/api/admin/credit-funding/[id]/send-progress-pdf': ['./src/assets/fonts/*.woff', './public/logo-white.png'],
    // Staff ops playbooks PDF reads the markdown at request time (src/lib/ops-playbooks-pdf.ts).
    '/api/admin/ops-playbooks/pdf': ['./services/dispute-letters-api/knowledge/ops/*.md', './src/assets/fonts/*.woff', './public/logo-white.png'],
  },
  serverExternalPackages: [
    'pdfkit',
    'fontkit',
  ],
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-XSS-Protection', value: '0' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=(), interest-cohort=()' },
          { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains; preload' },
          { key: 'Content-Security-Policy', value: csp },
        ],
      },
    ]
  },
  poweredByHeader: false,
  async redirects() {
    return [
      {
        source: '/service',
        destination: '/services',
        permanent: true,
      },
      {
        source: '/credit-funding-application',
        destination: '/credit',
        permanent: true,
      },
      {
        source: '/credit-funding',
        destination: '/credit',
        permanent: true,
      },
      {
        source: '/credit-funding/privacy',
        destination: '/credit/privacy',
        permanent: true,
      },
      {
        source: '/fundingapp',
        destination: '/funding',
        permanent: true,
      },
      {
        source: '/case-studies',
        destination: '/',
        permanent: true,
      },
      {
        source: '/case-studies/:path*',
        destination: '/',
        permanent: true,
      },
      {
        source: '/admin/case-studies',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/revenue',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/revenue/:path*',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/ads',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/ads/:path*',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/competitors',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/competitors/:path*',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/discovery',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/discovery/:path*',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/files',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/files/:path*',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/team-messages',
        destination: '/admin/credit-funding',
        permanent: true,
      },
      {
        source: '/admin/team-messages/:path*',
        destination: '/admin/credit-funding',
        permanent: true,
      },
      {
        source: '/admin/leads',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/leads/:path*',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/crm',
        destination: '/admin/people',
        permanent: true,
      },
      {
        source: '/admin/crm/:path*',
        destination: '/admin/people',
        permanent: true,
      },
      {
        source: '/admin/billing',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/billing/:path*',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/tasks',
        destination: '/admin/people',
        permanent: true,
      },
      {
        source: '/admin/tasks/:path*',
        destination: '/admin/people',
        permanent: true,
      },
      {
        source: '/api/case-studies',
        destination: '/',
        permanent: true,
      },
      {
        source: '/api/case-studies/:path*',
        destination: '/',
        permanent: true,
      },
      {
        source: '/api/admin/case-studies',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/api/admin/case-studies/:path*',
        destination: '/admin',
        permanent: true,
      },
      {
        source: '/admin/approvals',
        destination: '/admin/clients',
        permanent: true,
      },
      {
        source: '/admin/approvals/:path*',
        destination: '/admin/clients',
        permanent: true,
      },
      {
        source: '/dashboard/approvals',
        destination: '/dashboard',
        permanent: true,
      },
      {
        source: '/dashboard/approvals/:path*',
        destination: '/dashboard',
        permanent: true,
      },
      {
        source: '/api/admin/approvals',
        destination: '/admin/clients',
        permanent: true,
      },
      {
        source: '/api/admin/approvals/:path*',
        destination: '/admin/clients',
        permanent: true,
      },
      {
        source: '/api/dashboard/approvals',
        destination: '/dashboard',
        permanent: true,
      },
      {
        source: '/api/dashboard/approvals/:path*',
        destination: '/dashboard',
        permanent: true,
      },
    ]
  },
}

module.exports = nextConfig
