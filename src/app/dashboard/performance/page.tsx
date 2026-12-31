'use client'

import Link from 'next/link'
import { useState, useEffect } from 'react'
import { clientFacingPackageSummary } from '@/lib/billing-packages'

interface ActivityEntry {
  id: string
  action: string
  entity_type: string
  details?: string
  created_at: string
}

interface ClientData {
  id: string
  name: string
  business: string
  package_tier: string
  monthly_price: number
  start_date: string
  status: string
  billing_model?: string | null
  lead_type?: string | null
  repair_fee_cents?: number | null
}

const categoryColors: Record<string, string> = {
  'Social Media': '#525252',
  'Local SEO': '#404040',
  SEO: '#404040',
  Reputation: '#737373',
  Email: '#525252',
  Website: '#404040',
  Strategy: '#737373',
  General: '#a3a3a3',
}

function guessCategory(action: string): string {
  const lower = action.toLowerCase()
  if (lower.includes('social') || lower.includes('post') || lower.includes('instagram') || lower.includes('facebook')) return 'Social Media'
  if (lower.includes('seo') || lower.includes('keyword') || lower.includes('ranking')) return 'SEO'
  if (lower.includes('google business') || lower.includes('local')) return 'Local SEO'
  if (lower.includes('review') || lower.includes('reputation')) return 'Reputation'
  if (lower.includes('email') || lower.includes('campaign') || lower.includes('newsletter')) return 'Email'
  if (lower.includes('website') || lower.includes('speed') || lower.includes('page')) return 'Website'
  if (lower.includes('strategy') || lower.includes('call') || lower.includes('plan')) return 'Strategy'
  return 'General'
}

export default function PerformancePage() {
  const [client, setClient] = useState<ClientData | null>(null)
  const [activities, setActivities] = useState<ActivityEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  const [activityError, setActivityError] = useState(false)

  useEffect(() => {
    async function fetchData() {
      try {
        const [clientRes, activityRes] = await Promise.all([
          fetch('/api/dashboard/profile'),
          fetch('/api/dashboard/activity'),
        ])
        if (clientRes.ok) setClient(await clientRes.json())
        if (activityRes.ok) setActivities(await activityRes.json())
        if (!clientRes.ok || !activityRes.ok) setLoadError(true)
        if (!activityRes.ok) setActivityError(true)
      } catch {
        setLoadError(true)
        setActivityError(true)
      } finally {
        setLoading(false)
      }
    }
    fetchData()
  }, [])

  const daysSinceStart = client && client.start_date
    ? Math.floor((Date.now() - new Date(client.start_date).getTime()) / 86400000)
    : 0
  const summary = client ? clientFacingPackageSummary(client) : null

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="text-brand-muted text-sm">Loading...</div>
      </div>
    )
  }

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-serif text-3xl font-extrabold text-brand-text mb-2">Performance</h1>
        <p className="text-sm text-brand-muted">Track your marketing results and recent activity.</p>
        {loadError && (
          <p role="alert" className="mt-3 text-sm text-brand-red">
            We couldn&rsquo;t load all of your performance details. Refresh to try again.
          </p>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
        <div className="bg-white border border-brand-border rounded-xl p-4">
          <div className="text-[10px] font-bold uppercase tracking-wide text-brand-dim mb-1">Package</div>
          <div className="text-lg font-extrabold text-brand-text">
            {summary?.packageLabel || '—'}
          </div>
        </div>
        <div className="bg-white border border-brand-border rounded-xl p-4">
          <div className="text-[10px] font-bold uppercase tracking-wide text-brand-dim mb-1">Days Active</div>
          <div className="text-lg font-extrabold text-brand-text">{daysSinceStart}</div>
        </div>
        <div className="bg-white border border-brand-border rounded-xl p-4">
          <div className="text-[10px] font-bold uppercase tracking-wide text-brand-dim mb-1">{summary?.investmentLabel || 'Monthly Investment'}</div>
          <div className="text-lg font-extrabold text-brand-text">
            {summary?.investmentValue || '—'}
          </div>
        </div>
        <div className="bg-white border border-brand-border rounded-xl p-4">
          <div className="text-[10px] font-bold uppercase tracking-wide text-brand-dim mb-1">Activities Logged</div>
          <div className="text-lg font-extrabold text-accent">{activities.length}</div>
        </div>
      </div>

      {/* Analytics Coming Soon */}
      <div className="bg-white border border-brand-border rounded-2xl p-8 mb-6 text-center">
        <div className="text-4xl mb-3">📊</div>
        <h2 className="text-lg font-bold text-brand-text mb-2">Analytics Dashboard Coming Soon</h2>
        <p className="text-sm text-brand-muted max-w-md mx-auto mb-4">
          We&rsquo;re setting up integrations with Google Analytics, Google Business Profile, and social media insights so you can see real-time performance data here.
        </p>
        <p className="text-xs text-brand-dim">
          In the meantime, check your monthly reports in{' '}
          <Link href="/dashboard/messages" className="text-accent hover:underline font-semibold">
            Messages
          </Link>{' '}
          or ask your team for an update.
        </p>
      </div>

      {/* Activity Log */}
      <div className="bg-white border border-brand-border rounded-2xl p-6">
        <h2 className="text-base font-bold text-brand-text mb-4">Activity Log</h2>
        <p className="text-xs text-brand-muted mb-4">Recent work your Sunday Harmony team has done for your business.</p>

        {activities.length > 0 ? (
          <div className="space-y-3">
            {activities.map((item) => {
              const category = guessCategory(item.action)
              const catColor = categoryColors[category] || '#6b7280'
              return (
                <div key={item.id} className="flex items-start gap-4 p-3 rounded-lg bg-gray-50 border border-brand-border">
                  <div className="text-xs text-brand-dim whitespace-nowrap pt-0.5">
                    {item.created_at ? new Date(item.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—'}
                  </div>
                  <div className="flex-1">
                    <p className="text-sm text-brand-text">{item.action}</p>
                    {item.details && (
                      <p className="text-xs text-brand-muted mt-0.5">{item.details}</p>
                    )}
                  </div>
                  <span
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap"
                    style={{
                      color: catColor,
                      background: `${catColor}15`,
                      border: `1px solid ${catColor}30`,
                    }}
                  >
                    {category}
                  </span>
                </div>
              )
            })}
          </div>
        ) : (
          <div className="text-center py-8">
            <div className="text-3xl mb-2">📋</div>
            <p className="text-sm text-brand-muted">{activityError ? 'Activity couldn\u2019t be loaded.' : 'No activity logged yet.'}</p>
            <p className="text-xs text-brand-dim mt-1">
              Your Sunday Harmony team will log work here as your campaign progresses.
            </p>
          </div>
        )}
      </div>

      {/* Help Card */}
      <div className="mt-6 bg-accent-soft border border-accent rounded-xl p-4 text-center">
        <p className="text-sm text-brand-muted">
          Want a performance update?{' '}
          <Link href="/dashboard/messages" className="text-accent hover:underline font-semibold">
            Send us a message
          </Link>{' '}
          and we&rsquo;ll send you a detailed report.
        </p>
      </div>
    </div>
  )
}
