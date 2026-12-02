/**
 * The list a closer is calling through, shared by the lead drawer and the full file page.
 * Kept in sessionStorage so "Open full file" keeps Previous/Next; per tab, gone when the tab closes.
 */

export type CallStep = { id: string; business: string }

const SEQUENCE_KEY = 'sh-call-sequence'
const AUTO_NEXT_KEY = 'sh-lead-drawer-auto-next'

/** How long "Call logged. Opening …" shows before the next lead opens. */
export const AUTO_NEXT_DELAY = 1200

export function saveCallSequence(steps: CallStep[]): void {
  try {
    if (steps.length) window.sessionStorage.setItem(SEQUENCE_KEY, JSON.stringify(steps.map(({ id, business }) => ({ id, business }))))
    else window.sessionStorage.removeItem(SEQUENCE_KEY)
  } catch {}
}

export function loadCallSequence(): CallStep[] {
  try {
    const parsed: unknown = JSON.parse(window.sessionStorage.getItem(SEQUENCE_KEY) || '[]')
    return Array.isArray(parsed)
      ? parsed.filter((step): step is CallStep => typeof step?.id === 'string' && typeof step?.business === 'string')
      : []
  } catch {
    return []
  }
}

export function readAutoNext(): boolean {
  try {
    return window.localStorage.getItem(AUTO_NEXT_KEY) !== 'off'
  } catch {
    return true
  }
}

export function writeAutoNext(value: boolean): void {
  try {
    window.localStorage.setItem(AUTO_NEXT_KEY, value ? 'on' : 'off')
  } catch {}
}

/** Arrow keys move between leads only when the closer is not typing. */
export function isTyping(target: EventTarget | null): boolean {
  const el = target as HTMLElement | null
  return Boolean(el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)))
}

/** US number as +1XXXXXXXXXX, or null if it isn't a 10-digit US number. */
export function usE164(phone: string): string | null {
  const digits = phone.replace(/\D/g, '')
  const ten = digits.length === 11 && digits.startsWith('1') ? digits.slice(1) : digits
  return ten.length === 10 ? `+1${ten}` : null
}

/** Opens the Google Voice web dialer with the number filled in (the signed-in Voice account calls). */
export function googleVoiceUrl(phone: string): string | null {
  const e164 = usE164(phone)
  return e164 ? `https://voice.google.com/u/0/calls?a=nc,${encodeURIComponent(e164)}` : null
}
