import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { parseSignatureInput } from '../signature-input'

describe('parseSignatureInput', () => {
  it('accepts and trims a typed signature', () => {
    assert.deepEqual(parseSignatureInput({ signature: '  Ana Ruiz ', signatureType: 'typed' }), {
      signature: 'Ana Ruiz',
      signatureType: 'typed',
    })
  })

  it('accepts a PNG data URL for a drawn signature', () => {
    const sig = 'data:image/png;base64,iVBORw0KGgo='
    assert.deepEqual(parseSignatureInput({ signature: sig, signatureType: 'drawn' }), { signature: sig, signatureType: 'drawn' })
  })

  it('rejects missing, unknown-type, oversized and non-PNG signatures', () => {
    for (const body of [
      null,
      {},
      { signature: '', signatureType: 'typed' },
      { signature: 'Ana', signatureType: 'stamp' },
      { signature: 123, signatureType: 'typed' },
      { signature: 'x'.repeat(201), signatureType: 'typed' },
      { signature: 'javascript:alert(1)', signatureType: 'drawn' },
      { signature: 'data:image/svg+xml;base64,PHN2Zz4=', signatureType: 'drawn' },
      { signature: 'data:image/png;base64,<script>', signatureType: 'drawn' },
      { signature: 'data:image/png;base64,' + 'A'.repeat(1_000_000), signatureType: 'drawn' },
    ]) {
      assert.ok('error' in parseSignatureInput(body), JSON.stringify(body)?.slice(0, 60))
    }
  })
})
