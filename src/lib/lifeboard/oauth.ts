/**
 * Life Board connector — OAuth 2.1 helpers (stateless HS256 tokens signed with LIFEBOARD_OAUTH_SECRET).
 *
 * Claude (claude.ai custom connector) signs in with authorization code + PKCE (S256).
 * Only an admin who is signed in to this site (with MFA) can approve the connection.
 * Rotate LIFEBOARD_OAUTH_SECRET in Vercel to revoke every Life Board connection.
 */
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import type { NextRequest } from 'next/server'

export const LIFEBOARD_MCP_PATH = '/api/lifeboard/mcp'
export const ACCESS_TTL_SECONDS = 60 * 60
const REFRESH_TTL_SECONDS = 30 * 24 * 60 * 60
const CODE_TTL_SECONDS = 120
const CONSENT_TTL_SECONDS = 600

const HOSTED_REDIRECTS = new Set([
  'https://claude.ai/api/mcp/auth_callback',
  'https://claude.com/api/mcp/auth_callback',
])

/** Claude's hosted callbacks, plus Claude Code's loopback callback on any port. */
export function isAllowedRedirectUri(raw: string | null | undefined): boolean {
  if (!raw) return false
  if (HOSTED_REDIRECTS.has(raw)) return true
  try {
    const u = new URL(raw)
    return (
      u.protocol === 'http:' &&
      (u.hostname === 'localhost' || u.hostname === '127.0.0.1') &&
      u.pathname === '/callback' &&
      !u.username &&
      !u.password
    )
  } catch {
    return false
  }
}

export function isLifeboardEnabled(): boolean {
  const s = process.env.LIFEBOARD_OAUTH_SECRET
  return Boolean(s && s.length >= 32)
}

function secret(): string {
  const s = process.env.LIFEBOARD_OAUTH_SECRET
  if (!s || s.length < 32) throw new Error('LIFEBOARD_OAUTH_SECRET must be set (32+ characters).')
  return s
}

export function getOrigin(req: NextRequest): string {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || req.nextUrl.host
  const proto = req.headers.get('x-forwarded-proto') || req.nextUrl.protocol.replace(':', '') || 'https'
  return `${proto}://${host}`
}

export const resourceUrl = (origin: string) => `${origin}${LIFEBOARD_MCP_PATH}`
export const protectedResourceMetadataUrl = (origin: string) =>
  `${origin}/.well-known/oauth-protected-resource${LIFEBOARD_MCP_PATH}`

export function protectedResourceMetadata(origin: string) {
  return {
    resource: resourceUrl(origin),
    authorization_servers: [origin],
    scopes_supported: ['lifeboard'],
    bearer_methods_supported: ['header'],
    resource_name: 'Sunday Harmony Life Board',
  }
}

export function authorizationServerMetadata(origin: string) {
  return {
    issuer: origin,
    authorization_endpoint: `${origin}/api/lifeboard/oauth/authorize`,
    token_endpoint: `${origin}/api/lifeboard/oauth/token`,
    registration_endpoint: `${origin}/api/lifeboard/oauth/register`,
    response_types_supported: ['code'],
    grant_types_supported: ['authorization_code', 'refresh_token'],
    code_challenge_methods_supported: ['S256'],
    token_endpoint_auth_methods_supported: ['none'],
    client_id_metadata_document_supported: true,
    scopes_supported: ['lifeboard'],
  }
}

type TokenKind = 'code' | 'access' | 'refresh' | 'consent'
export interface LifeboardClaims {
  typ: TokenKind
  sub: string
  iss: string
  aud: string
  iat: number
  exp: number
  jti: string
  cc?: string
  ru?: string
  cid?: string
  st?: string
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString('base64url')

export function signToken(
  claims: Pick<LifeboardClaims, 'typ' | 'sub'> & Partial<Pick<LifeboardClaims, 'cc' | 'ru' | 'cid' | 'st'>>,
  origin: string,
  ttlSeconds: number
): string {
  const now = Math.floor(Date.now() / 1000)
  const body: LifeboardClaims = {
    ...claims,
    iss: origin,
    aud: claims.typ === 'access' ? resourceUrl(origin) : origin,
    iat: now,
    exp: now + ttlSeconds,
    jti: randomUUID(),
  }
  const head = b64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }))
  const payload = b64url(JSON.stringify(body))
  const sig = b64url(createHmac('sha256', secret()).update(`${head}.${payload}`).digest())
  return `${head}.${payload}.${sig}`
}

export function verifyTokenOfType(token: string, typ: TokenKind, origin: string): LifeboardClaims | null {
  try {
    const [head, payload, sig] = token.split('.')
    if (!head || !payload || !sig) return null
    const expected = createHmac('sha256', secret()).update(`${head}.${payload}`).digest()
    const given = Buffer.from(sig, 'base64url')
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null
    if (JSON.parse(Buffer.from(head, 'base64url').toString()).alg !== 'HS256') return null
    const c = JSON.parse(Buffer.from(payload, 'base64url').toString()) as LifeboardClaims
    const aud = typ === 'access' ? resourceUrl(origin) : origin
    if (c.typ !== typ || c.iss !== origin || c.aud !== aud || !c.sub) return null
    if (typeof c.exp !== 'number' || c.exp < Math.floor(Date.now() / 1000)) return null
    return c
  } catch {
    return null
  }
}

export const issueCode = (o: string, sub: string, cc: string, ru: string, cid: string) =>
  signToken({ typ: 'code', sub, cc, ru, cid }, o, CODE_TTL_SECONDS)
export const issueAccess = (o: string, sub: string) => signToken({ typ: 'access', sub }, o, ACCESS_TTL_SECONDS)
export const issueRefresh = (o: string, sub: string) => signToken({ typ: 'refresh', sub }, o, REFRESH_TTL_SECONDS)
export const issueConsent = (o: string, sub: string, cc: string, ru: string, cid: string, st: string) =>
  signToken({ typ: 'consent', sub, cc, ru, cid, st }, o, CONSENT_TTL_SECONDS)

export function pkceMatches(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false
  return createHash('sha256').update(verifier).digest('base64url') === challenge
}

/** Same site, or no / "null" Origin (the session cookie and signed consent token gate the approval). */
export function isSameSiteOrigin(from: string | null, origin: string): boolean {
  if (!from || from === 'null') return true
  try {
    return new URL(from).hostname === new URL(origin).hostname
  } catch {
    return false
  }
}

export function verifyLifeboardBearer(req: NextRequest): LifeboardClaims | null {
  if (!isLifeboardEnabled()) return null
  const h = req.headers.get('authorization')
  if (!h || !h.startsWith('Bearer ')) return null
  return verifyTokenOfType(h.slice(7).trim(), 'access', getOrigin(req))
}
