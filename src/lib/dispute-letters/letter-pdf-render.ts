import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { pdfSafeText } from '@/lib/credit-intelligence-pdf'
import { letterLayout, stripHeaderIdentityBlocks } from '@/lib/dispute-letters/letter-layout'
import type { LetterPacketAttachment } from '@/lib/dispute-letters/letter-identity-attachments'
import { isPdfBytes } from '@/lib/dispute-letters/letter-zip'
import type { GeneratedLetter, LetterPreviewBlock, LetterPreviewLayout } from '@/lib/dispute-letters/types'
import { PDFDocument, StandardFonts, rgb, type PDFPage } from 'pdf-lib'
import PDFDocumentKit from 'pdfkit'

/** Same cursive face the on-screen preview and the Python letter use. */
const SIGNATURE_FONT = join(
  process.cwd(),
  'services/dispute-letters-api/assets/fonts/GreatVibes-Regular.ttf'
)

const PAGE_WIDTH = 612
const PAGE_HEIGHT = 792

type LetterPdfSource = {
  title?: string
  preview?: GeneratedLetter['preview']
  markdown?: string
  plain_text?: string
}

export function layoutForLetter(letter: LetterPdfSource): LetterPreviewLayout {
  if (letter.preview?.blocks?.length) return stripHeaderIdentityBlocks(letter.preview)
  return letterLayout(letter.markdown || letter.plain_text || '')
}

/** One sentence for staff. Never return an HTML or Cloudflare body. */
export function publicLetterFailure(error: unknown, fallback = 'Letter PDF could not be saved.'): string {
  const raw = error instanceof Error ? error.message : typeof error === 'string' ? error : ''
  if (!raw || /<!doctype|<html|just a moment|cloudflare/i.test(raw) || raw.includes('<')) {
    return fallback
  }
  const line = raw.replace(/\s+/g, ' ').trim()
  if (!line || line.length > 180) return fallback
  return line
}

function renderLetterBody(layout: LetterPreviewLayout): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocumentKit({
      size: 'LETTER',
      margins: { top: 76, bottom: 72, left: 72, right: 72 },
    })
    const chunks: Buffer[] = []
    doc.on('data', (chunk: Buffer) => chunks.push(chunk))
    doc.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))))
    doc.on('error', reject)

    for (const block of layout.blocks) drawBlock(doc, block)
    if (layout.blocks.length === 0) {
      doc.font('Times-Roman').fontSize(12).text(' ')
    }
    doc.end()
  })
}

/** Date on the left and "Page n of m" on the right, on every page of the file. */
export async function stampLetterPageNumbers(bytes: Uint8Array, date: string): Promise<Uint8Array> {
  const doc = await PDFDocument.load(bytes)
  const font = await doc.embedFont(StandardFonts.TimesRoman)
  const pages = doc.getPages()
  const total = pages.length
  const labelDate = pdfSafeText(date).slice(0, 80)
  const size = 10
  const ink = rgb(0.07, 0.07, 0.07)
  pages.forEach((page, index) => {
    const { width, height } = page.getSize()
    const label = `Page ${index + 1} of ${total}`
    const labelWidth = font.widthOfTextAtSize(label, size)
    page.drawRectangle({
      x: 0,
      y: height - 34,
      width,
      height: 34,
      color: rgb(1, 1, 1),
    })
    const dateWidth = labelDate ? font.widthOfTextAtSize(labelDate, size) : 0
    if (labelDate && 72 + dateWidth + 12 < width - 72 - labelWidth) {
      page.drawText(labelDate, { x: 72, y: height - 22, size, font, color: ink })
    }
    page.drawText(label, {
      x: Math.max(36, width - 72 - labelWidth),
      y: height - 22,
      size,
      font,
      color: ink,
    })
  })
  return new Uint8Array(await doc.save())
}

export async function renderLetterPreviewPdf(layout: LetterPreviewLayout): Promise<Uint8Array> {
  const body = await renderLetterBody(layout)
  return stampLetterPageNumbers(body, layout.date || '')
}

type InlinePart = { bold: boolean; text: string }

/** Turn **account titles** into bold spans so the PDF never prints the asterisks. */
export function letterInlineParts(text: string): InlinePart[] {
  const parts: InlinePart[] = []
  for (const part of (text || '').split(/(\*\*[^*]+\*\*)/g)) {
    if (!part) continue
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      const inner = pdfSafeText(part.slice(2, -2))
      if (inner) parts.push({ bold: true, text: inner })
      continue
    }
    const plain = pdfSafeText(part)
    if (plain) parts.push({ bold: false, text: plain })
  }
  return parts
}

