import type { LetterPreviewBlock, LetterPreviewLayout, LetterPreviewVariant } from '@/lib/dispute-letters/types'

const SECTION_HEADINGS = new Set([
  'Consumer Identification',
  'Disputed Tradelines',
  'Statutory Reinvestigation Requirements',
  'Requested Outcome',
  'Enclosures',
  'CONSUMER INFORMATION',
  'DISPUTED ITEMS',
  'STATUTORY REINVESTIGATION REQUIREMENTS',
  'REQUESTED OUTCOME',
  'ENCLOSURES',
])

const BULLET_RE = /^(?:●|•|▪|◦|[-*+])\s+/
const FIELD_LABEL_RE =
  /^(Full Name|Date of Birth|Social Security Number|SSN|Current Address|Additional Addresses on File|Account Number|Reported Status|Reported Balance|Basis of Dispute)\s*:/i
const DATE_LINE_RE =
  /^(January|February|March|April|May|June|July|August|September|October|November|December)\s+\d{1,2},\s+\d{4}\s*$/

export function replaceLetterSentenceDashes(text: string): string {
  return text.split(/(?<=\n)/).map(replaceLetterSentenceDashesLine).join('')
}

function replaceLetterSentenceDashesLine(line: string): string {
  const preferComma = line.trimStart().toLowerCase().startsWith('re:')
  const punct = (following: string) => (preferComma || !/^[A-Z]/.test(following) ? ', ' : '. ')
  const isCitationRange = (before: string, after: string) => /\d/.test(before) && /\d/.test(after)
  let next = line.replace(/[ \t]*[—–][ \t]*([A-Za-z])/g, (_full, following: string) => `${punct(following)}${following}`)
  next = next.replace(/[ \t]+-[ \t]+([A-Za-z])/g, (_full, following: string) => `${punct(following)}${following}`)
  next = next.replace(/(\S{1,40})[—–](\S{1,80})/g, (full, left: string, right: string) => {
    if (isCitationRange(left.slice(-16), right.slice(0, 16))) return full
    return `${left}${punct(right)}${right}`
  })
  next = next.replace(/[ \t]*[—–][ \t]*/g, (full, offset: number, str: string) => {
    const before = str.slice(Math.max(0, offset - 16), offset)
    const after = str.slice(offset + full.length, offset + full.length + 16)
    if (isCitationRange(before, after)) return full
    return ', '
  })
  return next.replace(/[^\S\n]{2,}/g, ' ')
}

const IDENTITY_HEADING_RE = /^\s*(?:\*\*)?(Consumer Identification|CONSUMER INFORMATION)(?:\*\*)?\s*:?\s*$/
const HEADER_IDENTITY_RE = /^\s*(?:\*\*)?(Date of Birth|DOB|Social Security Number|SSN)\b[^:\n]{0,20}:/i

/**
 * Date of birth and SSN belong only under Consumer Identification. Drop any copy of them
 * above that heading (older letters printed them under the name and address).
 */
export function stripHeaderIdentityLines(lines: string[]): string[] {
  const heading = lines.findIndex((line) => IDENTITY_HEADING_RE.test(line))
  if (heading <= 0) return lines
  return [...lines.slice(0, heading).filter((line) => !HEADER_IDENTITY_RE.test(line)), ...lines.slice(heading)]
}

/** Same rule for a prebuilt preview layout (e.g. one returned by the letters API). */
export function stripHeaderIdentityBlocks(layout: LetterPreviewLayout): LetterPreviewLayout {
  const text = (block: LetterPreviewBlock) => (block.kind === 'spacer' ? '' : block.text)
  // Older saved layouts styled a one-word bureau recipient ("Experian") as an address line.
  const blocks = layout.blocks.map((block) =>
    block.kind === 'line' && block.variant !== 'heading' && BUREAU_RECIPIENT_RE.test(block.text.trim())
      ? { ...block, variant: 'heading' as const }
      : block
  )
  const heading = blocks.findIndex((block) => IDENTITY_HEADING_RE.test(text(block)))
  if (heading <= 0) return blocks === layout.blocks ? layout : { ...layout, blocks }
  return {
    ...layout,
    blocks: [...blocks.slice(0, heading).filter((block) => !HEADER_IDENTITY_RE.test(text(block))), ...blocks.slice(heading)],
  }
}

/** A bureau recipient line, which can be one word ("Experian"). */
const BUREAU_RECIPIENT_RE = /^(Experian|Equifax|TransUnion)(\s+[A-Z][A-Za-z.,]*)*$/

