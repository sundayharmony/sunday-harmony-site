import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { letterLayout, stripHeaderIdentityBlocks } from '../dispute-letters/letter-layout'

// Fake test data only.
const OLD_HEADER = `November 24, 2026

JANE CONSUMER
123 Main St, Apt 4
Anytown, NJ 08000
Date of Birth: January 1, 1980
Social Security Number: 000-00-0000

TransUnion LLC
P.O. Box 2000

Dear Sir or Madam:

Consumer Identification
Full Name: Jane Consumer
Date of Birth: January 1, 1980
Social Security Number: 000-00-0000`

const texts = (layout: ReturnType<typeof letterLayout>) =>
  layout.blocks.map((block) => (block.kind === 'spacer' ? '' : block.text))

describe('letter header identity', () => {
  it('keeps DOB and SSN only under Consumer Identification', () => {
    const lines = texts(letterLayout(OLD_HEADER))
    const heading = lines.indexOf('Consumer Identification')
    assert.ok(heading > 0)
    assert.equal(lines.slice(0, heading).some((line) => /Date of Birth|Social Security/.test(line)), false)
    assert.ok(lines.slice(heading).some((line) => line.startsWith('Date of Birth:')))
    assert.ok(lines.slice(heading).some((line) => line.startsWith('Social Security Number:')))
    assert.ok(lines.includes('123 Main St, Apt 4'))
  })

  it('strips the header copy from a prebuilt API preview too', () => {
    const layout = {
      date: 'November 24, 2026',
      blocks: [
        { kind: 'line' as const, text: 'JANE CONSUMER', variant: 'name' as const },
        { kind: 'line' as const, text: 'Date of Birth: January 1, 1980', variant: 'body' as const },
        { kind: 'line' as const, text: 'Social Security Number: 000-00-0000', variant: 'body' as const },
        { kind: 'line' as const, text: 'Consumer Identification', variant: 'heading' as const },
        { kind: 'line' as const, text: 'Date of Birth: January 1, 1980', variant: 'body' as const },
      ],
    }
    const out = texts(stripHeaderIdentityBlocks(layout as never))
    assert.deepEqual(out, ['JANE CONSUMER', 'Consumer Identification', 'Date of Birth: January 1, 1980'])
  })

  it('leaves a letter without the heading untouched', () => {
    const text = 'JANE CONSUMER\nDate of Birth: January 1, 1980'
    assert.ok(texts(letterLayout(text)).includes('Date of Birth: January 1, 1980'))
  })
})
