/** OAuth token endpoint for the Life Board connector (authorization_code + PKCE, refresh_token). */
import { NextRequest, NextResponse } from 'next/server'
import { ACCESS_TTL_SECONDS, getOrigin, isLifeboardEnabled, issueAccess, issueRefresh, pkceMatches, verifyTokenOfType } from '@/lib/lifeboard/oauth'
import { getClientIp } from '@/lib/rate-limit'
import { rateLimitDurable } from '@/lib/rate-limit-durable'

const err = (error: string, status = 400, description?: string) =>
  NextResponse.json({ error, ...(description ? { error_description: description } : {}) }, { status, headers: { 'Cache-Control': 'no-store' } })

export async function POST(req: NextRequest) {
  if (!isLifeboardEnabled()) return err('server_error', 404, 'not configured')
  if (!(await rateLimitDurable(`lifeboard-token:${getClientIp(req)}`, 30, 60_000)).allowed) return err('slow_down', 429)

  let form: URLSearchParams
  try {
    form = (req.headers.get('content-type') || '').includes('application/json')
      ? new URLSearchParams(Object.entries((await req.json()) as Record<string, string>))
      : new URLSearchParams(await req.text())
  } catch {
    return err('invalid_request')
  }
  const origin = getOrigin(req)
  let sub: string
  if (form.get('grant_type') === 'authorization_code') {
    const code = verifyTokenOfType(form.get('code') || '', 'code', origin)
    if (!code || !code.cc || !code.ru) return err('invalid_grant', 400, 'code invalid or expired')
    if (form.get('redirect_uri') && form.get('redirect_uri') !== code.ru) return err('invalid_grant', 400, 'redirect_uri mismatch')
    if (form.get('client_id') && code.cid && form.get('client_id') !== code.cid) return err('invalid_grant', 400, 'client mismatch')
    if (!pkceMatches(form.get('code_verifier') || '', code.cc)) return err('invalid_grant', 400, 'PKCE check failed')
    sub = code.sub
  } else if (form.get('grant_type') === 'refresh_token') {
    const rt = verifyTokenOfType(form.get('refresh_token') || '', 'refresh', origin)
    if (!rt) return err('invalid_grant', 400, 'refresh token invalid or expired')
    sub = rt.sub
  } else {
    return err('unsupported_grant_type')
  }
  return NextResponse.json(
    { access_token: issueAccess(origin, sub), token_type: 'Bearer', expires_in: ACCESS_TTL_SECONDS, refresh_token: issueRefresh(origin, sub), scope: 'lifeboard' },
    { headers: { 'Cache-Control': 'no-store', Pragma: 'no-cache' } }
  )
}