export function normalizeLetterSource(text: string): string {
  let next = text.trim()
  next = next.replace(/```[\w]*\n?/g, '').replace(/```/g, '')
  next = next.replace(/^#{1,6}\s+/gm, '')
  next = next.replace(/^[-*_]{3,}\s*$/gm, '')
  next = next.replace(/^(\s*)(?:[•▪◦]|\-|\*|\+)\s+/gm, '$1● ')
  next = replaceLetterSentenceDashes(next)
  next = stripHeaderIdentityLines(next.split('\n')).join('\n')
  next = next.replace(/\n{3,}/g, '\n\n')
  return next.trim()
}

function indentLevel(line: string): number {
  if (!line.trim()) return 0
  const leading = line.length - line.trimStart().length
  if (leading >= 8) return 2
  if (leading >= 4) return 1
  return 0
}

function isFieldLabelLine(line: string): boolean {
  return FIELD_LABEL_RE.test(line.trim())
}

function isSectionHeading(line: string): boolean {
  const stripped = line.trim()
  if (!stripped || stripped.endsWith(':') || stripped.includes('**')) return false
  if (isFieldLabelLine(stripped)) return false
  if (SECTION_HEADINGS.has(stripped)) return true
  // A bureau recipient can be one word ("Experian"); style it like "TransUnion LLC".
  if (BUREAU_RECIPIENT_RE.test(stripped)) return true
  if (stripped.toLowerCase().startsWith('re:')) return false
  if (/\d/.test(stripped)) return false
  if (stripped === stripped.toUpperCase()) return false
  const words = stripped.split(/\s+/)
  if (words.length < 2 || stripped.length > 55) return false
  const small = new Set(['of', 'and', 'the', 'or', 'to', 'a', 'an'])
  return words.every((w) => small.has(w.toLowerCase()) || /^[A-Z]/.test(w))
}

function isNameLine(line: string, index: number): boolean {
  const stripped = line.trim()
  if (index > 6 || !stripped || stripped.length > 60) return false
  if (/\d/.test(stripped)) return false
  const letters = stripped.replace(/[^A-Za-z]/g, '')
  if (letters.length < 4) return false
  return stripped === stripped.toUpperCase() && stripped.includes(' ')
}

function isClosingLine(display: string): boolean {
  const normalized = display.trim().toLowerCase().replace(/\.+$/, '')
  return normalized === 'respectfully,' || normalized === 'respectfully' || normalized === 'sincerely,' || normalized === 'sincerely'
}

function isRunOn(block: LetterPreviewBlock): boolean {
  return block.kind === 'line' && (block.variant === 'name' || block.variant === 'field' || block.variant === 'tight')
}

function compactLetterBlocks(blocks: LetterPreviewBlock[]): LetterPreviewBlock[] {
  const compacted: LetterPreviewBlock[] = []
  let i = 0
  while (i < blocks.length) {
    const block = blocks[i]
    if (block.kind === 'spacer') {
      let j = i + 1
      while (j < blocks.length && blocks[j].kind === 'spacer') j += 1
      const next = j < blocks.length ? blocks[j] : undefined
      const prev = compacted[compacted.length - 1]
      const skip =
        (next?.kind === 'line' && next.variant === 'heading') ||
        (prev?.kind === 'line' &&
          (prev.variant === 'closing' || prev.variant === 'heading' || prev.variant === 'signature'))
      if (!skip && prev && isRunOn(prev) && next && !isRunOn(next)) {
        compacted.push({ kind: 'spacer' })
      }
      i = j
      continue
    }
    compacted.push(block)
    i += 1
  }
  return markSignatureBlock(compacted)
}

function markSignatureBlock(blocks: LetterPreviewBlock[]): LetterPreviewBlock[] {
  let awaiting = false
  return blocks.map((block) => {
    if (block.kind !== 'line') return block
    if (block.variant === 'closing') {
      awaiting = true
      return block
    }
    if (!awaiting) return block
    const text = block.text.trim()
    if (!text) return block
    // Title-case consumer names can look like headings; only stop on known sections.
    if (SECTION_HEADINGS.has(text)) {
      awaiting = false
      return block
    }
    awaiting = false
    return { ...block, variant: 'signature' }
  })
}

function isTightLine(display: string, heading: boolean, nameLine: boolean, fieldLine: boolean, closing: boolean): boolean {
  return fieldLine || (!heading && !nameLine && !closing && display.length < 70 && !display.includes(':'))
}

function extractLetterDate(body: string): string {
  for (const line of body.split('\n').slice(0, 8)) {
    if (DATE_LINE_RE.test(line.trim())) return line.trim()
  }
  return new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' })
}

/** Same structure the Python formatter uses for .docx / HTML / preview. */
export function letterLayout(text: string): LetterPreviewLayout {
  const body = normalizeLetterSource(text || '')
  const date = extractLetterDate(body)
  const lines = body.split('\n')
  let start = 0
  if (lines[0] && DATE_LINE_RE.test(lines[0].trim())) {
    start = 1
    if (start < lines.length && !lines[start].trim()) start += 1
  }

  const blocks: LetterPreviewBlock[] = []
  let prevBlank = true
  for (let i = start; i < lines.length; i++) {
    const line = lines[i]
    if (!line.trim()) {
      if (!prevBlank) blocks.push({ kind: 'spacer' })
      prevBlank = true
      continue
    }
    prevBlank = false
    const display = line.trim()
    if (BULLET_RE.test(display)) {
      blocks.push({ kind: 'bullet', text: display.replace(BULLET_RE, '').trim() })
      continue
    }
    const heading = isSectionHeading(display)
    const nameLine = isNameLine(display, i)
    const closing = isClosingLine(display)
    const fieldLine = isFieldLabelLine(display) || display.trim().toLowerCase().replace(/:$/, '') === 'basis of dispute'
    const tight = isTightLine(display, heading, nameLine, fieldLine, closing)
    let variant: LetterPreviewVariant = 'body'
    if (heading) variant = 'heading'
    else if (nameLine) variant = 'name'
    else if (closing) variant = 'closing'
    else if (fieldLine) variant = 'field'
    else if (tight) variant = 'tight'
    blocks.push({ kind: 'line', text: display, variant, indent: indentLevel(line) })
  }
  return { date, blocks: compactLetterBlocks(blocks) }
}
