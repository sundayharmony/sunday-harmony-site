import { existsSync } from 'node:fs'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import { OUTREACH_MAILING_ADDRESS } from '@/lib/outreach/constants'
import {
  buildAllBureauProgress,
  formatProgressDate,
} from '@/lib/dispute-letters/credit-progress'
import { asText, displayClientName, pdfSafeText } from '@/lib/credit-intelligence-pdf'
import type {
  BureauCode,
  CreditProgressDelta,
  CreditProgressReport,
  DisputeSessionListItem,
  TradelineFieldChange,
  TradelineProgressDiff,
} from '@/lib/dispute-letters/types'
import { BUREAU_LABELS } from '@/lib/dispute-letters/types'

// Brand (design-rules.md, same as the approved audit PDF): cream pages, paper cards, warm
// hairlines, ink bands, gold accents. Key names kept so the layout code reads the same.
const COLORS = {
  text: '#1b1a17',
  muted: '#5d5a55',
  dim: '#8a857d',
  accent: '#b8943f',
  goldText: '#7f6427',
  border: '#e6dbc6',
  softBg: '#fffdf8',
  cardBg: '#fffdf8',
  white: '#fffdf8',
  cream: '#fbf7f0',
  ink: '#1b1a17',
  onInk: '#fbf7f0',
  onInkMuted: '#cfc4b0',
  emerald: '#2f5d2a',
  emeraldSoft: '#e7efe3',
  red: '#8a3b22',
  redSoft: '#f6e3dc',
  amber: '#7f6427',
  amberSoft: '#f3ead6',
}

const BUREAU_ORDER: BureauCode[] = ['TUC', 'EXP', 'EQF']

const CREDIT_METRIC_FIELDS = new Set([
  'bureau_score',
  'negative_count',
  'collection_count',
  'inquiry_count',
  'total_accounts',
  'average_score',
  'overall_band',
])

export type CreditRepairCompareMode = 'baseline' | 'previous'

export type CreditRepairProgressPdfInput = {
  clientName: string
  compareMode: CreditRepairCompareMode
  generatedAt?: string
  progressByBureau: Partial<Record<BureauCode, CreditProgressReport>>
}

export function parseCreditRepairCompareMode(value: unknown): CreditRepairCompareMode {
  return value === 'previous' ? 'previous' : 'baseline'
}

type Doc = PDFKit.PDFDocument

const PAGE_MARGINS = { top: 26, bottom: 26, left: 56, right: 56 }
const CARD_RADIUS = 12
const CARD_PAD = 9
/** Side padding inside account cards (rounded corners need more room than top/bottom). */
const CARD_PAD_X = 14
const ACCOUNT_CARD_GAP = 6
/** Horizontal gutter between account cards when they are laid out in columns. */
const CARD_COLUMN_GAP = 10
/**
 * Text sizes for a bureau section. LARGE is the default (easy to read); COMPACT is the
 * fallback when a bureau would otherwise need more than MAX_BUREAU_PAGES pages.
 */
const LARGE = {
  label: 8.5, body: 10.5, range: 11, files: 8.5,
  heroLabel: 8, heroScore: 34, heroDelta: 26, heroH: 80,
  pillLabel: 9, pillValue: 12.5, pillH: 44,
  cardTitle: 12, titleRow: 20, fieldLabel: 9, fieldValue: 11, fieldValueNarrow: 10,
  fieldText: 14, fieldGap: 6, bureau: 28, updated: 14,
}
const COMPACT: typeof LARGE = {
  label: 7.5, body: 9, range: 9.5, files: 8,
  heroLabel: 7, heroScore: 28, heroDelta: 22, heroH: 62,
  pillLabel: 7.5, pillValue: 9.5, pillH: 32,
  cardTitle: 9.5, titleRow: 15, fieldLabel: 7.5, fieldValue: 8.5, fieldValueNarrow: 8,
  fieldText: 10, fieldGap: 5, bureau: 24, updated: 12,
}
const MAX_BUREAU_PAGES = 2
/** Sizes in effect while a bureau section is measured and drawn. */
let S = LARGE
/** Field rows keep the same footprint: taller gap, shorter text block. */
const FIELD_LABEL_W = 56
/** Below this card width the field rows switch to their compact metrics. */
const NARROW_CARD_W = 300
const PILL_ROW_GAP = 6
/**
 * Breathing room kept below the last block on a page. PDFKit starts a new page
 * as soon as a text line would cross the bottom margin, so absolute layouts
 * must stop short of it.
 */
const SECTION_BOTTOM_INSET = 8

function contentWidth(doc: Doc) {
  return doc.page.width - doc.page.margins.left - doc.page.margins.right
}

function sectionHeight(doc: Doc) {
  return doc.page.height - PAGE_MARGINS.top - PAGE_MARGINS.bottom - SECTION_BOTTOM_INSET
}

function safe(value: unknown, fallback = ''): string {
  return pdfSafeText(asText(value, fallback))
}

/** Never pipe-separate mask dots — show a clean last-four suffix. */
export function formatAccountMaskForPdf(mask: string | null | undefined): string {
  const raw = (mask || '').trim()
  if (!raw || raw === '-' || raw === '—') return ''
  const digits = raw.replace(/[^\d]/g, '')
  if (digits.length >= 4) return `#${digits.slice(-4)}`
  if (digits.length > 0) return `#${digits}`
  return ''
}

function truncateFilename(name: string, max = 48): string {
  const cleaned = safe(name)
  if (cleaned.length <= max) return cleaned
  return `${cleaned.slice(0, max - 3)}...`
}

/** Trim to the widest prefix that fits, measured with the caller's current font. */
export function truncateToWidth(
  text: string,
  width: number,
  measure: (value: string) => number
): string {
  if (!text || width <= 0) return ''
  if (measure(text) <= width) return text
  const ellipsis = '...'
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (measure(text.slice(0, mid) + ellipsis) <= width) lo = mid
    else hi = mid - 1
  }
  if (lo <= 0) return ''
  return `${text.slice(0, lo).trimEnd()}${ellipsis}`
}

function fitText(doc: Doc, value: unknown, width: number): string {
  return truncateToWidth(safe(value), width, (s) => doc.widthOfString(s))
}

function lineHeightOf(doc: Doc, font: string, size: number): number {
  doc.font(font).fontSize(size)
  return doc.currentLineHeight(false)
}

function startBureauPage(doc: Doc) {
  doc.addPage()
  doc.x = doc.page.margins.left
  doc.y = doc.page.margins.top
}

const PHONE = '(609) 400-4459'

