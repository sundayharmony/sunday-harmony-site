import { existsSync, readFileSync, readdirSync, writeFileSync } from 'fs'
import { join } from 'path'
import { tmpdir } from 'os'
import PDFDocument from 'pdfkit'

const OPS_DIR_CANDIDATES = [
  join(process.cwd(), 'services/dispute-letters-api/knowledge/ops'),
  join(process.cwd(), '../services/dispute-letters-api/knowledge/ops'),
]

export function resolveOpsDir(): string | null {
  for (const dir of OPS_DIR_CANDIDATES) {
    if (existsSync(dir)) return dir
  }
  return null
}

export function listOpsPlaybookFiles(dir = resolveOpsDir()): string[] {
  if (!dir) return []
  return readdirSync(dir)
    .filter((name) => name.endsWith('.md') && name !== 'README.md')
    .sort((a, b) => {
      if (a === 'ops-digest.md') return -1
      if (b === 'ops-digest.md') return 1
      return a.localeCompare(b)
    })
    .map((name) => join(dir, name))
}

// Brand (design rules): cream pages, ink band, gold rules, Fraunces headings, Montserrat body.
const C = { cream: '#fbf7f0', soft: '#f6efe2', paper: '#fffdf8', line: '#e6dbc6', ink: '#1b1a17', muted: '#4a463e', dim: '#6a665e', gold: '#b8943f', goldText: '#7f6427', onInk: '#fbf7f0', onInkMuted: '#cfc4b0' }
const PAGE = { w: 612, h: 792, m: 50 }
const W = PAGE.w - PAGE.m * 2
const BOTTOM = PAGE.h - 64

