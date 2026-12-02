'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAdminShell } from '@/components/admin/AdminShell'
import { AUTO_NEXT_DELAY, isTyping, loadCallSequence, readAutoNext, writeAutoNext, type CallStep } from '@/lib/call-sequence'

/**
 * Previous / Next for the full file page, using the list the closer started from on the desk.
 * Returns the bar (null when this lead is not in a list) and a callback for after a call is logged.
 */
export function useCallSequence(id: string) {
  const router = useRouter()
  const { sidebarCollapsed } = useAdminShell()
  const [sequence, setSequence] = useState<CallStep[]>([])
  const [autoNext, setAutoNext] = useState(true)
  const [advancing, setAdvancing] = useState(false)
  const timer = useRef<number | null>(null)

  useEffect(() => {
    setSequence(loadCallSequence())
    setAutoNext(readAutoNext())
  }, [])

  const position = sequence.findIndex((step) => step.id === id)
  const next = position >= 0 ? sequence[position + 1] : undefined
  const previous = position > 0 ? sequence[position - 1] : undefined

  const go = useCallback((step: CallStep) => router.push(`/admin/pipeline/${step.id}`), [router])

  const cancel = useCallback(() => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = null
    setAdvancing(false)
  }, [])

  useEffect(() => cancel, [id, cancel])

  useEffect(() => {
    if (position < 0) return
    const onKey = (event: KeyboardEvent) => {
      if (isTyping(event.target) || event.metaKey || event.ctrlKey || event.altKey) return
      if (event.key === 'ArrowRight' && next) go(next)
      if (event.key === 'ArrowLeft' && previous) go(previous)
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [position, next, previous, go])

  useEffect(() => {
    if (next) router.prefetch(`/admin/pipeline/${next.id}`)
  }, [next, router])

  const afterCall = useCallback(() => {
    if (!autoNext || !next) return
    setAdvancing(true)
    timer.current = window.setTimeout(() => go(next), AUTO_NEXT_DELAY)
  }, [autoNext, next, go])

  function toggle() {
    const value = !autoNext
    setAutoNext(value)
    writeAutoNext(value)
    if (!value) cancel()
  }

  // Phones: pinned to the bottom, clear of the menu button. Desktop: sticks to the top, below the Menu button when the sidebar is hidden.
  const bar = position < 0 || sequence.length < 2 ? null : (
    <>
    <div className="h-28 md:hidden" aria-hidden />
    <nav
      aria-label="Call list"
      className={`fixed inset-x-0 bottom-0 z-40 flex flex-wrap items-center justify-between gap-x-2 border-t border-brand-border bg-brand-bg/95 px-4 pt-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] backdrop-blur md:sticky md:inset-auto md:mb-2 md:rounded-full md:border md:px-3 md:pb-2 ${sidebarCollapsed ? 'md:top-16' : 'md:top-4'}`}
    >
      <div className="flex min-w-0 items-center gap-1 text-xs text-brand-muted">
        <button
          type="button"
          onClick={() => previous && go(previous)}
          disabled={!previous}
          aria-label={previous ? `Previous: ${previous.business}` : 'No previous lead'}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-brand-text hover:bg-brand-bg-soft disabled:opacity-30"
        >
          <span aria-hidden>←</span>
        </button>
        <span className="truncate tabular-nums" aria-live="polite">
          {advancing && next ? `Call logged. Opening ${next.business}…` : `Lead ${position + 1} of ${sequence.length}`}
        </span>
        {advancing && (
          <button type="button" onClick={cancel} className="ml-1 min-h-11 shrink-0 font-semibold text-accent-ink hover:underline">Stay</button>
        )}
      </div>
      <div className="flex items-center gap-2">
        <label className="hidden min-h-11 cursor-pointer items-center gap-2 text-xs text-brand-muted md:inline-flex">
          <input type="checkbox" checked={autoNext} onChange={toggle} className="h-4 w-4 accent-[#1b1a17]" />
          Next lead after logging a call
        </label>
        {next && (
          <button
            type="button"
            onClick={() => go(next)}
            className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand-text px-4 text-sm font-semibold text-white hover:opacity-90"
          >
            <span className="max-w-[10rem] truncate md:max-w-[14rem]">Next: {next.business}</span>
            <span aria-hidden>→</span>
          </button>
        )}
      </div>
      <label className="inline-flex min-h-9 w-full cursor-pointer items-center gap-2 text-xs text-brand-muted md:hidden">
        <input type="checkbox" checked={autoNext} onChange={toggle} className="h-4 w-4 accent-[#1b1a17]" />
        Next lead after logging a call
      </label>
    </nav>
    </>
  )

  return { bar, afterCall }
}