function drawFooter(doc: Doc, pageNumber: number, pageCount: number) {
  const savedBottom = doc.page.margins.bottom
  doc.page.margins.bottom = 0
  try {
    const left = doc.page.margins.left
    const width = contentWidth(doc)
    const y = doc.page.height - 17
    doc.save().moveTo(left, y - 6).lineTo(left + width, y - 6).lineWidth(0.5).strokeColor(COLORS.border).stroke().restore()
    doc.font('sans').fontSize(6.5).fillColor(COLORS.dim)
    doc.text(
      safe(`Sunday Harmony Consulting  ·  sundayharmony.com  ·  ${PHONE}  ·  ${OUTREACH_MAILING_ADDRESS}`),
      left,
      y,
      { width: width - 50, lineBreak: false }
    )
    doc.text(`${pageNumber} / ${pageCount}`, left + width - 50, y, { width: 50, align: 'right', lineBreak: false })
  } finally {
    doc.page.margins.bottom = savedBottom
  }
}

function registerFonts(doc: Doc) {
  const dir = path.join(process.cwd(), 'src', 'assets', 'fonts')
  const fonts: Array<[string, string, string]> = [
    ['serif', 'fraunces-latin-600-normal.woff', 'Times-Bold'],
    ['sans', 'montserrat-latin-400-normal.woff', 'Helvetica'],
    ['sans-semi', 'montserrat-latin-600-normal.woff', 'Helvetica-Bold'],
    ['sans-bold', 'montserrat-latin-700-normal.woff', 'Helvetica-Bold'],
  ]
  for (const [name, file, fallback] of fonts) {
    const full = path.join(dir, file)
    try {
      doc.registerFont(name, existsSync(full) ? full : fallback)
    } catch {
      doc.registerFont(name, fallback)
    }
  }
}

function paintPage(doc: Doc) {
  doc.save().rect(0, 0, doc.page.width, doc.page.height).fill(COLORS.cream).restore()
}

/** Vector arrow (Helvetica has no reliable Unicode arrow glyph). */
function drawArrow(doc: Doc, x1: number, y: number, x2: number, color = COLORS.dim) {
  const tip = 3.5
  doc.save()
  doc.strokeColor(color).lineWidth(1.1).lineCap('round').lineJoin('round')
  doc.moveTo(x1, y).lineTo(x2 - tip, y).stroke()
  doc.moveTo(x2 - tip, y - tip).lineTo(x2, y).lineTo(x2 - tip, y + tip).stroke()
  doc.restore()
}

function directionColor(direction: string): string {
  if (direction === 'improved') return COLORS.emerald
  if (direction === 'worsened') return COLORS.red
  return COLORS.text
}

function drawMutedCaption(doc: Doc, text: string) {
  doc.font('sans').fontSize(9).fillColor(COLORS.dim).text(safe(text), { lineGap: 4 })
}

/* ------------------------------------------------------------------ *
 * Layout engine
 *
 * A bureau section is described as an ordered list of blocks with
 * measurable heights before anything is drawn. That lets us pick the
 * account-card column count, split the section across pages evenly and
 * spread leftover space into the gaps — all from one set of heights.
 * ------------------------------------------------------------------ */

export type ElasticItem = { weight: number; max: number }

/**
 * Hand out `slack` between elastic items proportionally to their weight,
 * never giving any single item more than its `max`.
 */
export function distributeSlack(items: ElasticItem[], slack: number): number[] {
  const out = items.map(() => 0)
  let remaining = Math.max(0, slack)
  if (remaining <= 0) return out

  let active = items
    .map((item, index) => (item.weight > 0 && item.max > 0 ? index : -1))
    .filter((index) => index >= 0)

  for (let pass = 0; pass < 6 && remaining > 0.01 && active.length > 0; pass += 1) {
    const totalWeight = active.reduce((sum, index) => sum + items[index].weight, 0)
    if (totalWeight <= 0) break
    const pool = remaining
    let used = 0
    const next: number[] = []
    for (const index of active) {
      const want = (pool * items[index].weight) / totalWeight
      const room = items[index].max - out[index]
      const give = Math.min(want, room)
      out[index] += give
      used += give
      if (room - give > 0.01) next.push(index)
    }
    remaining -= used
    active = next
    if (used <= 0.01) break
  }

  return out
}

export type PackItem = {
  height: number
  gapAfter: number
  /** Block may not be separated from the following block by a page break. */
  keepWithNext?: boolean
}

type Atom = { indexes: number[]; height: number; gapAfter: number }

function toAtoms(items: PackItem[]): Atom[] {
  const atoms: Atom[] = []
  let start = 0
  while (start < items.length) {
    let end = start
    let height = items[start].height
    while (items[end].keepWithNext && end + 1 < items.length) {
      height += items[end].gapAfter + items[end + 1].height
      end += 1
    }
    const indexes: number[] = []
    for (let i = start; i <= end; i += 1) indexes.push(i)
    atoms.push({ indexes, height, gapAfter: items[end].gapAfter })
    start = end + 1
  }
  return atoms
}

function packAtoms(atoms: Atom[], limit: number): Atom[][] {
  const pages: Atom[][] = []
  let current: Atom[] = []
  let used = 0
  for (const atom of atoms) {
    if (current.length === 0) {
      current = [atom]
      used = atom.height
      continue
    }
    const gap = current[current.length - 1].gapAfter
    if (used + gap + atom.height > limit) {
      pages.push(current)
      current = [atom]
      used = atom.height
    } else {
      used += gap + atom.height
      current.push(atom)
    }
  }
  if (current.length > 0) pages.push(current)
  return pages
}

/**
 * Fill each page towards an even share of what is left rather than to the
 * brim, so the final page of a section is never left nearly empty.
 */
function packAtomsBalanced(atoms: Atom[], limit: number, pageCount: number): Atom[][] {
  const pages: Atom[][] = []
  let remaining = atoms.reduce(
    (sum, atom, index) => sum + atom.height + (index < atoms.length - 1 ? atom.gapAfter : 0),
    0
  )
  let remainingPages = pageCount
  let index = 0

  while (index < atoms.length) {
    const isLast = remainingPages <= 1
    const target = isLast ? limit : remaining / remainingPages
    const page: Atom[] = []
    let used = 0
    while (index < atoms.length) {
      const gap = page.length > 0 ? atoms[index - 1].gapAfter : 0
      const next = used + gap + atoms[index].height
      if (page.length > 0 && next > limit) break
      // Stop once the page is closer to its share without the next atom.
      if (page.length > 0 && !isLast && Math.abs(next - target) > Math.abs(used - target)) break
      page.push(atoms[index])
      used = next
      index += 1
    }
    pages.push(page)
    remaining -= used + (index < atoms.length ? atoms[index - 1].gapAfter : 0)
    remainingPages -= 1
  }

  return pages
}

