/**
 * Browser only. Reads screenshot and scanned credit reports on the admin's own computer
 * (Tesseract + pdf.js, served from /ocr), so the small Render instance only parses text.
 * Nothing here sends the file anywhere; the caller uploads the text with the report.
 */

const OCR_BASE = '/ocr'
// Screenshot PDFs embed ~2,100px-wide images; reading at or above that keeps small text legible.
const TARGET_WIDTH_PX = 2400
const TILE_HEIGHT_PX = 2200
const TILE_OVERLAP_PX = 60
const MAX_PAGES = 40
/** Below this many characters per page, a PDF is treated as pictures. */
const MIN_TEXT_CHARS_PER_PAGE = 80

type Say = (message: string) => void

const IMAGE_RE = /\.(png|jpe?g|webp|gif|bmp|tiff?|heic|heif)$/i

export function isPictureFile(file: Pick<File, 'name' | 'type'>): boolean {
  return file.type.startsWith('image/') || IMAGE_RE.test(file.name)
}

export function isPdfFile(file: Pick<File, 'name' | 'type'>): boolean {
  return file.type === 'application/pdf' || /\.pdf$/i.test(file.name)
}

/** True when a PDF's own text is too thin or garbled to parse (so it needs OCR). */
export function textLayerNeedsOcr(pageTexts: string[]): boolean {
  if (!pageTexts.length) return true
  const text = pageTexts.join('\n').replace(/\(cid:\d+\)/g, '#')
  const chars = text.replace(/\s/g, '')
  if (chars.length / pageTexts.length < MIN_TEXT_CHARS_PER_PAGE) return true
  if (chars.length < 200) return false
  const letters = chars.replace(/[^A-Za-z]/g, '').length
  return letters / chars.length < 0.35
}

/** Vertical strips [top, bottom) covering a tall page, overlapping slightly. */
export function tileRows(height: number): [number, number][] {
  if (height <= TILE_HEIGHT_PX + TILE_OVERLAP_PX) return [[0, height]]
  const rows: [number, number][] = []
  for (let top = 0; top < height; top += TILE_HEIGHT_PX) {
    rows.push([top, Math.min(height, top + TILE_HEIGHT_PX + TILE_OVERLAP_PX)])
  }
  return rows
}

type Box = { x0: number; y0: number; x1: number; y1: number }
type OcrWord = { text: string; bbox: Box }
type OcrLine = { text: string; bbox: Box; words: OcrWord[] }
type OcrPage = {
  text: string
  blocks?: { paragraphs: { lines: OcrLine[] }[] }[] | null
}

type OcrWorker = {
  recognize: (
    image: HTMLCanvasElement,
    options?: Record<string, unknown>,
    output?: Record<string, boolean>
  ) => Promise<{ data: OcrPage }>
  setParameters: (params: Record<string, string>) => Promise<unknown>
  terminate: () => Promise<unknown>
}

async function startWorker(say: Say): Promise<OcrWorker> {
  say('Loading the screenshot reader (first time can take a minute)…')
  const { createWorker } = await import('tesseract.js')
  return (await createWorker('eng', 1, {
    workerPath: `${OCR_BASE}/worker.min.js`,
    corePath: `${OCR_BASE}/core`,
    langPath: `${OCR_BASE}/lang`,
    workerBlobURL: false,
    gzip: true,
  })) as unknown as OcrWorker
}

function crop(source: HTMLCanvasElement, box: Box, scale = 1): HTMLCanvasElement {
  const x0 = Math.max(0, Math.round(box.x0))
  const y0 = Math.max(0, Math.round(box.y0))
  const w = Math.max(1, Math.min(source.width, Math.round(box.x1)) - x0)
  const h = Math.max(1, Math.min(source.height, Math.round(box.y1)) - y0)
  // Tesseract reads far better with white space around the text.
  const margin = 16
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(w * scale)) + margin * 2
  out.height = Math.max(1, Math.round(h * scale)) + margin * 2
  const ctx = out.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, out.width, out.height)
  ctx.drawImage(source, x0, y0, w, h, margin, margin, out.width - margin * 2, out.height - margin * 2)
  return out
}

/** Box around the dark pixels (text), ignoring light card edges and shading. */
function inkBox(canvas: HTMLCanvasElement): Box | null {
  const { width, height } = canvas
  const px = canvas.getContext('2d')!.getImageData(0, 0, width, height).data
  let x0 = width
  let y0 = height
  let x1 = -1
  let y1 = -1
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const i = (y * width + x) * 4
      if (px[i] * 0.3 + px[i + 1] * 0.59 + px[i + 2] * 0.11 < 140) {
        if (x < x0) x0 = x
        if (x > x1) x1 = x
        if (y < y0) y0 = y
        if (y > y1) y1 = y
      }
    }
  }
  return x1 < 0 ? null : { x0, y0, x1: x1 + 1, y1: y1 + 1 }
}

/** Read one small region as a single line of digits (and "/"), sized to ~48px text. */
async function readDigits(worker: OcrWorker, region: HTMLCanvasElement): Promise<string> {
  const ink = inkBox(region)
  if (!ink) return ''
  const image = crop(region, ink, 48 / Math.max(1, ink.y1 - ink.y0))
  await worker.setParameters({ tessedit_char_whitelist: '0123456789/', tessedit_pageseg_mode: '7' })
  try {
    const { data } = await worker.recognize(image)
    return data.text.replace(/\s+/g, '')
  } finally {
    await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: '6' })
  }
}

