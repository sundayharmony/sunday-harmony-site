/**
 * Formats a Postgres DATE ("2026-12-15") as written. `new Date('2026-12-15')` is UTC
 * midnight, which US browsers show as the day before; reading it in UTC keeps the day.
 * Full timestamps still format in the viewer's own zone.
 */
export function formatDateOnly(value: string): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
  return new Date(value).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    ...(dateOnly ? { timeZone: 'UTC' } : {}),
  })
}