/**
 * Split blocks into pages using the fewest pages possible, then even out the
 * fill across those pages.
 */
export function packSectionPages(items: PackItem[], pageHeight: number): number[][] {
  if (items.length === 0) return []
  const atoms = toAtoms(items)
  const expand = (pages: Atom[][]) => pages.map((page) => page.flatMap((atom) => atom.indexes))

  const tight = packAtoms(atoms, pageHeight)
  if (tight.length <= 1) return expand(tight)

  const balanced = packAtomsBalanced(atoms, pageHeight, tight.length)
  return expand(balanced.length === tight.length ? balanced : tight)
}

type SectionBlock = {
  height: number
  /** Weight for absorbing leftover page space into the block itself. */
  grow: number
  growMax: number
  gap: number
  /** Weight for absorbing leftover page space into the gap that follows. */
  gapGrow: number
  gapGrowMax: number
  keepWithNext: boolean
  draw: (y: number, height: number) => void
}

type BlockSpec = {
  height: number
  draw: (y: number, height: number) => void
  grow?: number
  growMax?: number
  gap?: number
  gapGrow?: number
  gapGrowMax?: number
  keepWithNext?: boolean
}

function block(spec: BlockSpec): SectionBlock {
  return {
    height: spec.height,
    grow: spec.grow ?? 0,
    growMax: spec.growMax ?? 0,
    gap: spec.gap ?? 0,
    gapGrow: spec.gapGrow ?? 0,
    gapGrowMax: spec.gapGrowMax ?? 0,
    keepWithNext: spec.keepWithNext ?? false,
    draw: spec.draw,
  }
}

/** Widen the gap that leads into the next section heading. */
function openSectionGap(blocks: SectionBlock[], gap: number, grow: number, growMax: number) {
  const last = blocks[blocks.length - 1]
  if (!last) return
  last.gap = gap
  last.gapGrow = grow
  last.gapGrowMax = growMax
}

function drawBlockPage(doc: Doc, blocks: SectionBlock[], top: number, pageHeight: number) {
  const natural = blocks.reduce(
    (sum, b, index) => sum + b.height + (index < blocks.length - 1 ? b.gap : 0),
    0
  )
  const elastics: ElasticItem[] = []
  blocks.forEach((b, index) => {
    elastics.push({ weight: b.grow, max: b.growMax })
    if (index < blocks.length - 1) elastics.push({ weight: b.gapGrow, max: b.gapGrowMax })
  })
  const extra = distributeSlack(elastics, pageHeight - natural)

  let y = top
  blocks.forEach((b, index) => {
    const height = b.height + extra[index * 2]
    b.draw(y, height)
    y += height
    if (index < blocks.length - 1) y += b.gap + extra[index * 2 + 1]
  })
}

/** Each bureau section owns its pages, so every page starts at the top margin. */
function renderSection(doc: Doc, blocks: SectionBlock[]) {
  const pageHeight = sectionHeight(doc)
  const pages = packSectionPages(
    blocks.map((b) => ({ height: b.height, gapAfter: b.gap, keepWithNext: b.keepWithNext })),
    pageHeight
  )
  pages.forEach((indexes) => {
    startBureauPage(doc)
    // Blocks are positioned absolutely, so suspend PDFKit's own page flow.
    const savedBottom = doc.page.margins.bottom
    doc.page.margins.bottom = 0
    try {
      drawBlockPage(
        doc,
        indexes.map((index) => blocks[index]),
        PAGE_MARGINS.top,
        pageHeight
      )
    } finally {
      doc.page.margins.bottom = savedBottom
    }
  })
}

/* ------------------------------------------------------------------ *
 * Block builders
 * ------------------------------------------------------------------ */

function textBlock(
  doc: Doc,
  text: string,
  opts: {
    font?: string
    size?: number
    color?: string
    gap?: number
    gapGrow?: number
    gapGrowMax?: number
    keepWithNext?: boolean
    /** Small uppercase gold label with letter spacing (brand "label" style). */
    label?: boolean
  } = {}
): SectionBlock {
  const font = opts.label ? 'sans-bold' : opts.font || 'sans'
  const size = opts.label ? S.label : opts.size ?? S.body
  const color = opts.label ? COLORS.goldText : opts.color || COLORS.text
  const height = lineHeightOf(doc, font, size)
  const value = opts.label ? safe(text).toUpperCase() : safe(text)
  const spacing = opts.label ? 1.6 : 0
  return block({
    height,
    gap: opts.gap ?? 0,
    gapGrow: opts.gapGrow ?? 0,
    gapGrowMax: opts.gapGrowMax ?? 0,
    keepWithNext: opts.keepWithNext,
    draw: (y) => {
      doc.font(font).fontSize(size).fillColor(color)
      doc.text(value, doc.page.margins.left, y, {
        width: contentWidth(doc),
        lineBreak: false,
        characterSpacing: spacing,
      })
    },
  })
}

function paragraphBlock(
  doc: Doc,
  text: string,
  opts: { size?: number; color?: string; lineGap?: number; gap?: number } = {}
): SectionBlock {
  const size = opts.size ?? S.body
  const lineGap = opts.lineGap ?? 4
  const color = opts.color || COLORS.dim
  const value = safe(text)
  doc.font('sans').fontSize(size)
  const height = doc.heightOfString(value, { width: contentWidth(doc), lineGap })
  return block({
    height,
    gap: opts.gap ?? 0,
    draw: (y) => {
      doc.font('sans').fontSize(size).fillColor(color)
      doc.text(value, doc.page.margins.left, y, { width: contentWidth(doc), lineGap })
    },
  })
}

function reportRangeBlock(
  doc: Doc,
  fromSnap: CreditProgressReport['baseline'],
  toSnap: CreditProgressReport['current']
): SectionBlock {
  const fromLabel = safe(formatProgressDate(fromSnap?.reportDate || fromSnap?.createdAt))
  const toLabel = safe(formatProgressDate(toSnap?.reportDate || toSnap?.createdAt))
  const files = [fromSnap?.fileName, toSnap?.fileName]
    .filter(Boolean)
    .map((n) => truncateFilename(n!))
    .filter((n, i, all) => all.indexOf(n) === i)

  const lines: { text: string; size: number }[] = [{ text: `${fromLabel}  to  ${toLabel}`, size: S.range }]
  if (files.length) lines.push({ text: files.join('   /   '), size: S.files })

  const rowGap = 3.5
  const heights = lines.map((line) => lineHeightOf(doc, 'sans', line.size))
  const height = heights.reduce((sum, h) => sum + h, 0) + rowGap * (lines.length - 1)

  return block({
    height,
    gap: 10,
    gapGrow: 0.7,
    gapGrowMax: 16,
    draw: (y) => {
      let cursor = y
      lines.forEach((line, index) => {
        doc.font(index === 0 ? 'sans-semi' : 'sans').fontSize(line.size).fillColor(index === 0 ? COLORS.muted : COLORS.dim)
        doc.text(safe(line.text), doc.page.margins.left, cursor, {
          width: contentWidth(doc),
          lineBreak: false,
        })
        cursor += heights[index] + rowGap
      })
    },
  })
}

