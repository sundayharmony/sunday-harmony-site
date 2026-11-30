/**
 * Reports read before 2026-11-24 kept the card's balance in the account name
 * ("FST PREMIE $800.00 A": amount plus the chevron icon read as a letter). The reader is
 * fixed; this cleans names in analyses saved before that, wherever they are loaded.
 */
const TRAILING_AMOUNT = /\s+\$[0-9,]+\.[0-9]{2}(?:\s*[A-Za-z])?\s*$/

export function cleanCreditorName(name: string): string {
  return TRAILING_AMOUNT.test(name) ? name.replace(TRAILING_AMOUNT, '').trim() : name
}

const NAME_KEYS = new Set(['creditor', 'creditor_name'])

/** Clean every saved account name in a report or analysis object (returns a copy only if changed). */
export function cleanCreditorNames<T>(value: T): T {
  if (Array.isArray(value)) {
    let changed = false
    const out = value.map((entry) => {
      const next = cleanCreditorNames(entry)
      if (next !== entry) changed = true
      return next
    })
    return (changed ? out : value) as T
  }
  if (!value || typeof value !== 'object') return value
  let changed = false
  const out: Record<string, unknown> = {}
  for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
    const next =
      NAME_KEYS.has(key) && typeof entry === 'string' ? cleanCreditorName(entry) : cleanCreditorNames(entry)
    if (next !== entry) changed = true
    out[key] = next
  }
  return (changed ? out : value) as T
}