/** Inline markdown off; fonts cover Latin only. */
function stripMd(line: string): string {
  return line
    .replace(/^#{1,6}\s+/, '')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/→/g, '->').replace(/≤/g, '<=').replace(/≥/g, '>=').replace(/§/g, 'Sec. ')
    .replace(/[^\x20-\x7e\xa0-\xff\n–—·×]/g, '')
    .trimEnd()
}

function registerFonts(doc: PDFKit.PDFDocument) {
  const dir = join(process.cwd(), 'src', 'assets', 'fonts')
  const fonts: Array<[string, string, string]> = [
    ['serif', 'fraunces-latin-600-normal.woff', 'Times-Bold'],
    ['sans', 'montserrat-latin-400-normal.woff', 'Helvetica'],
    ['sans-semi', 'montserrat-latin-600-normal.woff', 'Helvetica-Bold'],
    ['sans-bold', 'montserrat-latin-700-normal.woff', 'Helvetica-Bold'],
  ]
  for (const [name, file, fallback] of fonts) {
    const full = join(dir, file)
    try {
      doc.registerFont(name, existsSync(full) ? full : fallback)
    } catch {
      doc.registerFont(name, fallback)
    }
  }
}

/** Build an admin-only staff PDF from ops playbook markdown (no public asset path). */
export async function buildOpsPlaybooksPdf(options?: {
  files?: string[]
}): Promise<Buffer> {
  const files = options?.files || listOpsPlaybookFiles()
  if (!files.length) {
    throw new Error('No ops playbook markdown files found')
  }

  const doc = new PDFDocument({ margin: PAGE.m, size: 'LETTER', bufferPages: true, info: { Title: 'Sunday Harmony — Credit Ops Playbooks (Staff Only)', Author: 'Sunday Harmony' } })
  const chunks: Buffer[] = []
  doc.on('data', (c: Buffer) => chunks.push(c))
  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)))
    doc.on('error', reject)
  })
  registerFonts(doc)
  const paint = () => {
    doc.save().rect(0, 0, PAGE.w, PAGE.h).fill(C.cream).restore()
    doc.y = PAGE.m
  }
  paint()
  doc.on('pageAdded', paint)
  const ensure = (h: number) => {
    if (doc.y + h > BOTTOM) doc.addPage()
  }

  // Cover band
  doc.save().rect(0, 0, PAGE.w, 230).fill(C.ink).restore()
  const logo = join(process.cwd(), 'public', 'logo-white.png')
  if (existsSync(logo)) doc.image(logo, PAGE.m - 6, 26, { width: 78 })
  doc.font('sans-bold').fontSize(7.5).fillColor(C.gold)
    .text(`ADMIN ONLY  ·  CREDIT OPS  ·  ${new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'America/New_York' }).toUpperCase()}`, PAGE.m, 92, { characterSpacing: 1.6 })
  doc.font('serif').fontSize(30).fillColor(C.onInk).text('Credit Ops Playbooks', PAGE.m, 110, { width: W })
  doc.font('sans').fontSize(10).fillColor(C.onInkMuted)
    .text('Study notes and round checklists for dispute staff. Not for the client portal or public distribution. Not legal advice; outcomes are never guaranteed.', PAGE.m, doc.y + 8, { width: W - 100, lineGap: 2 })
  doc.y = 254
  doc.font('sans-bold').fontSize(7.5).fillColor(C.goldText).text('IN THIS PDF', PAGE.m, doc.y, { characterSpacing: 1.6 })
  doc.y += 6
  for (const file of files) {
    const raw = readFileSync(file, 'utf8')
    const title = stripMd(raw.split('\n').find((l) => l.startsWith('#')) || file.split('/').pop() || 'Playbook')
    doc.save().circle(PAGE.m + 3, doc.y + 6, 2).fill(C.gold).restore()
    doc.font('sans').fontSize(10).fillColor(C.ink).text(title, PAGE.m + 14, doc.y, { width: W - 14 })
    doc.y += 4
  }

  const table = (rows: string[][]) => {
    const cols = Math.max(...rows.map((r) => r.length))
    const colW = (W - 10 * (cols - 1)) / cols
    rows.forEach((row, ri) => {
      const font = ri === 0 ? 'sans-bold' : 'sans'
      doc.font(font).fontSize(8.5)
      const h = Math.max(...row.map((cell) => doc.heightOfString(cell, { width: colW }))) + 8
      ensure(h)
      const y = doc.y
      if (ri > 0) doc.save().moveTo(PAGE.m, y).lineTo(PAGE.m + W, y).lineWidth(0.6).strokeColor(C.line).stroke().restore()
      row.forEach((cell, ci) => {
        doc.font(font).fontSize(8.5).fillColor(ri === 0 ? C.goldText : ci === 0 ? C.ink : C.muted)
          .text(cell, PAGE.m + ci * (colW + 10), y + 4, { width: colW })
      })
      doc.y = y + h
    })
    doc.y += 6
  }

  for (const file of files) {
    const raw = readFileSync(file, 'utf8')
    doc.addPage()
    let pending: string[][] = []
    const flush = () => {
      if (pending.length) table(pending)
      pending = []
    }
    for (const line of raw.split('\n')) {
      if (line.startsWith('```')) continue
      if (/^\s*\|/.test(line)) {
        if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue // separator row
        pending.push(line.trim().replace(/^\||\|$/g, '').split('|').map((cell) => stripMd(cell.trim())))
        continue
      }
      flush()
      const text = stripMd(line)
      if (!text) {
        doc.y += 4
        continue
      }
      const heading = line.match(/^(#{1,6})\s/)
      if (heading) {
        const level = heading[1].length
        if (level === 1) {
          doc.font('serif').fontSize(20).fillColor(C.ink).text(text, PAGE.m, doc.y, { width: W })
          doc.save().moveTo(PAGE.m, doc.y + 6).lineTo(PAGE.m + 48, doc.y + 6).lineWidth(1.5).strokeColor(C.gold).stroke().restore()
          doc.y += 16
        } else if (level === 2) {
          ensure(40)
          doc.y += 8
          doc.font('serif').fontSize(14).fillColor(C.ink).text(text, PAGE.m, doc.y, { width: W })
          doc.y += 4
        } else {
          ensure(30)
          doc.y += 4
          doc.font('sans-bold').fontSize(7.5).fillColor(C.goldText).text(text.toUpperCase(), PAGE.m, doc.y, { width: W, characterSpacing: 1.4 })
          doc.y += 3
        }
        continue
      }
      const quote = line.match(/^>\s?(.*)/)
      if (quote) {
        const body = stripMd(quote[1])
        doc.font('sans').fontSize(8.5)
        const h = doc.heightOfString(body, { width: W - 24 }) + 14
        ensure(h)
        doc.save().roundedRect(PAGE.m, doc.y, W, h, 8).fill(C.soft).restore()
        doc.fillColor(C.muted).text(body, PAGE.m + 12, doc.y + 7, { width: W - 24 })
        doc.y += 10
        continue
      }
      const item = line.match(/^(\s*)([-*]|\d+\.)\s+(\[[ xX]\]\s+)?(.*)/)
      if (item) {
        const indent = Math.min(2, Math.floor(item[1].length / 2)) * 14
        const x = PAGE.m + indent
        const body = stripMd(item[4])
        doc.font('sans').fontSize(9)
        ensure(doc.heightOfString(body, { width: W - indent - 16 }) + 4)
        const y = doc.y
        if (item[3]) {
          doc.save().roundedRect(x, y + 1.5, 8, 8, 1.5).lineWidth(0.8).strokeColor(C.goldText).stroke().restore()
          if (/x/i.test(item[3])) doc.save().moveTo(x + 1.8, y + 5.6).lineTo(x + 3.6, y + 7.6).lineTo(x + 6.6, y + 3.4).lineWidth(1).strokeColor(C.goldText).stroke().restore()
        } else if (/\d/.test(item[2])) {
          doc.font('sans-bold').fontSize(8.5).fillColor(C.goldText).text(item[2], x, y, { width: 14, lineBreak: false })
        } else {
          doc.save().circle(x + 3, y + 5, 1.8).fill(C.gold).restore()
        }
        doc.font('sans').fontSize(9).fillColor(C.ink).text(body, x + 16, y, { width: W - indent - 16, lineGap: 1 })
        doc.y += 2
        continue
      }
      doc.font('sans').fontSize(9).fillColor(C.ink).text(text, PAGE.m, doc.y, { width: W, lineGap: 1.5 })
      doc.y += 3
    }
    flush()
  }

  const range = doc.bufferedPageRange()
  for (let i = 0; i < range.count; i++) {
    doc.switchToPage(range.start + i)
    doc.page.margins.bottom = 0
    doc.save().moveTo(PAGE.m, PAGE.h - 42).lineTo(PAGE.w - PAGE.m, PAGE.h - 42).lineWidth(0.6).strokeColor(C.line).stroke().restore()
    doc.font('sans').fontSize(7.5).fillColor(C.dim)
      .text('Sunday Harmony Consulting  ·  Credit Ops Playbooks  ·  Admin only  ·  Not legal advice', PAGE.m, PAGE.h - 34, { width: W - 60, lineBreak: false })
      .text(`${i + 1} / ${range.count}`, PAGE.w - PAGE.m - 60, PAGE.h - 34, { width: 60, align: 'right', lineBreak: false })
  }

  doc.end()
  return done
}

/** Test helper: write PDF to a temp path. */
export async function writeOpsPlaybooksPdfToTemp(): Promise<string> {
  const buf = await buildOpsPlaybooksPdf()
  const path = join(tmpdir(), `ops-playbooks-staff-${Date.now()}.pdf`)
  writeFileSync(path, buf)
  return path
}