function scoreHeroBlock(
  doc: Doc,
  fromScore: number | null,
  toScore: number | null,
  scoreDelta: number | null,
  scoreColor: string
): SectionBlock {
  return block({
    height: S.heroH,
    grow: 1,
    growMax: 34,
    gap: 14,
    gapGrow: 1.4,
    gapGrowMax: 30,
    draw: (y, height) => {
      const boxW = contentWidth(doc)
      const left = doc.page.margins.left
      doc.roundedRect(left, y, boxW, height, 18).fill(COLORS.ink)

      const col1 = left + 18
      const col2 = left + boxW * 0.38
      const col3 = left + boxW * 0.72
      const labelY = y + Math.max(8, (height - 44) / 2)
      const scoreY = labelY + 18

      doc.fillColor(COLORS.accent).font('sans-bold').fontSize(S.heroLabel)
      const labelOpts = { lineBreak: false, characterSpacing: 1.4 }
      doc.text('BEFORE', col1, labelY, labelOpts)
      doc.text('AFTER', col2, labelY, labelOpts)
      if (scoreDelta != null) doc.text('CHANGE', col3, labelY, labelOpts)

      doc.fillColor(COLORS.onInk).font('serif').fontSize(S.heroScore)
      doc.text(fromScore != null ? String(fromScore) : '-', col1, scoreY, { lineBreak: false })
      doc.text(toScore != null ? String(toScore) : '-', col2, scoreY, { lineBreak: false })

      const fromW = doc.widthOfString(fromScore != null ? String(fromScore) : '-')
      drawArrow(doc, col1 + fromW + 12, scoreY + 12, col2 - 14, COLORS.accent)

      if (scoreDelta != null) {
        const label = scoreDelta > 0 ? `+${scoreDelta}` : String(scoreDelta)
        // On ink: gold for gains, soft rust for drops, cream when flat.
        const onInk = scoreDelta > 0 ? COLORS.accent : scoreDelta < 0 ? '#e0a089' : COLORS.onInk
        void scoreColor
        doc.fillColor(onInk).font('serif').fontSize(S.heroDelta)
        doc.text(safe(`${label} pts`), col3, scoreY + 1, { lineBreak: false })
      }
    },
  })
}

function metricPillsBlock(doc: Doc, deltas: CreditProgressDelta[]): SectionBlock | null {
  const changed = deltas.filter((d) => d.from !== d.to)
  if (!changed.length) return null

  const cols = changed.length > 3 ? 2 : changed.length
  const rows = Math.ceil(changed.length / cols)
  const pillGap = 8
  const height = rows * S.pillH + (rows - 1) * PILL_ROW_GAP

  return block({
    height,
    grow: 0.7,
    growMax: rows * 10,
    gap: 14,
    gapGrow: 1.4,
    gapGrowMax: 30,
    draw: (y, totalHeight) => {
      const pillW = (contentWidth(doc) - pillGap * (cols - 1)) / cols
      const pillH = (totalHeight - (rows - 1) * PILL_ROW_GAP) / rows
      changed.forEach((d, i) => {
        const col = i % cols
        const row = Math.floor(i / cols)
        const x = doc.page.margins.left + col * (pillW + pillGap)
        const pillY = y + row * (pillH + PILL_ROW_GAP)
        doc.roundedRect(x, pillY, pillW, pillH, 10).fillAndStroke(COLORS.cardBg, COLORS.border)
        const labelY = pillY + Math.max(4, (pillH - 22) / 2)
        doc.font('sans').fontSize(S.pillLabel).fillColor(COLORS.dim)
        doc.text(fitText(doc, d.label, pillW - 16), x + 8, labelY, {
          width: pillW - 16,
          lineBreak: false,
        })
        doc.font('sans-semi').fontSize(S.pillValue).fillColor(COLORS.text)
        const valueY = labelY + S.pillLabel + 5
        doc.text(formatDeltaValue(d.from), x + 8, valueY, {
          width: pillW * 0.38,
          lineBreak: false,
        })
        drawArrow(doc, x + pillW * 0.42, valueY + 3.5, x + pillW * 0.56, COLORS.border)
        doc.fillColor(directionColor(d.direction))
        doc.text(formatDeltaValue(d.to), x + pillW * 0.58, valueY, {
          width: pillW * 0.34,
          lineBreak: false,
        })
      })
    },
  })
}

/** A value wraps onto at most this many lines; past that it ends in "...". */
const MAX_VALUE_LINES = 3

/** Card height; `extraLines` is how many wrapped value lines are added beyond one per field. */
export function accountCardHeight(fieldCount: number, extraLines = 0): number {
  const rows = fieldCount * S.fieldText + Math.max(fieldCount - 1, 0) * S.fieldGap
  return CARD_PAD * 2 + S.titleRow + rows + extraLines * valueLineHeight(S.fieldValue)
}

function valueLineHeight(size: number): number {
  return size * 1.22
}

/**
 * Wide cards: label | before -> after on one row. Narrow cards (two columns) stack
 * "before" over "-> after" so each value gets the card's full width.
 */
function fieldLayout(width: number, labelW: number) {
  const stacked = width < NARROW_CARD_W
  const arrowW = stacked ? 12 : 16
  const gap = 5
  return {
    stacked,
    arrowW,
    gap,
    valueW: stacked ? width - labelW - arrowW - gap : (width - labelW - arrowW - gap * 2) / 2,
    valueSize: stacked ? S.fieldValueNarrow : S.fieldValue,
  }
}

/** Lines `text` takes at `width` (font and size already set). */
function linesFor(doc: Doc, text: string, width: number, size: number): number {
  return Math.max(1, Math.round(doc.heightOfString(text, { width, lineGap: 0 }) / doc.currentLineHeight(true)))
}

