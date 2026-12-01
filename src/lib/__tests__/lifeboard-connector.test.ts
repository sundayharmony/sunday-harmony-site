import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import { describe, it } from 'node:test'
import { NextRequest } from 'next/server'

process.env.LIFEBOARD_OAUTH_SECRET = 'test-secret-test-secret-test-secret-123456'

const ORIGIN = 'https://www.sundayharmony.com'
const req = (path: string, init: { method?: string; headers?: Record<string, string>; body?: string } = {}) =>
  new NextRequest(ORIGIN + path, {
    method: init.method || 'GET',
    headers: { host: 'www.sundayharmony.com', 'x-forwarded-proto': 'https', ...(init.headers || {}) },
    body: init.body,
  })
const form = { 'content-type': 'application/x-www-form-urlencoded' }

function pkcePair() {
  const verifier = 'v'.repeat(20) + randomUUID().replace(/-/g, '')
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') }
}

describe('Life Board connector', () => {
  it('allows only Claude redirect URIs', async () => {
    const { isAllowedRedirectUri } = await import('../lifeboard/oauth')
    assert.equal(isAllowedRedirectUri('https://claude.ai/api/mcp/auth_callback'), true)
    assert.equal(isAllowedRedirectUri('http://localhost:4000/callback'), true)
    assert.equal(isAllowedRedirectUri('https://evil.example/api/mcp/auth_callback'), false)
    assert.equal(isAllowedRedirectUri('http://localhost.evil.com/callback'), false)
  })

  it('rejects tampered, expired-type and wrong-audience tokens', async () => {
    const { issueAccess, issueRefresh, verifyTokenOfType } = await import('../lifeboard/oauth')
    const t = issueAccess(ORIGIN, 'admin-1')
    assert.equal(verifyTokenOfType(t, 'access', ORIGIN)?.sub, 'admin-1')
    assert.equal(verifyTokenOfType(t, 'refresh', ORIGIN), null)
    assert.equal(verifyTokenOfType(t, 'access', 'https://other.example'), null)
    assert.equal(verifyTokenOfType(t.slice(0, -2) + 'xx', 'access', ORIGIN), null)
    assert.equal(verifyTokenOfType(issueRefresh(ORIGIN, 'a'), 'access', ORIGIN), null)
  })

  it('tags credit and funding tasks', async () => {
    const { taskArea } = await import('../lifeboard/tools')
    assert.equal(taskArea('Send round 2 dispute letters'), 'credit_funding')
    assert.equal(taskArea('Funding review prep'), 'credit_funding')
    assert.equal(taskArea('Post IG carousel'), 'marketing_ops')
  })

  it('hides client names in credit tasks and skips low-score or uncontacted follow-ups', async () => {
    const { safeTaskTitle, isActionableFollowUp } = await import('../lifeboard/tools')
    assert.equal(safeTaskTitle('Print and mail dispute letters for Jane Doe').includes('Jane'), false)
    assert.equal(safeTaskTitle('Post IG carousel'), 'Post IG carousel')
    assert.equal(isActionableFollowUp('uncontacted', 90), false)
    assert.equal(isActionableFollowUp('emailed', 8), false)
    assert.equal(isActionableFollowUp('emailed', 72), true)
    assert.equal(isActionableFollowUp('contacted', null), true)
  })

  it('MCP endpoint asks for a token and points at discovery', async () => {
    const { POST } = await import('../../app/api/lifeboard/mcp/route')
    const res = await POST(req('/api/lifeboard/mcp', { method: 'POST', body: '{}' }))
    assert.equal(res.status, 401)
    assert.match(res.headers.get('www-authenticate') || '', /oauth-protected-resource\/api\/lifeboard\/mcp/)
  })

  it('code + PKCE gives a token that lists the three tools', async () => {
    const { issueCode } = await import('../lifeboard/oauth')
    const { POST: token } = await import('../../app/api/lifeboard/oauth/token/route')
    const { POST: mcp } = await import('../../app/api/lifeboard/mcp/route')
    const { verifier, challenge } = pkcePair()
    const ru = 'https://claude.ai/api/mcp/auth_callback'
    const code = issueCode(ORIGIN, 'admin-1', challenge, ru, 'lb_x')
    const bad = await token(req('/api/lifeboard/oauth/token', { method: 'POST', headers: form, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: ru, code_verifier: 'x'.repeat(50) }).toString() }))
    assert.equal(bad.status, 400)
    const good = await token(req('/api/lifeboard/oauth/token', { method: 'POST', headers: form, body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: ru, code_verifier: verifier }).toString() }))
    assert.equal(good.status, 200)
    const tok = await good.json()
    const list = await mcp(req('/api/lifeboard/mcp', { method: 'POST', headers: { authorization: `Bearer ${tok.access_token}` }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) }))
    const names = (await list.json()).result.tools.map((t: { name: string }) => t.name)
    assert.deepEqual(names, ['open_tasks', 'lead_activity', 'funding_pipeline', 'revenue', 'call_list'])
    const refreshed = await token(req('/api/lifeboard/oauth/token', { method: 'POST', headers: form, body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: tok.refresh_token }).toString() }))
    assert.equal(refreshed.status, 200)
  })

  it('consent POST blocks other sites and accepts a null Origin', async () => {
    const { isSameSiteOrigin } = await import('../lifeboard/oauth')
    assert.equal(isSameSiteOrigin('https://www.sundayharmony.com', ORIGIN), true)
    assert.equal(isSameSiteOrigin('null', ORIGIN), true)
    assert.equal(isSameSiteOrigin('https://evil.example', ORIGIN), false)
  })
})

it('call list shares a phone only from a public Google listing', async () => {
  const { publicPhone } = await import('../lifeboard/tools')
  assert.equal(publicPhone({ phone: '555-0100', google_place_id: 'ChIJ123' }), '555-0100')
  assert.equal(publicPhone({ phone: '555-0100', google_place_id: null }), null)
  assert.equal(publicPhone({ phone: null, google_place_id: 'ChIJ123' }), null)
})

it('revenue periods start Monday (week) or the 1st (month), Eastern', async () => {
  const { periodStart } = await import('../lifeboard/tools')
  assert.equal(periodStart('week', '2026-12-03'), '2026-11-30')
  assert.equal(periodStart('week', '2026-11-30'), '2026-11-30')
  assert.equal(periodStart('week', '2026-12-06'), '2026-11-30')
  assert.equal(periodStart('month', '2026-12-17'), '2026-12-01')
})