function drawInline(
  doc: PDFKit.PDFDocument,
  text: string,
  options: { indent?: number; lineGap?: number; boldAll?: boolean; prefix?: string }
) {
  const parts = letterInlineParts(options.prefix ? `${options.prefix}${text}` : text)
  if (!parts.length) {
    doc.font('Times-Roman').fontSize(12).text(' ')
    return
  }
  parts.forEach((part, index) => {
    doc
      .font(options.boldAll || part.bold ? 'Times-Bold' : 'Times-Roman')
      .fontSize(12)
      .fillColor('#111111')
      .text(part.text, {
        indent: index === 0 ? options.indent || 0 : 0,
        lineGap: options.lineGap,
        continued: index < parts.length - 1,
      })
  })
}

function drawSignature(doc: PDFKit.PDFDocument, name: string) {
  const clean = letterInlineParts(name)
    .map((part) => part.text)
    .join('')
    .trim()
  doc.moveDown(1.1)
  const left = doc.page.margins.left
  const width = doc.page.width - doc.page.margins.left - doc.page.margins.right
  const y = doc.y
  doc.font('Times-Bold').fontSize(12).fillColor('#111111').text(clean || ' ', left, y, {
    width: width * 0.48,
    align: 'left',
  })
  const afterName = doc.y
  const script = existsSync(SIGNATURE_FONT) && clean && !clean.startsWith('[')
  if (script) {
    doc.font(SIGNATURE_FONT).fontSize(22).fillColor('#141414').text(clean, left + width * 0.4, Math.max(y - 10, doc.page.margins.top), {
      width: width * 0.6,
      align: 'right',
      lineBreak: false,
    })
  } else if (clean) {
    doc.font('Times-Italic').fontSize(16).fillColor('#141414').text(clean, left + width * 0.4, y, {
      width: width * 0.6,
      align: 'right',
    })
  }
  doc.x = left
  doc.y = Math.max(doc.y, afterName) + 6
}

function drawBlock(doc: PDFKit.PDFDocument, block: LetterPreviewBlock) {
  if (block.kind === 'spacer') {
    doc.moveDown(0.55)
    return
  }
  if (block.kind === 'bullet') {
    drawInline(doc, block.text, { indent: 16, prefix: '- ' })
    return
  }
  const indent = (block.indent || 0) * 18
  if (block.variant === 'heading' || block.variant === 'name') {
    if (block.variant === 'heading') doc.moveDown(0.45)
    drawInline(doc, block.text || '', { indent, boldAll: true })
    return
  }
  if (block.variant === 'closing') {
    doc.moveDown(0.6)
    drawInline(doc, block.text || '', { indent })
    return
  }
  if (block.variant === 'signature') {
    drawSignature(doc, block.text || '')
    return
  }
  const tight = block.variant === 'tight' || block.variant === 'field'
  drawInline(doc, block.text || '', { indent, lineGap: tight ? 1 : 3 })
}

type EnclosurePiece =
  | { width: number; height: number; draw: (page: PDFPage, box: Box) => void }
  /** A PDF page that can't be drawn into the shared page (e.g. no content stream): kept whole. */
  | { wholePage: PDFPage }
type Box = { x: number; y: number; width: number; height: number }

/** Each document as something drawable: an image, or each page of an uploaded PDF. */
async function enclosurePieces(doc: PDFDocument, file: LetterPacketAttachment): Promise<EnclosurePiece[]> {
  if (isPdfBytes(file.data)) {
    const source = await PDFDocument.load(file.data, { ignoreEncryption: true })
    const pieces: EnclosurePiece[] = []
    for (const index of source.getPageIndices()) {
      // pdf-lib embeds lazily and fails at save time on a page without a content stream.
      if (!source.getPage(index).node.Contents()) {
        const [copied] = await doc.copyPages(source, [index])
        pieces.push({ wholePage: copied })
        continue
      }
      const [page] = await doc.embedPdf(source, [index])
      pieces.push({ width: page.width, height: page.height, draw: (target, box) => target.drawPage(page, box) })
    }
    return pieces
  }
  const mime = (file.mimeType || '').toLowerCase()
  const isPng = mime.includes('png') || (file.data[0] === 0x89 && file.data[1] === 0x50)
  const isJpg = mime.includes('jpeg') || mime.includes('jpg') || (file.data[0] === 0xff && file.data[1] === 0xd8)
  if (!isPng && !isJpg) return []
  const image = isPng ? await doc.embedPng(file.data) : await doc.embedJpg(file.data)
  return [{ width: image.width, height: image.height, draw: (target, box) => target.drawImage(image, box) }]
}