/** Value text wrapped to at most MAX_VALUE_LINES, ending in "..." when cut. */
function clampValue(doc: Doc, value: string, width: number, size: number): string {
  const text = safe(value)
  if (linesFor(doc, text, width, size) <= MAX_VALUE_LINES) return text
  let lo = 0
  let hi = text.length
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2)
    if (linesFor(doc, `${text.slice(0, mid).trimEnd()}...`, width, size) <= MAX_VALUE_LINES) lo = mid
    else hi = mid - 1
  }
  return `${text.slice(0, lo).trimEnd()}...`
}

/** Wrapped line count of a field row (the taller of its two values). */
function fieldRowLines(doc: Doc, field: TradelineFieldChange['fields'][number], width: number, labelW: number): number {
  const { stacked, valueW, valueSize } = fieldLayout(width, labelW)
  doc.font('sans').fontSize(valueSize)
  const from = linesFor(doc, clampValue(doc, field.from, valueW, valueSize), valueW, valueSize)
  const to = linesFor(doc, clampValue(doc, field.to, valueW, valueSize), valueW, valueSize)
  return stacked ? from + to : Math.max(from, to)
}

/**
 * Group cards into rows of `columns`. Cards of equal height are paired so a
 * multi-column grid wastes almost no vertical space, and the tallest rows
 * lead so the grid reads top-heavy instead of ragged.
 */
export function planAccountCardRows(heights: number[], columns: number): number[][] {
  if (columns <= 1) return heights.map((_, index) => [index])
  const ordered = heights
    .map((height, index) => ({ height, index }))
    .sort((a, b) => b.height - a.height || a.index - b.index)
  const rows: number[][] = []
  for (let i = 0; i < ordered.length; i += columns) {
    rows.push(
      ordered
        .slice(i, i + columns)
        .map((entry) => entry.index)
        .sort((a, b) => a - b)
    )
  }
  return rows
}

/**
 * One label column for the whole grid: wide enough for the longest label in
 * play, so narrow cards spend their width on values instead of blank gutter.
 */
function fieldLabelWidth(doc: Doc, cards: TradelineFieldChange[], innerWidth: number): number {
  doc.font('sans').fontSize(S.fieldLabel)
  let widest = 0
  for (const card of cards) {
    for (const field of card.fields) {
      widest = Math.max(widest, doc.widthOfString(safe(field.label)))
    }
  }
  const cap = Math.min(FIELD_LABEL_W * (S.fieldLabel / 7.5), Math.max(30, innerWidth * 0.3))
  return Math.min(cap, widest + 6)
}

function drawFieldRow(
  doc: Doc,
  x: number,
  y: number,
  width: number,
  labelW: number,
  field: TradelineFieldChange['fields'][number]
) {
  const { stacked, arrowW, gap, valueW, valueSize } = fieldLayout(width, labelW)

  doc.font('sans').fontSize(S.fieldLabel).fillColor(COLORS.dim)
  doc.text(fitText(doc, field.label, labelW), x, y, { width: labelW, lineBreak: false })

  const valueX = stacked ? x + labelW + arrowW + gap : x + labelW
  doc.font('sans').fontSize(valueSize).fillColor(COLORS.muted)
  const from = clampValue(doc, field.from, valueW, valueSize)
  doc.text(from, valueX, y, { width: valueW, lineGap: 0 })

  const arrowX = stacked ? x + labelW : valueX + valueW + gap
  const toX = stacked ? valueX : arrowX + arrowW + gap
  const toY = stacked ? y + linesFor(doc, from, valueW, valueSize) * valueLineHeight(S.fieldValue) : y
  drawArrow(doc, arrowX, toY + valueSize * 0.45, arrowX + arrowW, COLORS.border)

  doc.font('sans').fontSize(valueSize).fillColor(directionColor(field.direction))
  doc.text(clampValue(doc, field.to, valueW, valueSize), toX, toY, { width: valueW, lineGap: 0 })
}

function drawAccountCard(
  doc: Doc,
  x: number,
  y: number,
  width: number,
  height: number,
  card: TradelineFieldChange,
  labelW: number
) {
  doc.roundedRect(x, y, width, height, CARD_RADIUS).fillAndStroke(COLORS.white, COLORS.border)

  const innerW = width - CARD_PAD_X * 2
  doc.font('sans-semi').fontSize(S.cardTitle).fillColor(COLORS.text)
  const maskLabel = formatAccountMaskForPdf(card.accountMask)
  const maskW = maskLabel ? doc.widthOfString(`  ${maskLabel}`) : 0
  const creditor = fitText(doc, card.creditor, innerW - maskW)
  const title = maskLabel ? `${creditor}  ${maskLabel}` : creditor
  doc.text(title, x + CARD_PAD_X, y + CARD_PAD, { width: innerW, lineBreak: false })

  let rowY = y + CARD_PAD + S.titleRow
  for (const field of card.fields) {
    drawFieldRow(doc, x + CARD_PAD_X, rowY, innerW, labelW, field)
    const lines = fieldRowLines(doc, field, innerW, labelW)
    rowY += S.fieldText + S.fieldGap + (lines - 1) * valueLineHeight(S.fieldValue)
  }
}

function accountCardBlocks(
  doc: Doc,
  cards: TradelineFieldChange[],
  columns: number
): SectionBlock[] {
  const cardW = (contentWidth(doc) - CARD_COLUMN_GAP * (columns - 1)) / columns
  const innerW = cardW - CARD_PAD_X * 2
  const labelW = fieldLabelWidth(doc, cards, innerW)
  const heights = cards.map((card) =>
    accountCardHeight(
      card.fields.length,
      card.fields.reduce((sum, field) => sum + fieldRowLines(doc, field, innerW, labelW) - 1, 0)
    )
  )
  const rows = planAccountCardRows(heights, columns)

  return rows.map((row) =>
    block({
      height: Math.max(...row.map((index) => heights[index])),
      gap: ACCOUNT_CARD_GAP,
      gapGrow: 0.55,
      gapGrowMax: 14,
      draw: (y, height) => {
        row.forEach((cardIndex, col) => {
          const x = doc.page.margins.left + col * (cardW + CARD_COLUMN_GAP)
          drawAccountCard(doc, x, y, cardW, height, cards[cardIndex], labelW)
        })
      },
    })
  )
}

