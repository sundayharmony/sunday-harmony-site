/**
 * Life Board MCP connector (Streamable HTTP, stateless JSON). Read-only tools in src/lib/lifeboard/tools.ts.
 * Auth: OAuth access token from /api/lifeboard/oauth/* — add in Claude as https://<site>/api/lifeboard/mcp
 */
import { NextRequest, NextResponse } from 'next/server'
import { getOrigin, isLifeboardEnabled, protectedResourceMetadataUrl, verifyLifeboardBearer } from '@/lib/lifeboard/oauth'
import { LIFEBOARD_TOOLS } from '@/lib/lifeboard/tools'
import { rateLimitDurable } from '@/lib/rate-limit-durable'

export const dynamic = 'force-dynamic'

const VERSIONS = ['2025-11-25', '2025-06-18', '2025-03-26', '2024-11-05']
type RpcReq = { jsonrpc?: string; id?: string | number | null; method?: string; params?: Record<string, unknown> }
const ok = (id: RpcReq['id'], result: unknown) => ({ jsonrpc: '2.0', id: id ?? null, result })
const fail = (id: RpcReq['id'], code: number, message: string) => ({ jsonrpc: '2.0', id: id ?? null, error: { code, message } })

async function handle(msg: RpcReq) {
  const { id, method, params = {} } = msg
  if (method === 'initialize') {
    const asked = String(params.protocolVersion || '')
    return ok(id, {
      protocolVersion: VERSIONS.includes(asked) ? asked : VERSIONS[1],
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'sunday-harmony-lifeboard', title: 'Sunday Harmony Life Board', version: '1.0.0' },
      instructions: "Sunday Harmony data for MC's Life Board: open tasks, lead activity and the credit/funding pipeline (anonymised).",
    })
  }
  if (method === 'ping') return ok(id, {})
  if (method === 'tools/list') {
    return ok(id, {
      tools: LIFEBOARD_TOOLS.map((t) => ({
        name: t.name,
        title: t.title,
        description: t.description,
        inputSchema: t.inputSchema,
        annotations: { title: t.title, openWorldHint: false, ...t.annotations },
      })),
    })
  }
  if (method === 'tools/call') {
    const tool = LIFEBOARD_TOOLS.find((t) => t.name === params.name)
    if (!tool) return fail(id, -32602, `Unknown tool: ${String(params.name)}`)
    const args = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, unknown>
    try {
      const out = await tool.run(args)
      return ok(id, { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out })
    } catch (e) {
      return ok(id, { content: [{ type: 'text', text: e instanceof Error ? e.message : 'Tool failed' }], isError: true })
    }
  }
  return fail(id, -32601, `Method not found: ${String(method)}`)
}

export async function POST(req: NextRequest) {
  if (!isLifeboardEnabled()) return NextResponse.json({ error: 'not_configured' }, { status: 404 })
  const claims = verifyLifeboardBearer(req)
  if (!claims) {
    return NextResponse.json(
      { error: 'invalid_token' },
      {
        status: 401,
        headers: {
          'WWW-Authenticate': `Bearer resource_metadata="${protectedResourceMetadataUrl(getOrigin(req))}", scope="lifeboard"`,
        },
      }
    )
  }
  const rl = await rateLimitDurable(`lifeboard-mcp:${claims.sub}`, 120, 60_000)
  if (!rl.allowed) return NextResponse.json(fail(null, -32000, 'Rate limited'), { status: 429 })

  let body: unknown
  try {
    body = await req.json()
  } catch {
    return NextResponse.json(fail(null, -32700, 'Parse error'), { status: 400 })
  }
  const msgs = (Array.isArray(body) ? body : [body]) as RpcReq[]
  const replies = []
  for (const m of msgs.slice(0, 20)) {
    if (!m || typeof m !== 'object' || typeof m.method !== 'string') {
      replies.push(fail(null, -32600, 'Invalid request'))
      continue
    }
    if (m.id === undefined || m.id === null) continue
    replies.push(await handle(m))
  }
  if (!replies.length) return new NextResponse(null, { status: 202 })
  return NextResponse.json(Array.isArray(body) ? replies : replies[0])
}

export async function GET() {
  return new NextResponse(null, { status: 405, headers: { Allow: 'POST' } })
}
