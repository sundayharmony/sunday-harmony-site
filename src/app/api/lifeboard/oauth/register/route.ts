/** Dynamic Client Registration for the Life Board connector (stateless; redirect URIs allowlisted). */
import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'node:crypto'
import { isAllowedRedirectUri, isLifeboardEnabled } from '@/lib/lifeboard/oauth'

export async function POST(req: NextRequest) {
  if (!isLifeboardEnabled()) return NextResponse.json({ error: 'not_configured' }, { status: 404 })
  let body: Record<string, unknown> = {}
  try {
    body = (await req.json()) as Record<string, unknown>
  } catch {
    return NextResponse.json({ error: 'invalid_client_metadata' }, { status: 400 })
  }
  const uris = Array.isArray(body.redirect_uris) ? body.redirect_uris.map(String) : []
  if (!uris.length || !uris.every((u) => isAllowedRedirectUri(u))) {
    return NextResponse.json({ error: 'invalid_redirect_uri', error_description: "Only Claude's callback URLs are allowed." }, { status: 400 })
  }
  return NextResponse.json(
    {
      client_id: 'lb_' + randomUUID(),
      client_id_issued_at: Math.floor(Date.now() / 1000),
      client_name: typeof body.client_name === 'string' ? body.client_name.slice(0, 100) : 'Claude',
      redirect_uris: uris,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    },
    { status: 201 }
  )
}