function simpleListBlocks(
  doc: Doc,
  items: { creditor: string; accountMask: string; category?: string }[],
  title: string,
  itemColor: string
): SectionBlock[] {
  if (!items.length) return []
  const blocks: SectionBlock[] = [
    textBlock(doc, title, {
      label: true,
      gap: 5,
      gapGrow: 0.2,
      gapGrowMax: 6,
      keepWithNext: true,
    }),
  ]
  items.forEach((item) => {
    const mask = formatAccountMaskForPdf(item.accountMask)
    const inquiryTag =
      item.category === 'inquiry' || /inquir/i.test(item.category || '') ? ' (Inquiry)' : ''
    const line = mask
      ? `${safe(item.creditor)}  ${mask}${inquiryTag}`
      : `${safe(item.creditor)}${inquiryTag}`
    blocks.push(
      textBlock(doc, line, {
        size: S.body,
        color: itemColor,
        gap: 4,
        gapGrow: 0.35,
        gapGrowMax: 8,
      })
    )
  })
  return blocks
}

function scoreForBureau(
  report: CreditProgressReport,
  which: 'from' | 'to',
  compareMode: CreditRepairCompareMode
): number | null {
  const bureau = report.bureau
  if (!bureau) return null
  const snap =
    which === 'to'
      ? report.current
      : compareMode === 'previous' && report.previous
        ? report.previous
        : report.baseline
  if (!snap) return null
  if (bureau === 'EXP') return snap.bureauScores.exp
  if (bureau === 'TUC') return snap.bureauScores.tuc
  return snap.bureauScores.eqf
}

function activeDeltas(report: CreditProgressReport, compareMode: CreditRepairCompareMode): CreditProgressDelta[] {
  const raw =
    compareMode === 'previous' && (report.vsPrevious?.length || 0) > 0
      ? report.vsPrevious
      : report.vsBaseline
  return (raw || []).filter((d) => CREDIT_METRIC_FIELDS.has(d.field) || d.field.startsWith('factor:'))
}

function activeAccountDiff(
  report: CreditProgressReport,
  compareMode: CreditRepairCompareMode
): TradelineProgressDiff | null | undefined {
  if (compareMode === 'previous' && report.accountChangesVsPrevious) {
    return report.accountChangesVsPrevious
  }
  return report.accountChangesVsBaseline
}

function formatDeltaValue(value: string | number | null | undefined): string {
  if (value == null || value === '') return '-'
  return safe(String(value))
}

type BureauSectionData = {
  label: string
  fromSnap: CreditProgressReport['baseline']
  toSnap: CreditProgressReport['current']
  fromScore: number | null
  toScore: number | null
  metricDeltas: CreditProgressDelta[]
  diff: TradelineProgressDiff | null | undefined
  hasAccounts: boolean
  includeDisclaimer: boolean
}

function buildBureauBlocks(doc: Doc, data: BureauSectionData, columns: number): SectionBlock[] {
  const blocks: SectionBlock[] = []

  blocks.push(
    textBlock(doc, data.label, {
      font: 'serif',
      size: S.bureau,
      color: COLORS.text,
      gap: 7,
      gapGrow: 0.35,
      gapGrowMax: 10,
    })
  )
  blocks.push(reportRangeBlock(doc, data.fromSnap, data.toSnap))

  const scoreDelta =
    data.fromScore != null && data.toScore != null ? data.toScore - data.fromScore : null
  const scoreColor =
    scoreDelta == null
      ? COLORS.text
      : scoreDelta > 0
        ? COLORS.emerald
        : scoreDelta < 0
          ? COLORS.red
          : COLORS.text
  blocks.push(scoreHeroBlock(doc, data.fromScore, data.toScore, scoreDelta, scoreColor))

  if (data.toScore == null && data.hasAccounts) {
    blocks.push(
      paragraphBlock(
        doc,
        'Score was not extracted from the newer report file. Account changes below still apply.',
        { color: COLORS.amber, gap: 12 }
      )
    )
    openSectionGap(blocks, 12, 0.8, 18)
  }

  const pills = metricPillsBlock(doc, data.metricDeltas)
  if (pills) {
    blocks.push(
      textBlock(doc, 'Profile summary', {
        label: true,
        gap: 6,
        gapGrow: 0.2,
        gapGrowMax: 6,
        keepWithNext: true,
      })
    )
    blocks.push(pills)
  }

  blocks.push(
    textBlock(doc, 'Account changes', {
        label: true,
      gap: 6,
      gapGrow: 0.2,
      gapGrowMax: 6,
      keepWithNext: true,
    })
  )

  if (!data.hasAccounts) {
    blocks.push(
      paragraphBlock(
        doc,
        data.diff?.matchConfidence === 'low'
          ? 'Could not match accounts between these two reports.'
          : 'No account-level changes for this bureau.',
        { gap: 14 }
      )
    )
  } else {
    const diff = data.diff!
    if (diff.changed.length > 0) {
      blocks.push(
        textBlock(doc, 'Updated', {
          font: 'serif',
          size: S.updated,
          color: COLORS.text,
          gap: 5,
          keepWithNext: true,
        })
      )
      blocks.push(...accountCardBlocks(doc, diff.changed, columns))
    }

    const removed = simpleListBlocks(doc, diff.removed, 'Removed from report', COLORS.emerald)
    if (removed.length) {
      openSectionGap(blocks, 14, 1.1, 26)
      blocks.push(...removed)
    }
    const added = simpleListBlocks(doc, diff.added, 'New on report', COLORS.amber)
    if (added.length) {
      openSectionGap(blocks, 14, 1.1, 26)
      blocks.push(...added)
    }
  }

  if (data.includeDisclaimer) {
    openSectionGap(blocks, 16, 1, 24)
    const last = blocks[blocks.length - 1]
    if (last) last.keepWithNext = true
    blocks.push(
      paragraphBlock(
        doc,
        'Educational progress tracking only. Not a credit score, funding decision, or legal advice. ' +
          'Results vary; no score change or removal is guaranteed.'
      )
    )
  }

  const tail = blocks[blocks.length - 1]
  if (tail) {
    tail.gap = 0
    tail.gapGrow = 0
    tail.gapGrowMax = 0
    tail.keepWithNext = false
  }

  return blocks
}

/**
 * Build a client-facing credit repair before/after PDF.
 * Scores + account changes only — no funding eligibility content.
 */
