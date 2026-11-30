/**
 * OAuth authorize + consent page for the Life Board connector.
 * Only a signed-in admin with MFA (requireAdminSession rules) can approve.
 * Approval returns a small page that forwards to Claude: the site CSP's form-action 'self'
 * would block a form POST redirecting to claude.ai.
 */
import { NextRequest, NextResponse } from 'next/server'
import { getServerSession } from 'next-auth'
import { authOptions } from '@/lib/auth'
import { resolveAdminAccess } from '@/lib/stripe-admin-auth'
import {
  getOrigin,
  isAllowedRedirectUri,
  isLifeboardEnabled,
  isSameSiteOrigin,
  issueCode,
  issueConsent,
  verifyTokenOfType,
} from '@/lib/lifeboard/oauth'

export const dynamic = 'force-dynamic'

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] as string)

function page(title: string, body: string, status = 200, refreshTo?: string) {
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title>${refreshTo ? `<meta http-equiv="refresh" content="0;url=${esc(refreshTo)}">` : ''}
<style>body{margin:0;font:16px/1.55 Montserrat,system-ui,sans-serif;background:#fbf7f0;color:#1b1a17;display:grid;place-items:center;min-height:100vh;padding:20px}
main{max-width:470px;background:#fffdf8;border:1px solid #e6dbc6;border-radius:24px;padding:28px}h1{font:600 24px/1.15 Fraunces,Georgia,serif;margin:0 0 12px}
ul{padding-left:20px}a,button{display:inline-block;min-height:46px;padding:12px 22px;border-radius:999px;font:600 15px Montserrat,system-ui,sans-serif;text-decoration:none;cursor:pointer;border:1px solid #1b1a17}
.pri{background:#1b1a17;color:#fbf7f0}.sec{background:transparent;color:#1b1a17}.row{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}p.s{color:#6b6458;font-size:14px}</style></head>
<body><main>${body}</main></body></html>`
  return new NextResponse(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin' },
  })
}

async function adminSub(): Promise<string | null> {
  const session = await getServerSession(authOptions)
  if (!resolveAdminAccess(session).ok || !session?.user?.mfaVerified) return null
  return session.user.id || null
}

export async function GET(req: NextRequest) {
  if (!isLifeboardEnabled()) return page('Not available', '<h1>Life Board connector is not set up</h1>', 404)
  const q = req.nextUrl.searchParams
  const redirectUri = q.get('redirect_uri') || ''
  const clientId = q.get('client_id') || ''
  const challenge = q.get('code_challenge') || ''
  const state = q.get('state') || ''
  if (!isAllowedRedirectUri(redirectUri) || !clientId) {
    return page('Invalid request', "<h1>This sign-in link isn't valid</h1><p>Start again from Claude's connector settings.</p>", 400)
  }
  if (q.get('response_type') !== 'code' || q.get('code_challenge_method') !== 'S256' || !/^[A-Za-z0-9_-]{43,128}$/.test(challenge)) {
    const back = new URL(redirectUri)
    back.searchParams.set('error', 'invalid_request')
    if (state) back.searchParams.set('state', state)
    return NextResponse.redirect(back, 303)
  }
  const sub = await adminSub()
  const self = req.nextUrl.pathname + req.nextUrl.search
  if (!sub) {
    return page(
      'Sign in to Sunday Harmony',
      `<h1>Connect Claude to Sunday Harmony Life Board</h1><p>Sign in to your Sunday Harmony admin account (with your security code) first.</p>
<div class="row"><a class="pri" href="/login" target="_blank" rel="noopener">Sign in (opens a new tab)</a><a class="sec" href="${esc(self)}">I'm signed in, continue</a></div>
<p class="s">After signing in, come back to this tab and press Continue.</p>`
    )
  }
  const consent = issueConsent(getOrigin(req), sub, challenge, redirectUri, clientId, state)
  return page(
    'Allow Life Board access',
    `<h1>Allow Claude Life Board to read Sunday Harmony?</h1><p>It will be able to read:</p>
<ul><li>Open tasks and their due dates</li><li>Lead activity: emails sent, leads contacted, follow-ups due (business names only)</li><li>Credit and funding application counts (no names or client data)</li></ul>
<p class="s">It can't change anything, and never sees contact details, credit files or client documents. Sends you back to ${esc(new URL(redirectUri).host)}.</p>
<form method="post" action="/api/lifeboard/oauth/authorize"><input type="hidden" name="consent" value="${esc(consent)}">
<div class="row"><button class="pri" name="decision" value="allow">Allow</button><button class="sec" name="decision" value="deny">Deny</button></div></form>`
  )
}

export async function POST(req: NextRequest) {
  if (!isLifeboardEnabled()) return page('Not available', '<h1>Not set up</h1>', 404)
  const origin = getOrigin(req)
  if (!isSameSiteOrigin(req.headers.get('origin'), origin)) return page('Blocked', '<h1>Request blocked</h1>', 403)
  const form = new URLSearchParams(await req.text())
  const consent = verifyTokenOfType(form.get('consent') || '', 'consent', origin)
  if (!consent || !consent.ru || !consent.cc || !isAllowedRedirectUri(consent.ru)) {
    return page('Expired', "<h1>This approval expired</h1><p>Start again from Claude's connector settings.</p>", 400)
  }
  const sub = await adminSub()
  if (!sub || sub !== consent.sub) {
    return page('Sign in again', '<h1>Your Sunday Harmony session ended</h1><p>Sign in and start again from Claude.</p>', 401)
  }
  const back = new URL(consent.ru)
  if (consent.st) back.searchParams.set('state', consent.st)
  back.searchParams.set('iss', origin)
  if (form.get('decision') === 'allow') back.searchParams.set('code', issueCode(origin, sub, consent.cc, consent.ru, consent.cid || ''))
  else back.searchParams.set('error', 'access_denied')
  const url = back.toString()
  return page('Returning to Claude', `<h1>Done</h1><p>Returning you to Claude…</p><div class="row"><a class="pri" href="${esc(url)}">Continue to Claude</a></div>`, 200, url)
}
