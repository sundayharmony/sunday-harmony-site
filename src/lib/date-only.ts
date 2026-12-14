/**
 * Formats a Postgres DATE ("2026-12-15") as written. `new Date('2026-12-15')` is UTC
 * midnight, which US browsers show as the day before; reading it in UTC keeps the day.
 * Full timestamps still format in the viewer's own zone.
 */
export function formatDateOnly(value: string, month: 'short' | 'long' = 'short'): string {
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(value)
  return new Date(value).toLocaleDateString('en-US', {
    month,
    day: 'numeric',
    year: 'numeric',
    ...(dateOnly ? { timeZone: 'UTC' } : {}),
  })
}

/**
 * Today's date ("YYYY-MM-DD") on the viewer's own calendar. `toISOString()` gives the UTC
 * date, which is already tomorrow in the US every evening.
 */
export function todayDateOnly(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

/**
 * Today's date ("YYYY-MM-DD") in New York, for dates the server stamps on agreements and
 * signatures. The server runs in UTC, where it is already tomorrow every US evening.
 */
export function easternToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/New_York',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}