export function buildCreditRepairProgressPdfBuffer(
  input: CreditRepairProgressPdfInput
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'LETTER',
      margins: PAGE_MARGINS,
      bufferPages: true,
      info: {
        Title: 'Credit Progress Report',
        Author: 'Sunday Harmony',
        Subject: 'Before and after credit profile comparison',
      },
    })

    const chunks: Buffer[] = []
    doc.on('data', (c: Buffer) => chunks.push(c))
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)

    registerFonts(doc)
    paintPage(doc)
    doc.on('pageAdded', () => paintPage(doc))
    const finish = () => {
      const range = doc.bufferedPageRange()
      for (let i = 0; i < range.count; i += 1) {
        doc.switchToPage(range.start + i)
        drawFooter(doc, i + 1, range.count)
      }
      doc.end()
    }

    const bureaus = BUREAU_ORDER.filter((b) => {
      const report = input.progressByBureau[b]
      return report && report.readyCount >= 2 && report.current && report.baseline
    })
    drawCover(doc, input, bureaus)

    if (bureaus.length === 0) {
      finish()
      return
    }

    const pageHeight = sectionHeight(doc)

    for (let bureauIndex = 0; bureauIndex < bureaus.length; bureauIndex += 1) {
      const bureau = bureaus[bureauIndex]
      const report = input.progressByBureau[bureau]!
      const accounts = activeAccountDiff(report, input.compareMode)
      const deltas = activeDeltas(report, input.compareMode)
      const data: BureauSectionData = {
        label: BUREAU_LABELS[bureau],
        fromSnap:
          input.compareMode === 'previous' && report.previous ? report.previous : report.baseline,
        toSnap: report.current,
        fromScore: scoreForBureau(report, 'from', input.compareMode),
        toScore: scoreForBureau(report, 'to', input.compareMode),
        metricDeltas: deltas.filter((d) => d.field !== 'bureau_score'),
        diff: accounts,
        hasAccounts:
          !!accounts &&
          (accounts.removed.length > 0 ||
            accounts.added.length > 0 ||
            accounts.changed.length > 0),
        includeDisclaimer: bureauIndex === bureaus.length - 1,
      }

      const toPackItems = (blocks: SectionBlock[]): PackItem[] =>
        blocks.map((b) => ({ height: b.height, gapAfter: b.gap, keepWithNext: b.keepWithNext }))

      // Full-width cards keep long values readable (they wrap instead of being cut), so
      // prefer one column: large text, then compact text. Two columns only when one column
      // cannot fit in MAX_BUREAU_PAGES; failing all, the layout with the fewest pages wins.
      let best: { sizes: typeof LARGE; blocks: SectionBlock[]; pages: number } | null = null
      const twoColumnsHelp = (accounts?.changed.length || 0) > 1
      const tries: [typeof LARGE, number][] = [[LARGE, 1], [COMPACT, 1]]
      if (twoColumnsHelp) tries.push([LARGE, 2], [COMPACT, 2])
      for (const [sizes, columns] of tries) {
        S = sizes
        const blocks = buildBureauBlocks(doc, data, columns)
        const attempt = { sizes, blocks, pages: packSectionPages(toPackItems(blocks), pageHeight).length }
        if (!best || attempt.pages < best.pages) best = attempt
        if (attempt.pages <= MAX_BUREAU_PAGES) {
          best = attempt
          break
        }
      }
      S = best!.sizes
      const blocks = best!.blocks

      renderSection(doc, blocks)
      S = LARGE
    }

    finish()
  })
}

/* ------------------------------------------------------------------ *
 * Cover: ink band (logo, date, client, points dial), one tile per bureau,
 * what changed at a glance, and who to call.
 * ------------------------------------------------------------------ */

type CoverBureau = {
  label: string
  from: number | null
  to: number | null
  removed: number
  improved: number
  added: number
}

function coverBureaus(input: CreditRepairProgressPdfInput, bureaus: BureauCode[]): CoverBureau[] {
  return bureaus.map((bureau) => {
    const report = input.progressByBureau[bureau]!
    const diff = activeAccountDiff(report, input.compareMode)
    return {
      label: BUREAU_LABELS[bureau],
      from: scoreForBureau(report, 'from', input.compareMode),
      to: scoreForBureau(report, 'to', input.compareMode),
      removed: diff?.removed.length || 0,
      improved: diff?.changed.filter((c) => c.fields.some((f) => f.direction === 'improved')).length || 0,
      added: diff?.added.length || 0,
    }
  })
}

