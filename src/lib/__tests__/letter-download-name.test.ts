import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { letterLayout, stripHeaderIdentityBlocks } from '../dispute-letters/letter-layout'
import { letterPdfDownloadName } from '../dispute-letters/letter-zip'

describe('letter download name and bureau recipient', () => {
  it('names the PDF client, date, bureau', () => {
    assert.equal(letterPdfDownloadName('Jane Doe - Experian - 11-29-2026 RD 1 letter'), 'Jane Doe - 11-29-2026 - Experian.pdf')
    assert.equal(letterPdfDownloadName(''), 'Dispute letter.pdf')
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