function linesOf(page: OcrPage): OcrLine[] {
  return (page.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
}

/**
 * Second look at the two things the general pass garbles on credit report screenshots:
 * the small "Times 30/60/90+ days late 1/0/7" counts ("ony", "1/1/90") and the very large
 * score above "Calculated using VantageScore", which it often drops. Each is re-read alone
 * with a digits-only reader, and the general text is patched.
 */
async function patchNumbers(worker: OcrWorker, strip: HTMLCanvasElement, page: OcrPage): Promise<string> {
  let text = page.text
  let cursor = 0
  // Swap one line's text in place, walking forward so repeated labels hit the right card.
  const swap = (from: string, to: string) => {
    const at = text.indexOf(from, cursor)
    if (at < 0) return
    text = text.slice(0, at) + to + text.slice(at + from.length)
    cursor = at + to.length
  }
  for (const line of linesOf(page)) {
    const own = line.text.trim()
    if (/days\s+late/i.test(own)) {
      const late = [...line.words].reverse().find((w) => /^late$/i.test(w.text))
      const pad = Math.max(4, (line.bbox.y1 - line.bbox.y0) * 0.4)
      const raw = late
        ? await readDigits(worker, crop(strip, { x0: late.bbox.x1 + 4, y0: line.bbox.y0 - pad, x1: strip.width, y1: line.bbox.y1 + pad }))
        : ''
      const value = raw.match(/^\d{1,2}\/\d{1,2}\/\d{1,2}$/)?.[0]
      swap(own, value ? own.replace(/(days\s+late).*$/i, `$1 ${value}`) : own)
    } else if (/Calculated using VantageScore/i.test(own) && !/(^|\n)\s*\d{3}\s*\n\s*Calculated using/.test(text)) {
      const height = line.bbox.y1 - line.bbox.y0
      const region = { x0: line.bbox.x0 - 10, y0: line.bbox.y0 - height * 4.6, x1: line.bbox.x0 + height * 14, y1: line.bbox.y0 - 2 }
      const score = (await readDigits(worker, crop(strip, region))).match(/^\d{3}$/)?.[0]
      swap(own, score && Number(score) >= 300 && Number(score) <= 850 ? `${score}\n${own}` : own)
    } else if (own) {
      swap(own, own)
    }
  }
  return text
}

async function readCanvas(worker: OcrWorker, canvas: HTMLCanvasElement): Promise<string> {
  const parts: string[] = []
  for (const [top, bottom] of tileRows(canvas.height)) {
    const strip = document.createElement('canvas')
    strip.width = canvas.width
    strip.height = bottom - top
    strip.getContext('2d')!.drawImage(canvas, 0, top, canvas.width, bottom - top, 0, 0, canvas.width, bottom - top)
    const { data } = await worker.recognize(strip, {}, { text: true, blocks: true })
    const text = /days\s+late|Calculated using VantageScore/i.test(data.text)
      ? await patchNumbers(worker, strip, data)
      : data.text
    if (text.trim()) parts.push(text)
  }
  return parts.join('\n')
}

async function pdfPages(file: File) {
  const pdfjs = await import('pdfjs-dist')
  pdfjs.GlobalWorkerOptions.workerSrc = `${OCR_BASE}/pdf.worker.min.mjs`
  return pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise
}

/**
 * Text for a screenshot or scanned report, read in this browser. Returns '' when the file
 * already carries readable text (the server reads it as usual) or is not a PDF/picture.
 */
export async function readReportPicturesInBrowser(file: File, say: Say): Promise<string> {
  if (isPictureFile(file)) {
    const worker = await startWorker(say)
    try {
      say('Reading the screenshot on this computer…')
      const bitmap = await createImageBitmap(file)
      const scale = Math.min(1, TARGET_WIDTH_PX / bitmap.width) || 1
      const canvas = document.createElement('canvas')
      canvas.width = Math.round(bitmap.width * scale)
      canvas.height = Math.round(bitmap.height * scale)
      canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      bitmap.close()
      return await readCanvas(worker, canvas)
    } finally {
      await worker.terminate()
    }
  }
  if (!isPdfFile(file)) return ''

  const pdf = await pdfPages(file)
  try {
    const count = Math.min(pdf.numPages, MAX_PAGES)
    const pageTexts: string[] = []
    for (let n = 1; n <= count; n += 1) {
      const content = await (await pdf.getPage(n)).getTextContent()
      pageTexts.push(content.items.map((item) => ('str' in item ? item.str : '')).join(' '))
    }
    if (!textLayerNeedsOcr(pageTexts)) return ''

    const worker = await startWorker(say)
    try {
      const out: string[] = []
      for (let n = 1; n <= count; n += 1) {
        say(`Reading page ${n} of ${count} on this computer…`)
        const page = await pdf.getPage(n)
        const base = page.getViewport({ scale: 1 })
        const viewport = page.getViewport({ scale: Math.min(200 / 72, TARGET_WIDTH_PX / base.width) })
        const canvas = document.createElement('canvas')
        canvas.width = Math.round(viewport.width)
        canvas.height = Math.round(viewport.height)
        await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise
        out.push(await readCanvas(worker, canvas))
        page.cleanup()
      }
      return out.join('\n\n')
    } finally {
      await worker.terminate()
    }
  } finally {
    await pdf.destroy()
  }
}
