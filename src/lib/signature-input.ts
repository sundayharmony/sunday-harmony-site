export type SignatureInput = { signature: string; signatureType: 'typed' | 'drawn' }

const MAX_TYPED_CHARS = 200
const MAX_DRAWN_CHARS = 1_000_000 // ~750 KB PNG; the signing canvas produces far less
const DRAWN_PREFIX = 'data:image/png;base64,'

/** Validates the body of a document signature POST. Returns an error message or the clean input. */
export function parseSignatureInput(body: unknown): SignatureInput | { error: string } {
  const b = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>
  const type = b.signatureType
  const raw = b.signature
  if (typeof raw !== 'string' || !raw.trim()) return { error: 'Signature is required' }
  if (type === 'typed') {
    const signature = raw.trim()
    if (signature.length > MAX_TYPED_CHARS) return { error: 'Signature is too long' }
    return { signature, signatureType: 'typed' }
  }
  if (type === 'drawn') {
    if (!raw.startsWith(DRAWN_PREFIX) || raw.length <= DRAWN_PREFIX.length) return { error: 'Invalid drawn signature' }
    if (raw.length > MAX_DRAWN_CHARS) return { error: 'Signature image is too large' }
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(raw.slice(DRAWN_PREFIX.length))) return { error: 'Invalid drawn signature' }
    return { signature: raw, signatureType: 'drawn' }
  }
  return { error: 'Signature is required' }
}
