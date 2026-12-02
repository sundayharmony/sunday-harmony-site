import type { CallTalkingPoints } from '@/lib/icp-audit'

/** The audit, boiled down for a cold call. */
export default function TalkingPoints({ points }: { points: CallTalkingPoints | null | undefined }) {
  if (!points || (!points.opener && points.points.length === 0)) return null
  return (
    <section className="rounded-2xl border border-accent/40 bg-accent-soft/40 p-4" aria-labelledby="talking-points-title">
      <div className="flex items-baseline justify-between gap-3">
        <p id="talking-points-title" className="text-[11px] font-bold uppercase tracking-[0.14em] text-accent-ink">Talking points</p>
        {points.overall != null && <p className="text-xs tabular-nums text-brand-muted">Audit score {points.overall}/100</p>}
      </div>
      {points.opener && <p className="mt-2 text-sm font-semibold leading-6 text-brand-text">“{points.opener}”</p>}
      {points.points.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm leading-6 text-brand-text">
          {points.points.map((point) => <li key={point}>{point}</li>)}
        </ul>
      )}
      {points.strength && <p className="mt-2 text-sm text-brand-muted"><span className="font-semibold text-brand-text">Compliment:</span> {points.strength}</p>}
      <p className="mt-2 text-sm text-brand-muted"><span className="font-semibold text-brand-text">Suggest:</span> {points.pitch}. Offer the free 30-minute call to walk through it.</p>
    </section>
  )
}
