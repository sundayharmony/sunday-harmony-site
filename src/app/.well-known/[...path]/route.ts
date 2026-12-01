/** OAuth discovery for the Life Board connector (protected resource + authorization server metadata). */
import { NextRequest, NextResponse } from 'next/server'
import { authorizationServerMetadata, getOrigin, isLifeboardEnabled, protectedResourceMetadata } from '@/lib/lifeboard/oauth'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
  const { path } = await ctx.params
  if (!isLifeboardEnabled()) return new NextResponse(null, { status: 404 })
  const origin = getOrigin(req)
  const headers = { 'Cache-Control': 'public, max-age=300', 'Access-Control-Allow-Origin': '*' }
  if (path?.[0] === 'oauth-protected-resource') return NextResponse.json(protectedResourceMetadata(origin), { headers })
  if (path?.[0] === 'oauth-authorization-server' || path?.[0] === 'openid-configuration') {
    return NextResponse.json(authorizationServerMetadata(origin), { headers })
  }
  return new NextResponse(null, { status: 404 })
}
