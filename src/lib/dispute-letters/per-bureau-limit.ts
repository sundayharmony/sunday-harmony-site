/**
 * Admin-only override for how many items go to each bureau in one round.
 * Without it, Round 1 sends every selected item (7 per letter) and Round 2+ sends one per bureau.
 * Client-safe: no server imports.
 */
export type PerBureauLimit = number | 'all'

export const PER_BUREAU_LIMIT_MAX = 50

export function parsePerBureauLimit(value: unknown): PerBureauLimit | null {
  if (value === 'all') return 'all'
  const n = typeof value === 'string' ? Number(value) : value
  if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) return null
  return Math.min(n, PER_BUREAU_LIMIT_MAX)
}

/** Fields the letters API reads; empty when the round's standard rule applies. */
export function perBureauPlanFields(limit: PerBureauLimit | null): Record<string, unknown> {
  if (limit === null) return {}
  if (limit === 'all') return { force_one_item_per_bureau: false }
  return { force_one_item_per_bureau: limit === 1, max_items_per_bureau: limit }
}
