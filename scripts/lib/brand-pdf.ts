// Shared layout for the Sales Kit PDFs (cream pages, paper cards, ink bands, Fraunces + Montserrat).
// Mirrors the approved style in src/lib/icp-audit-pdf.ts. Used by scripts/build-*-pdf.ts.
import { createWriteStream, existsSync } from 'node:fs'
import path from 'node:path'
import PDFDocument from 'pdfkit'
import { OUTREACH_MAILING_ADDRESS } from '@/lib/outreach/constants'

export const C = {
  cream: '#fbf7f0', soft: '#f6efe2', paper: '#fffdf8', line: '#e6dbc6', ink: '#1b1a17', muted: '#4a463e', dim: '#6a665e',
  gold: '#b8943f', goldText: '#7f6427', onInk: '#fbf7f0', onInkMuted: '#cfc4b0',
}
export const PHONE = '(609) 400-4459'

/** Brand fonts draw Latin only; swap what they can't. */
export function safe(text: string): string {
  return text
    .replace(/★/g, ' stars').replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/→/g, '>').replace(/ /g, ' ').replace(/≥/g, '>=')
    .replace(/[^\x20-\x7e\xa0-\xff\n–—·×]/g, '')
}

export type Block =
  | { p: string; size?: number }
  | { sub: string }
  | { bullets: string[] }
  | { steps: string[] }
  | { script: string }
  | { note: string }
  | { table: { head?: string[]; rows: string[][]; widths: number[] } }
  | { sign: [string, string][] }
  | { space: number }

export type Card = { kicker?: string; title?: string; blocks: Block[]; ink?: boolean }

export type BrandDoc = ReturnType<typeof createBrandDoc>

