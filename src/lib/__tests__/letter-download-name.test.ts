import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { letterLayout, stripHeaderIdentityBlocks } from '../dispute-letters/letter-layout'
import { letterPdfDownloadName } from '../dispute-letters/letter-zip'
import { buildLetterZipFiles } from '../dispute-letters/letter-identity-attachments'

describe('letter download name and bureau recipient', () => {
  it('names the PDF client, date, bureau', () => {
    assert.equal(
      letterPdfDownloadName('Jane Doe - Experian - 11-29-2026 RD 1 letter'),
      'Jane Doe - 2026-11-29 - Experian - Dispute Letter.pdf'
    )
    assert.equal(
      letterPdfDownloadName('Jamal George - Capital One: Card - 12-3-2026 RD 2 letter'),
      'Jamal George - 2026-12-03 - Capital One Card - Dispute Letter.pdf'
    )
    assert.equal(letterPdfDownloadName(''), 'Dispute Letter.pdf')
    assert.equal(letterPdfDownloadName('Midland — 3 item(s)'), 'Midland — 3 item(s) - Dispute Letter.pdf')
  })

  it('keeps ZIP letter names unique when one bureau has several letters', () => {
    const files = buildLetterZipFiles([
      { title: 'Jane Doe - Experian - 11-29-2026 RD 1 letter', data: new Uint8Array() },
      { title: 'Jane Doe - Experian - 11-29-2026 RD 1 letter', data: new Uint8Array() },
      { title: 'Jane Doe - Equifax - 11-29-2026 RD 1 letter', data: new Uint8Array() },
    ])
    assert.deepEqual(
      files.map((f) => f.name),
      [
        'Jane Doe - 2026-11-29 - Experian - Dispute Letter.pdf',
        'Jane Doe - 2026-11-29 - Experian - Dispute Letter (2).pdf',
        'Jane Doe - 2026-11-29 - Equifax - Dispute Letter.pdf',
      ]
    )
  })

  it('styles a one-word bureau recipient like the others', () => {
    const text = 'November 30, 2026\n\nJANE DOE\n1 Elm Rd\nSpringfield, IL 62701\n\nExperian\nP.O. Box 4500\nAllen, TX 75013\n\nRe: Dispute\n'
    const block = letterLayout(text).blocks.find((b) => b.kind === 'line' && b.text === 'Experian')
    assert.equal(block?.kind === 'line' && block.variant, 'heading')
    const saved = stripHeaderIdentityBlocks({
      date: '',
      blocks: [{ kind: 'line', text: 'Experian', variant: 'tight' }],
    })
    assert.equal(saved.blocks[0].kind === 'line' && saved.blocks[0].variant, 'heading')
  })
})
