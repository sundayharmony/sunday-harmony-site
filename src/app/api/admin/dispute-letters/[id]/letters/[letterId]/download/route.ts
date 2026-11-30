import { NextRequest, NextResponse } from 'next/server'
import { requireCreditFundingStaffSession } from '@/lib/stripe-admin-auth'
import { buildAndStoreLetterPdf, sessionEnclosureSignature } from '@/lib/dispute-letters/letter-package-zip'
import { readStoredLetterDocxForSession } from '@/lib/dispute-letters/letter-docx-store'
import { isPdfBytes, letterPdfDownloadName } from '@/lib/dispute-letters/letter-zip'
import { getSupabase } from '@/lib/supabase'
import { requireDisputeSessionAccess } from '@/lib/dispute-letters/session-auth'
import { recordLetterPackageDownload } from '@/lib/dispute-letters/dispute-lifecycle-db'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
/** Stored letter PDF, or one letter built from the saved text and identity documents. */
export const maxDuration = 60

type Params = { params: Promise<{ id: string; letterId: string }> }

export async function GET(request: NextRequest, { params }: Params) {
  const session = await requireCreditFundingStaffSession()
  if (session instanceof NextResponse) return session

  const { id, letterId } = await params
  const access = await requireDisputeSessionAccess(id, session)
  if (!access.ok) return access.response

  const format = request.nextUrl.searchParams.get('format') || 'pdf'
  if (format !== 'pdf') {
    return NextResponse.json({ error: 'PDF is the only letter download' }, { status: 400 })
  }

  try {
    // A stored PDF counts only if it holds the client's current ID documents.
    const stored = await readStoredLetterDocxForSession(id, letterId, await sessionEnclosureSignature(id))
    const data = stored && isPdfBytes(stored) ? stored : await buildAndStoreLetterPdf(id, letterId)
    if (!data || !isPdfBytes(data)) {
      return NextResponse.json({ error: 'PDF is not ready yet' }, { status: 409 })
    }
    // Counts toward "Ready to Send" (it used to count only ZIP downloads). Never marks Sent.
    await recordLetterPackageDownload(id).catch(() => null)
    return new Response(new Uint8Array(data), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': contentDisposition(await downloadName(id, letterId)),
      },
    })
  } catch (err) {
    console.error('letter download error:', err)
    return NextResponse.json({ error: 'PDF is not ready yet' }, { status: 409 })
  }
}

async function downloadName(sessionId: string, letterId: string): Promise<string> {
  const { data } = await getSupabase()
    .from('dispute_letters')
    .select('title')
    .eq('id', letterId)
    .eq('session_id', sessionId)
    .maybeSingle()
  return letterPdfDownloadName((data?.title as string | null) || '')
}

/** ASCII fallback plus the UTF-8 name, so accented client names survive. */
function contentDisposition(name: string): string {
  const ascii = name.replace(/[^\x20-\x7E]/g, '_').replace(/"/g, '')
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`
}