function drawCover(doc: Doc, input: CreditRepairProgressPdfInput, bureaus: BureauCode[]) {
  const W = doc.page.width
  const left = doc.page.margins.left
  const width = contentWidth(doc)
  const client = displayClientName(input.clientName, 'Client')
  const generated = safe(formatProgressDate(input.generatedAt || new Date().toISOString()))
  const compareLabel =
    input.compareMode === 'previous' ? 'Your previous report compared with your latest' : 'Your first report compared with your latest'
  const rows = coverBureaus(input, bureaus)
  const deltas = rows.filter((r) => r.from != null && r.to != null).map((r) => r.to! - r.from!)
  const avg = deltas.length ? Math.round(deltas.reduce((a, b) => a + b, 0) / deltas.length) : null

  // Ink band
  const bandH = 250
  doc.save().rect(0, 0, W, bandH).fill(COLORS.ink).restore()
  const logo = path.join(process.cwd(), 'public', 'logo-white.png')
  if (existsSync(logo)) doc.image(logo, left - 6, 28, { width: 78 })
  doc.font('sans-bold').fontSize(7.5).fillColor(COLORS.accent)
    .text(`CREDIT PROGRESS REPORT  ·  ${generated.toUpperCase()}`, left, 92, { characterSpacing: 1.6, lineBreak: false })
  doc.font('serif').fontSize(30).fillColor(COLORS.onInk).text(safe(client), left, 110, { width: width - 170, lineGap: -2 })
  doc.font('sans').fontSize(10).fillColor(COLORS.onInkMuted)
    .text(compareLabel + '.', left, Math.max(doc.y + 8, 168), { width: width - 180, lineGap: 1.5 })

  // Dial: average points change across bureaus (a full ring = +100).
  const cx = left + width - 62
  const cy = 128
  const r = 52
  doc.save().lineWidth(9).strokeColor('#3a3833').circle(cx, cy, r).stroke().restore()
  if (avg != null && avg !== 0) {
    const start = -Math.PI / 2
    const end = start + (2 * Math.PI * Math.min(Math.abs(avg), 99.5)) / 100
    doc.save().lineWidth(9).lineCap('round').strokeColor(avg > 0 ? COLORS.accent : '#e0a089')
    doc.moveTo(cx + r * Math.cos(start), cy + r * Math.sin(start))
    for (let i = 1; i <= 60; i += 1) {
      const a = start + ((end - start) * i) / 60
      doc.lineTo(cx + r * Math.cos(a), cy + r * Math.sin(a))
    }
    doc.stroke().restore()
  }
  const big = avg == null ? '-' : avg > 0 ? `+${avg}` : String(avg)
  doc.font('serif').fontSize(30).fillColor(COLORS.onInk).text(big, cx - 50, cy - 21, { width: 100, align: 'center', lineBreak: false })
  doc.font('sans-semi').fontSize(6.5).fillColor(COLORS.onInkMuted)
    .text(deltas.length > 1 ? 'AVG POINTS' : 'POINTS', cx - 45, cy + 15, { width: 90, align: 'center', characterSpacing: 0.8, lineBreak: false })
    .text('CHANGE', cx - 45, cy + 24, { width: 90, align: 'center', characterSpacing: 0.8, lineBreak: false })

  let y = bandH + 28
  const label = (text: string, x = left) => {
    doc.font('sans-bold').fontSize(7.5).fillColor(COLORS.goldText).text(text.toUpperCase(), x, y, { characterSpacing: 1.6, lineBreak: false })
    y += 16
  }

  if (!rows.length) {
    doc.font('sans').fontSize(11).fillColor(COLORS.text).text('No comparable bureau reports are available yet.', left, y, { width })
    return
  }

  // One tile per bureau
  label('Scores by bureau')
  const gap = 12
  const cols = rows.length
  const tw = (width - gap * (cols - 1)) / cols
  const th = 96
  rows.forEach((row, i) => {
    const x = left + i * (tw + gap)
    doc.save().roundedRect(x, y, tw, th, 16).fillAndStroke(COLORS.cardBg, COLORS.border).restore()
    doc.font('sans-semi').fontSize(9).fillColor(COLORS.muted).text(row.label, x + 16, y + 14, { width: tw - 32, lineBreak: false })
    const from = row.from == null ? '-' : String(row.from)
    const to = row.to == null ? '-' : String(row.to)
    doc.font('serif').fontSize(13).fillColor(COLORS.dim).text(from, x + 16, y + 36, { lineBreak: false })
    const fromW = doc.widthOfString(from)
    drawArrow(doc, x + 22 + fromW, y + 44, x + 42 + fromW, COLORS.accent)
    doc.font('serif').fontSize(26).fillColor(COLORS.text).text(to, x + 48 + fromW, y + 28, { lineBreak: false })
    const delta = row.from != null && row.to != null ? row.to - row.from : null
    const word = delta == null ? 'No score' : delta > 0 ? `Up ${delta} points` : delta < 0 ? `Down ${-delta} points` : 'No change'
    const fg = delta == null || delta === 0 ? COLORS.dim : delta > 0 ? COLORS.emerald : COLORS.red
    const bg = delta == null || delta === 0 ? '#ece6da' : delta > 0 ? COLORS.emeraldSoft : COLORS.redSoft
    doc.font('sans-bold').fontSize(8)
    const pw = doc.widthOfString(word) + 18
    doc.save().roundedRect(x + 16, y + th - 30, pw, 18, 9).fill(bg).restore()
    doc.fillColor(fg).text(word, x + 16, y + th - 25, { width: pw, align: 'center', lineBreak: false })
  })
  y += th + 26

  // What changed at a glance
  const removed = rows.reduce((n, r) => n + r.removed, 0)
  const improved = rows.reduce((n, r) => n + r.improved, 0)
  const added = rows.reduce((n, r) => n + r.added, 0)
  const lines = [
    removed ? `${removed} item${removed === 1 ? '' : 's'} removed from your reports` : '',
    improved ? `${improved} account${improved === 1 ? '' : 's'} now reporting better` : '',
    added ? `${added} new item${added === 1 ? '' : 's'} showing (see each bureau page)` : '',
  ].filter(Boolean)
  if (!lines.length) lines.push('No account changes yet between these reports.')
  const boxH = 34 + lines.length * 20 + 10
  doc.save().roundedRect(left, y, width, boxH, 16).fill(COLORS.cardBg).restore()
  doc.save().roundedRect(left, y, 4, boxH, 2).fill(COLORS.accent).restore()
  const boxTop = y
  y += 16
  label('At a glance', left + 20)
  lines.forEach((line, i) => {
    doc.save().circle(left + 26, y + 5, 3).fill(i === 2 && added ? COLORS.amber : COLORS.emerald).restore()
    doc.font('sans').fontSize(10.5).fillColor(COLORS.text).text(safe(line), left + 38, y, { width: width - 60, lineBreak: false })
    y += 20
  })
  y = boxTop + boxH + 22

  // Questions panel
  const panelH = 74
  doc.save().roundedRect(left, y, width, panelH, 18).fill(COLORS.ink).restore()
  doc.font('sans-bold').fontSize(7.5).fillColor(COLORS.accent).text('QUESTIONS ABOUT YOUR REPORT?', left + 24, y + 18, { characterSpacing: 1.6, lineBreak: false })
  doc.font('serif').fontSize(15).fillColor(COLORS.onInk).text(`Call ${PHONE}`, left + 24, y + 34, { lineBreak: false })
  doc.font('sans').fontSize(9.5).fillColor(COLORS.onInkMuted)
    .text('or reply to any email from Sunday Harmony.', left + 24, y + 54, { lineBreak: false })
  doc.font('sans').fontSize(8).fillColor(COLORS.dim)
    .text('Each page that follows compares one bureau: score, profile summary and every account that changed.', left, y + panelH + 18, { width })
}

/** Assemble PDF input from dispute sessions for a selected report. */
export function buildCreditRepairProgressPdfInput(params: {
  sessions: DisputeSessionListItem[]
  selectedSessionId: string
  compareMode?: CreditRepairCompareMode
  clientName?: string | null
}): CreditRepairProgressPdfInput | { error: string } {
  const progressByBureau = buildAllBureauProgress(params.sessions, params.selectedSessionId)
  const hasComparison = Object.values(progressByBureau).some(
    (p) => (p?.readyCount || 0) >= 2 && p?.current && p?.baseline
  )
  if (!hasComparison) {
    return {
      error:
        'Upload at least two ready reports for the same bureau to build a before/after credit progress PDF.',
    }
  }

  const selected = params.sessions.find((s) => s.id === params.selectedSessionId)
  const nameFromReport =
    selected?.intelligence_json?.consumer_name ||
    selected?.report_json?.credit_intelligence?.consumer_name ||
    selected?.report_json?.consumer?.name ||
    params.clientName ||
    'Client'

  const compareMode = params.compareMode || 'baseline'
  const canPrevious = Object.values(progressByBureau).some(
    (p) => p?.previous && (p.vsPrevious?.length || 0) > 0
  )
  const mode: CreditRepairCompareMode =
    compareMode === 'previous' && canPrevious ? 'previous' : 'baseline'

  return {
    clientName: asText(nameFromReport, 'Client'),
    compareMode: mode,
    generatedAt: new Date().toISOString(),
    progressByBureau,
  }
}