export function createBrandDoc(opts: { title: string; footer: string; landscape?: boolean; margin?: number; scale?: number }) {
  const K = opts.scale ?? 1
  const layout = opts.landscape ? 'landscape' : 'portrait'
  const doc = new PDFDocument({ size: 'LETTER', layout, margin: opts.margin ?? 48, bufferPages: true, info: { Title: opts.title, Author: 'Sunday Harmony' } })
  const PAGE = { w: doc.page.width, h: doc.page.height, m: opts.margin ?? 48 }
  const W = PAGE.w - PAGE.m * 2
  const PAD = 20
  const BOTTOM = PAGE.h - 60

  const dir = path.join(process.cwd(), 'src', 'assets', 'fonts')
  for (const [name, file] of [
    ['serif', 'fraunces-latin-600-normal.woff'],
    ['sans', 'montserrat-latin-400-normal.woff'],
    ['sans-semi', 'montserrat-latin-600-normal.woff'],
    ['sans-bold', 'montserrat-latin-700-normal.woff'],
  ] as const) {
    const full = path.join(dir, file)
    if (!existsSync(full)) throw new Error(`Missing brand font ${full}`)
    doc.registerFont(name, full)
  }

  const paint = () => {
    doc.save().rect(0, 0, PAGE.w, PAGE.h).fill(C.cream).restore()
    doc.y = PAGE.m
  }
  paint()
  doc.on('pageAdded', paint)

  const label = (text: string, x: number, y: number, color: string = C.goldText) => {
    doc.font('sans-bold').fontSize(7.5).fillColor(color).text(safe(text).toUpperCase(), x, y, { characterSpacing: 1.6, lineBreak: false })
  }

  /** Measures (draw=false) or draws blocks inside a box of width `w`. Returns the height used. */
  function walk(blocks: Block[], x: number, y0: number, w: number, draw: boolean, ink = false): number {
    const fg = ink ? C.onInk : C.ink
    const mut = ink ? C.onInkMuted : C.muted
    let y = y0
    const text = (font: string, size: number, color: string, s: string, tx: number, tw: number, gap = 1.5) => {
      doc.font(font).fontSize(size)
      const h = doc.heightOfString(safe(s), { width: tw, lineGap: gap })
      if (draw) doc.fillColor(color).text(safe(s), tx, y, { width: tw, lineGap: gap })
      return h
    }
    for (const b of blocks) {
      if ('space' in b) y += b.space
      else if ('p' in b) y += text('sans', (b.size ?? 9.5) * K, fg, b.p, x, w) + 8
      else if ('note' in b) y += text('sans', 8 * K, ink ? C.onInkMuted : C.dim, b.note, x, w) + 6
      else if ('sub' in b) y += text('sans-semi', 10 * K, fg, b.sub, x, w) + 5
      else if ('bullets' in b) {
        for (const item of b.bullets) {
          if (draw) doc.save().circle(x + 3, y + 5.5, 2).fill(C.gold).restore()
          y += text('sans', 9.5 * K, fg, item, x + 14, w - 14) + 5 * K
        }
        y += 4
      } else if ('steps' in b) {
        b.steps.forEach((item, i) => {
          if (draw) {
            doc.save().circle(x + 8, y + 7, 8).fill(C.gold).restore()
            doc.font('sans-bold').fontSize(8).fillColor(C.ink).text(String(i + 1), x, y + 3.2, { width: 16, align: 'center', lineBreak: false })
          }
          y += Math.max(18, text('sans', 9.5 * K, fg, item, x + 26, w - 26) + 6)
        })
        y += 2
      } else if ('script' in b) {
        doc.font('sans').fontSize(9.5 * K)
        const h = doc.heightOfString(safe(b.script), { width: w - 28, lineGap: 2 }) + 22
        if (draw) {
          doc.save().roundedRect(x, y, w, h, 10).fill(C.soft).restore()
          doc.font('sans').fontSize(9.5 * K).fillColor(C.ink).text(safe(b.script), x + 14, y + 11, { width: w - 28, lineGap: 2 })
        }
        y += h + 10
      } else if ('table' in b) {
        const { head, rows, widths } = b.table
        const total = widths.reduce((s, n) => s + n, 0)
        const cols = widths.map((n) => (n / total) * (w - 12 * (widths.length - 1)))
        const xs = cols.map((_, i) => x + cols.slice(0, i).reduce((s, n) => s + n, 0) + 12 * i)
        if (head) {
          if (draw) head.forEach((h, i) => label(h, xs[i], y, ink ? C.gold : C.goldText))
          y += 14
        }
        for (const row of rows) {
          const hs = row.map((cell, i) => {
            doc.font(i === 0 ? 'sans-semi' : 'sans').fontSize(9.5 * K)
            return doc.heightOfString(safe(cell), { width: cols[i], lineGap: 1.5 })
          })
          const h = Math.max(...hs) + 10
          if (draw) {
            doc.save().moveTo(x, y).lineTo(x + w, y).lineWidth(0.6).strokeColor(ink ? '#3a3833' : C.line).stroke().restore()
            row.forEach((cell, i) => {
              doc.font(i === 0 ? 'sans-semi' : 'sans').fontSize(9.5 * K).fillColor(i === 0 ? fg : mut).text(safe(cell), xs[i], y + 5, { width: cols[i], lineGap: 1.5 })
            })
          }
          y += h
        }
        y += 8
      } else if ('sign' in b) {
        const colW = (w - 24) / 2
        for (const [left, right] of b.sign) {
          y += 26
          if (draw) {
            for (const [i, t] of [left, right].entries()) {
              const cx = x + i * (colW + 24)
              doc.save().moveTo(cx, y).lineTo(cx + colW, y).lineWidth(0.8).strokeColor(C.muted).stroke().restore()
              doc.font('sans').fontSize(8).fillColor(C.dim).text(safe(t), cx, y + 4, { width: colW, lineBreak: false })
            }
          }
          y += 14
        }
        y += 6
      }
    }
    return y - y0
  }

  function kickerHeight(text: string, w: number): number {
    doc.font('sans-bold').fontSize(7.5 * K)
    return doc.heightOfString(safe(text).toUpperCase(), { width: w, characterSpacing: 1.6 })
  }

  function cardHeight(c: Card, w = W): number {
    let h = 18
    if (c.kicker) h += kickerHeight(c.kicker, w - PAD * 2) + 6
    if (c.title) {
      doc.font('serif').fontSize(18 * K)
      h += doc.heightOfString(safe(c.title), { width: w - PAD * 2 }) + 12
    }
    return h + walk(c.blocks, 0, 0, w - PAD * 2, false) + 8
  }

  /** A paper (or ink) card at full width, kept whole on one page. */
  function card(c: Card) {
    const h = cardHeight(c)
    if (h > BOTTOM - PAGE.m) throw new Error(`Card "${c.title}" is taller than a page; split it.`)
    if (doc.y + h > BOTTOM) doc.addPage()
    const top = doc.y
    drawCard(c, PAGE.m, top, W, h)
    doc.y = top + h + 14
  }

  function drawCard(c: Card, x: number, top: number, w: number, h: number) {
    if (c.ink) doc.save().roundedRect(x, top, w, h, 16).fill(C.ink).restore()
    else doc.save().roundedRect(x, top, w, h, 16).fillAndStroke(C.paper, C.line).restore()
    let y = top + 18
    if (c.kicker) {
      doc.font('sans-bold').fontSize(7.5 * K).fillColor(c.ink ? C.gold : C.goldText)
        .text(safe(c.kicker).toUpperCase(), x + PAD, y, { width: w - PAD * 2, characterSpacing: 1.6 })
      y += kickerHeight(c.kicker, w - PAD * 2) + 6
    }
    if (c.title) {
      doc.font('serif').fontSize(18 * K).fillColor(c.ink ? C.onInk : C.ink).text(safe(c.title), x + PAD, y, { width: w - PAD * 2 })
      doc.font('serif').fontSize(18 * K)
      y += doc.heightOfString(safe(c.title), { width: w - PAD * 2 }) + 12
    }
    walk(c.blocks, x + PAD, y, w - PAD * 2, true, c.ink)
  }

  /** Cards side by side in one row, equal height. */
  function row(cards: Card[], gap = 12) {
    const w = (W - gap * (cards.length - 1)) / cards.length
    const h = Math.max(...cards.map((c) => cardHeight(c, w)))
    if (doc.y + h > BOTTOM) doc.addPage()
    const top = doc.y
    cards.forEach((c, i) => drawCard(c, PAGE.m + i * (w + gap), top, w, h))
    doc.y = top + h + 14
  }

  /** Ink cover band with the white logo, a gold label, a cream Fraunces title and a line under it. */
  function cover(input: { label: string; title: string; sub?: string; height?: number }) {
    const bandH = input.height ?? 250
    doc.save().rect(0, 0, PAGE.w, bandH).fill(C.ink).restore()
    const logo = path.join(process.cwd(), 'public', 'logo-white.png')
    if (existsSync(logo)) doc.image(logo, PAGE.m - 6, 26, { width: 78 })
    label(input.label, PAGE.m, 92, C.gold)
    doc.font('serif').fontSize(34 * K).fillColor(C.onInk).text(safe(input.title), PAGE.m, 110, { width: W })
    if (input.sub) doc.font('sans').fontSize(10.5 * K).fillColor(C.onInkMuted).text(safe(input.sub), PAGE.m, doc.y + 8, { width: W - 120, lineGap: 2 })
    doc.y = bandH + 24
  }

  /** Page heading on a plain page: gold kicker and a Fraunces title. */
  function heading(kicker: string, title: string, sub?: string) {
    label(kicker, PAGE.m, doc.y)
    doc.font('serif').fontSize(26 * K).fillColor(C.ink).text(safe(title), PAGE.m, doc.y + 14, { width: W })
    if (sub) doc.font('sans').fontSize(10.5 * K).fillColor(C.muted).text(safe(sub), PAGE.m, doc.y + 4, { width: W, lineGap: 2 })
    doc.y += 16
    return doc.y
  }

  function finish(outPath: string): number {
    const range = doc.bufferedPageRange()
    for (let i = 0; i < range.count; i++) {
      doc.switchToPage(range.start + i)
      doc.page.margins.bottom = 0
      doc.save().moveTo(PAGE.m, PAGE.h - 42).lineTo(PAGE.w - PAGE.m, PAGE.h - 42).lineWidth(0.6).strokeColor(C.line).stroke().restore()
      doc.font('sans').fontSize(7.5).fillColor(C.dim)
        .text(safe(`${opts.footer}  ·  sundayharmony.com  ·  ${PHONE}  ·  ${OUTREACH_MAILING_ADDRESS}`), PAGE.m, PAGE.h - 34, { width: W - 50, lineBreak: false })
        .text(`${i + 1} / ${range.count}`, PAGE.w - PAGE.m - 50, PAGE.h - 34, { width: 50, align: 'right', lineBreak: false })
    }
    doc.pipe(createWriteStream(outPath))
    doc.end()
    return range.count
  }

  return { doc, PAGE, W, label, card, row, cover, heading, finish, newPage: () => doc.addPage() }
}

export function salesMaterialPath(file: string): string {
  return path.join(process.cwd(), 'public', 'sales-materials', file)
}