/**
 * All documents on one page: stacked (one column up to 3, two columns beyond), each
 * scaled to fit its slot and centred, so the packet is the letter plus a single page.
 */
function drawEnclosurePage(doc: PDFDocument, all: EnclosurePiece[]) {
  const pieces = all.filter((piece): piece is Extract<EnclosurePiece, { draw: unknown }> => 'draw' in piece)
  for (const piece of all) if ('wholePage' in piece) doc.addPage(piece.wholePage)
  if (!pieces.length) return
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT])
  const margin = 36
  const gap = 14
  const cols = pieces.length > 3 ? 2 : 1
  const rows = Math.ceil(pieces.length / cols)
  const slotW = (PAGE_WIDTH - margin * 2 - gap * (cols - 1)) / cols
  const slotH = (PAGE_HEIGHT - margin * 2 - gap * (rows - 1)) / rows
  pieces.forEach((piece, index) => {
    const col = index % cols
    const row = Math.floor(index / cols)
    const scale = Math.min(slotW / piece.width, slotH / piece.height)
    const width = piece.width * scale
    const height = piece.height * scale
    const slotX = margin + col * (slotW + gap)
    const slotTop = PAGE_HEIGHT - margin - row * (slotH + gap)
    piece.draw(page, {
      x: slotX + (slotW - width) / 2,
      y: slotTop - slotH + (slotH - height) / 2,
      width,
      height,
    })
  })
}

const ENCLOSURE_LABELS: [RegExp, string][] = [
  [/^Government Photo ID/i, 'Copy of government-issued photo identification'],
  [/^Photo of Mail/i, 'Photo of mail showing my name and current address'],
  [/^Social Security Card/i, 'Copy of Social Security card'],
]

function enclosureLabel(zipName: string): string {
  return ENCLOSURE_LABELS.find(([pattern]) => pattern.test(zipName))?.[1] || 'Identity document'
}

/**
 * Replace the letter's "Enclosures" list with what is really attached. With nothing
 * attached, the section is removed instead of naming documents that aren't there.
 */
export function withActualEnclosures(markdown: string, attachedZipNames: string[]): string {
  const lines = markdown.split('\n')
  const start = lines.findIndex((line) => /^\s*\**\s*Enclosures?\s*:?\s*\**\s*$/i.test(line))
  if (start < 0) return markdown
  let end = start + 1
  while (end < lines.length && (/^\s*([●•*-]|$)/.test(lines[end]) || !lines[end].trim())) end += 1
  const labels = [...new Set(attachedZipNames.map(enclosureLabel))]
  const section = labels.length ? [lines[start], ...labels.map((label) => `● ${label}`), ''] : []
  const before = lines.slice(0, start)
  while (!labels.length && before.length && !before[before.length - 1].trim()) before.pop()
  return `${[...before, ...section, ...lines.slice(end)].join('\n').replace(/\n+$/, '')}\n`
}

/** Letter text plus identity documents. Does not call the letter API download URL. */
export async function renderLetterPdfWithIdentity(
  letter: LetterPdfSource,
  attachments: LetterPacketAttachment[] = []
): Promise<Uint8Array> {
  const title = letter.title || 'letter'
  // Attach first, so the Enclosures list names exactly what made it into the PDF.
  const enclosures = await PDFDocument.create()
  const attached: string[] = []
  const pieces: EnclosurePiece[] = []
  for (const file of attachments) {
    const filePieces = await enclosurePieces(enclosures, file)
    if (!filePieces.length) {
      throw new Error(`${file.zipName} could not be added to the letter PDF. Re-save it with "Crop for letters".`)
    }
    pieces.push(...filePieces)
    attached.push(file.zipName)
  }
  if (pieces.length) drawEnclosurePage(enclosures, pieces)

  const text = letter.markdown || letter.plain_text || ''
  const layout = letter.preview?.blocks?.length
    ? layoutForLetter(letter)
    : layoutForLetter({ ...letter, preview: undefined, markdown: withActualEnclosures(text, attached) })
  const letterPdf = await renderLetterBody(layout)
  if (!isPdfBytes(letterPdf)) {
    throw new Error(`Letter "${title}" could not be saved as a PDF.`)
  }
  if (!attached.length) return stampLetterPageNumbers(letterPdf, layout.date || '')
  const doc = await PDFDocument.load(letterPdf)
  const pages = await doc.copyPages(enclosures, enclosures.getPageIndices())
  for (const page of pages) doc.addPage(page)
  const saved = await stampLetterPageNumbers(new Uint8Array(await doc.save()), layout.date || '')
  if (!isPdfBytes(saved)) {
    throw new Error(`Letter "${title}" could not be saved as a PDF.`)
  }
  return saved
}
