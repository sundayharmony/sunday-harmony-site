import { deflateRawSync } from 'node:zlib'

function crc32(data: Uint8Array): number {
  let crc = ~0
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i]
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
    }
  }
  return ~crc >>> 0
}

function u16(value: number): Buffer {
  const buf = Buffer.alloc(2)
  buf.writeUInt16LE(value, 0)
  return buf
}

function u32(value: number): Buffer {
  const buf = Buffer.alloc(4)
  buf.writeUInt32LE(value, 0)
  return buf
}

function safeZipStem(stem: string, fallback: string): string {
  return (stem || fallback).replace(/[<>:"/\\|?*]/g, '-').trim().slice(0, 120) || fallback
}

export function uniqueZipFolderName(stem: string, used: Set<string>): string {
  const safe = safeZipStem(stem, 'letter')
  let name = safe
  let n = 2
  while (used.has(name.toLowerCase())) {
    name = `${safe} (${n})`
    n += 1
  }
  used.add(name.toLowerCase())
  return name
}

export function uniqueZipFilename(stem: string, ext: string, used: Set<string>): string {
  const normalizedExt = (ext || 'bin').replace(/^\./, '').toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin'
  return `${uniqueZipFolderName(stem, used)}.${normalizedExt}`
}

export function uniqueDocxFilename(stem: string, used: Set<string>): string {
  return uniqueZipFilename(stem || 'letter', 'docx', used)
}

export function uniquePdfFilename(stem: string, used: Set<string>): string {
  return uniqueZipFilename(stem || 'letter', 'pdf', used)
}

export function isDocxBytes(data: Uint8Array): boolean {
  return data.length >= 4 && data[0] === 0x50 && data[1] === 0x4b
}

/** PDF files start with "%PDF". */
export function isPdfBytes(data: Uint8Array): boolean {
  return (
    data.length >= 4 &&
    data[0] === 0x25 &&
    data[1] === 0x50 &&
    data[2] === 0x44 &&
    data[3] === 0x46
  )
}

/** Build a ZIP of already-encoded files (deflate). */
export function zipFiles(files: { name: string; data: Uint8Array }[]): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0

  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8')
    const uncompressed = Buffer.from(file.data)
    const compressed = deflateRawSync(uncompressed)
    const crc = crc32(uncompressed)
    const local = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x03, 0x04]),
      u16(20),
      u16(0),
      u16(8),
      u16(0),
      u16(0),
      u32(crc),
      u32(compressed.length),
      u32(uncompressed.length),
      u16(name.length),
      u16(0),
      name,
      compressed,
    ])
    const central = Buffer.concat([
      Buffer.from([0x50, 0x4b, 0x01, 0x02]),
      u16(20),
      u16(20),
      u16(0),
      u16(8),
      u16(0),
      u16(0),
      u32(crc),
      u32(compressed.length),
      u32(uncompressed.length),
      u16(name.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      name,
    ])
    locals.push(local)
    centrals.push(central)
    offset += local.length
  }

  const centralDir = Buffer.concat(centrals)
  const eocd = Buffer.concat([
    Buffer.from([0x50, 0x4b, 0x05, 0x06]),
    u16(0),
    u16(0),
    u16(files.length),
    u16(files.length),
    u32(centralDir.length),
    u32(offset),
    u16(0),
  ])
  return Buffer.concat([...locals, centralDir, eocd])
}

const clean = (value: string) => value.replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim()

/**
 * File name (no extension) for one letter: client, date, bureau, "Dispute Letter"
 * ("Jane Doe - 2026-11-29 - Experian - Dispute Letter"), from a title like
 * "Jane Doe - Experian - 11-29-2026 RD 1 letter". The title date is already Eastern time.
 */
export function letterFileStem(title: string | null | undefined): string {
  const raw = clean(title || '')
  const match = raw.match(/^(.+?) - (.+?) - (\d{1,2})-(\d{1,2})-(\d{4})\b/)
  if (match) {
    const [, name, party, m, d, y] = match
    return `${name} - ${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')} - ${party} - Dispute Letter`
  }
  const base = raw.replace(/\s*(dispute\s+)?letter$/i, '').trim()
  return base ? `${base} - Dispute Letter` : 'Dispute Letter'
}

/** Download name for one letter PDF. */
export function letterPdfDownloadName(title: string | null | undefined): string {
  return `${letterFileStem(title)}.pdf`
}
