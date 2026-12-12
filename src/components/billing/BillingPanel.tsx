'use client'

import { useCallback, useEffect, useState } from 'react'
import StripeElementsProvider from '@/components/billing/StripeElementsProvider'
import EmbeddedSubscribeForm from '@/components/billing/EmbeddedSubscribeForm'
import {
  isFreeTier,
  TIER_LABELS,
  type PackageTier,
} from '@/lib/stripe-catalog'
import CreditRepairBillingPanel, {
  usesCreditRepairBilling,
} from '@/components/billing/CreditRepairBillingPanel'
import AdminBillingPackagePicker from '@/components/billing/AdminBillingPackagePicker'
import {
  currentBillingPackage,
  isCreditRepairPackage,
  isMarketingPackage,
  type BillingPackageKey,
} from '@/lib/billing-packages'

export type BillingPanelClient = {
  id: string
  name: string
  email?: string
  is_potential?: boolean
  package_tier: string
  monthly_price?: number
  billing_status?: string
  billing_model?: string | null
  lead_type?: string | null
  repair_fee_cents?: number | null
  repair_fee_paid_at?: string | null
  stripe_repair_invoice_id?: string | null
  stripe_customer_id?: string
  stripe_subscription_id?: string
  next_billing_date?: string | null
  last_payment_at?: string | null
}

type PaymentMethodRow = {
  id: string
  brand: string
  last4: string
  expMonth: number
  expYear: number
  isDefault: boolean
}

type BillingSnapshot = {
  drift?: string[]
  stripe?: {
    hasSubscription?: boolean
    subscriptionStatus?: string
  }
}

export default function BillingPanel({
  client,
  adminView = false,
  marketingOnly = false,
  canCancel = true,
  onUpdated,
}: {
  client: BillingPanelClient
  adminView?: boolean
  marketingOnly?: boolean
  /** False hides the cancel buttons (sales closers can't cancel; the API also blocks it). */
  canCancel?: boolean
  onUpdated?: () => void
}) {
  if (marketingOnly && usesCreditRepairBilling(client)) {
    return (
      <p className="text-sm text-brand-muted">
        This file is credit repair billing. An admin handles that from Credit & Funding.
      </p>
    )
  }
  if (usesCreditRepairBilling(client)) {
    return (
      <CreditRepairBillingPanel
        client={client}
        adminView={adminView}
        onUpdated={onUpdated}
      />
    )
  }
  return (
    <MarketingBillingPanel
      client={client}
      adminView={adminView}
      marketingOnly={marketingOnly}
      canCancel={canCancel}
      onUpdated={onUpdated}
    />
  )
}

function MarketingBillingPanel({
  client,
  adminView = false,
  marketingOnly = false,
  canCancel = true,
  onUpdated,
}: {
  client: BillingPanelClient
  adminView?: boolean
  marketingOnly?: boolean
  /** False hides the cancel buttons (sales closers can't cancel; the API also blocks it). */
  canCancel?: boolean
  onUpdated?: () => void
}) {
  const [packageKey, setPackageKey] = useState<BillingPackageKey>(currentBillingPackage(client))
  const [clientSecret, setClientSecret] = useState<string | null>(null)
  const [showPaymentForm, setShowPaymentForm] = useState(false)
  const [setupLoading, setSetupLoading] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodRow[]>([])
  const [cancelAtPeriodEnd, setCancelAtPeriodEnd] = useState(false)
  const [successMessage, setSuccessMessage] = useState('')
  const [drift, setDrift] = useState<string[]>([])
  const [stripeSubStatus, setStripeSubStatus] = useState<string | null>(null)

  const clientIdParam = adminView ? client.id : undefined

  const refreshPaymentMethods = useCallback(async () => {
    const q = adminView ? `?clientId=${encodeURIComponent(client.id)}` : ''
    try {
      const res = await fetch(`/api/billing/payment-methods${q}`)
      const data = await res.json().catch(() => ({}))
      if (res.ok && Array.isArray(data.paymentMethods)) {
        setPaymentMethods(data.paymentMethods)
      }
    } catch {
      setPaymentMethods([])
    }
  }, [adminView, client.id])

  const refreshAdminSnapshot = useCallback(async () => {
    if (!adminView) return
    try {
      const res = await fetch(`/api/admin/clients/billing-status?clientId=${encodeURIComponent(client.id)}`)
      const data: BillingSnapshot = await res.json().catch(() => ({}))
      if (!res.ok) {
        setDrift([])
        setStripeSubStatus(null)
        return
      }
      setDrift(Array.isArray(data.drift) ? data.drift : [])
      setStripeSubStatus(data.stripe?.subscriptionStatus || null)
    } catch {
      setDrift([])
      setStripeSubStatus(null)
    }
  }, [adminView, client.id])

  const loadSetupIntent = useCallback(async () => {
    if (client.is_potential) return
    setSetupLoading(true)
    setError('')
    try {
      const res = await fetch('/api/billing/setup-intent', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(clientIdParam ? { clientId: clientIdParam } : {}),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Could not start payment setup')
        setClientSecret(null)
        return
      }
      setClientSecret(data.clientSecret || null)
    } catch {
      setError('Could not load payment form')
    } finally {
      setSetupLoading(false)
    }
  }, [client.is_potential, clientIdParam])

  useEffect(() => {
    setPackageKey(currentBillingPackage(client))
  }, [client.package_tier, client.billing_model, client.lead_type])

  useEffect(() => {
    void refreshPaymentMethods()
  }, [refreshPaymentMethods, client.stripe_customer_id])

  useEffect(() => {
    void refreshAdminSnapshot()
  }, [refreshAdminSnapshot, client.stripe_subscription_id, client.package_tier, client.monthly_price])

  useEffect(() => {
    setCancelAtPeriodEnd(false)
    setShowPaymentForm(false)
    setClientSecret(null)
    setSuccessMessage('')
    setError('')
  }, [client.id, client.stripe_subscription_id, client.is_potential, client.package_tier])

  const billingLink = `${typeof window !== 'undefined' ? window.location.origin : ''}/dashboard/billing`

  const runCancel = async (action: 'cancel_at_period_end' | 'resume' | 'cancel_immediately') => {
    setBusy(action)
    setError('')
    try {
      const res = await fetch('/api/billing/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(clientIdParam ? { clientId: clientIdParam } : {}),
          action,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Action failed')
        return
      }
      if (data.subscription && typeof data.subscription.cancel_at_period_end === 'boolean') {
        setCancelAtPeriodEnd(data.subscription.cancel_at_period_end)
      }
      onUpdated?.()
    } finally {
      setBusy(null)
    }
  }

  const openPaymentForm = () => {
    setShowPaymentForm(true)
    if (!clientSecret) void loadSetupIntent()
  }

  const marketingTier: PackageTier = isMarketingPackage(packageKey)
    ? packageKey
    : ((client.package_tier as PackageTier) || 'spark')
  const clientOnFree = isFreeTier(client.package_tier) && !isCreditRepairPackage(packageKey)

  const runChangePlan = async () => {
    if (!client.stripe_subscription_id?.trim() || !isMarketingPackage(packageKey)) return
    setBusy('change_plan')
    setError('')
    setSuccessMessage('')
    try {
      const res = await fetch('/api/billing/change-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(clientIdParam ? { clientId: clientIdParam } : {}),
          tier: marketingTier,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Plan change failed')
        return
      }
      setSuccessMessage('Plan updated in Stripe.')
      onUpdated?.()
      void refreshAdminSnapshot()
    } finally {
      setBusy(null)
    }
  }

  const runAdminSavePlan = async () => {
    setBusy('admin_plan')
    setError('')
    setSuccessMessage('')
    try {
      const res = await fetch('/api/admin/clients/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: client.id,
          tier: packageKey,
          hasSubscription: Boolean(client.stripe_subscription_id?.trim()) && isMarketingPackage(packageKey),
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Could not save plan')
        return
      }
      setSuccessMessage(typeof data.message === 'string' ? data.message : 'Plan saved.')
      onUpdated?.()
      void refreshAdminSnapshot()
    } finally {
      setBusy(null)
    }
  }

  const runAdminActivateBilling = async () => {
    setBusy('admin_activate')
    setError('')
    setSuccessMessage('')
    try {
      const res = await fetch('/api/admin/clients/billing/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: client.id,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Could not activate billing')
        return
      }
      setSuccessMessage(typeof data.message === 'string' ? data.message : 'Billing activated.')
      onUpdated?.()
      void refreshAdminSnapshot()
    } finally {
      setBusy(null)
    }
  }

  const runAdminStartSubscription = async () => {
    setBusy('admin_start')
    setError('')
    setSuccessMessage('')
    try {
      const res = await fetch('/api/admin/clients/billing/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientId: client.id,
          tier: marketingTier,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Could not start subscription')
        return
      }
      setSuccessMessage(typeof data.message === 'string' ? data.message : 'Subscription started.')
      onUpdated?.()
      void refreshAdminSnapshot()
    } finally {
      setBusy(null)
    }
  }

  const setDefaultCard = async (paymentMethodId: string) => {
    const res = await fetch('/api/billing/payment-methods', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...(clientIdParam ? { clientId: clientIdParam } : {}),
        paymentMethodId,
      }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) {
      setError(typeof data.error === 'string' ? data.error : 'Could not update default card')
      return
    }
    setSuccessMessage('Default card updated.')
    void refreshPaymentMethods()
  }

  const planDirty = packageKey !== currentBillingPackage(client)
  const hasSubscription = Boolean(client.stripe_subscription_id?.trim())
  const hasCards = paymentMethods.length > 0
  const showAdminSave = adminView && planDirty
  const showAdminActivate =
    adminView && Boolean(client.is_potential) && isMarketingPackage(packageKey)
  const showAdminStart =
    adminView &&
    !client.is_potential &&
    isMarketingPackage(packageKey) &&
    !isFreeTier(marketingTier) &&
    !hasSubscription

  const ensureStripeCustomer = async () => {
    setBusy('customer')
    setError('')
    try {
      const res = await fetch('/api/admin/stripe/customer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: client.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Failed to link Stripe customer')
        return
      }
      onUpdated?.()
    } finally {
      setBusy(null)
    }
  }

  const syncFromStripe = async () => {
    setBusy('sync')
    setError('')
    try {
      const res = await fetch('/api/admin/stripe/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clientId: client.id }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        setError(typeof data.error === 'string' ? data.error : 'Sync failed')
        return
      }
      onUpdated?.()
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-4 text-sm">
      {error && (
        <div className="p-2 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs">{error}</div>
      )}

      {successMessage && (
        <div className="p-2 rounded-lg bg-green-50 border border-green-200 text-green-800 text-xs">{successMessage}</div>
      )}

      {clientOnFree && (
        <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs text-blue-900">
          <strong>Free testing tier</strong> — full dashboard access with no Stripe subscription or card required.
        </div>
      )}

      {adminView && drift.length > 0 && (
        <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900 space-y-1">
          <div className="font-bold uppercase tracking-[0.08em] text-[10px]">Needs sync check</div>
          {drift.map(item => (
            <div key={item}>• {item}</div>
          ))}
        </div>
      )}

      <div className="text-xs text-brand-muted space-y-1">
        <div>Payment status: <span className="font-semibold text-brand-text">{client.billing_status || 'not_started'}</span></div>
        {adminView && stripeSubStatus && (
          <div>Stripe status: <span className="font-semibold text-brand-text">{stripeSubStatus}</span></div>
        )}
        {cancelAtPeriodEnd && client.next_billing_date && (
          <div className="text-amber-800 font-semibold">
            Cancels on {new Date(client.next_billing_date).toLocaleDateString()}
          </div>
        )}
        {!cancelAtPeriodEnd && client.next_billing_date && (
          <div>Next billing: {new Date(client.next_billing_date).toLocaleDateString()}</div>
        )}
        {client.last_payment_at && (
          <div>Last payment: {new Date(client.last_payment_at).toLocaleDateString()}</div>
        )}
      </div>

      {client.is_potential && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
          {adminView
            ? 'Potential client — save plan changes first, then click Activate billing.'
            : 'Your account is not yet activated for billing. Your admin will activate it when ready.'}
        </p>
      )}

      {adminView && (
        <div className="rounded-lg border border-brand-border bg-neutral-50 p-3 space-y-2">
          <p className="text-xs text-brand-muted">
            Card details must be entered by the client on their dashboard (PCI). Copy this link for them:
          </p>
          <div className="flex gap-2">
            <input
              readOnly
              value={billingLink}
              className="flex-1 text-xs py-1.5 px-2 rounded border border-brand-border bg-white"
            />
            <button
              type="button"
              onClick={() => void navigator.clipboard.writeText(billingLink)}
              className="px-3 py-1.5 rounded-lg bg-accent-soft text-accent text-xs font-semibold"
            >
              Copy
            </button>
          </div>
          {!client.stripe_customer_id?.trim() && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void ensureStripeCustomer()}
              className="w-full py-2 rounded-lg bg-brand-text text-white text-xs font-bold disabled:opacity-50"
            >
              {busy === 'customer' ? 'Working…' : 'Create / link Stripe customer'}
            </button>
          )}
        </div>
      )}

      <div>
        {adminView ? (
          <div className="mb-2">
            <AdminBillingPackagePicker
              selected={packageKey}
              onSelect={setPackageKey}
              disabled={busy !== null}
              marketingOnly={marketingOnly}
            />
          </div>
        ) : (
          <>
            <div className="text-[10px] font-bold uppercase text-brand-dim mb-2">Current plan</div>
            <div className="text-sm font-semibold text-brand-text">
              {TIER_LABELS[client.package_tier as PackageTier] || client.package_tier}
            </div>
          </>
        )}

        {showAdminSave && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() =>
              void (hasSubscription && isMarketingPackage(packageKey)
                ? runChangePlan()
                : runAdminSavePlan())
            }
            className="mt-2 px-3 py-2 rounded-lg bg-accent text-white text-xs font-bold disabled:opacity-50"
          >
            {busy === 'admin_plan' || busy === 'change_plan'
              ? 'Saving…'
              : hasSubscription && isMarketingPackage(packageKey)
                ? 'Save plan (updates Stripe)'
                : isCreditRepairPackage(packageKey)
                  ? 'Switch to credit repair'
                  : 'Save plan'}
          </button>
        )}
        {showAdminActivate && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void runAdminActivateBilling()}
            className="mt-2 w-full px-3 py-2 rounded-lg bg-brand-text text-white text-xs font-bold disabled:opacity-50"
          >
            {busy === 'admin_activate' ? 'Activating…' : `Activate billing — ${TIER_LABELS[marketingTier]}`}
          </button>
        )}
        {showAdminStart && (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => void runAdminStartSubscription()}
            className="mt-2 w-full px-3 py-2 rounded-lg bg-white border border-accent text-accent text-xs font-bold disabled:opacity-50"
          >
            {busy === 'admin_start' ? 'Starting…' : 'Start subscription'}
          </button>
        )}
        {showAdminStart && !hasCards && (
          <p className="mt-2 text-xs text-brand-muted">
            No card on file yet. Ask the client to add a card on their billing page.
          </p>
        )}
      </div>

      {!adminView && !client.is_potential && !clientOnFree && (
        <div className="rounded-lg border border-brand-border bg-white p-4">
          <div className="text-[10px] font-bold uppercase text-brand-dim mb-3">
            {adminView ? 'Card details (client-managed)' : 'Payment method'}
          </div>
          {!showPaymentForm ? (
            <button
              type="button"
              onClick={openPaymentForm}
              className="w-full py-2 rounded-lg bg-accent-soft text-accent text-xs font-bold border border-accent"
            >
              {adminView ? 'Open secure card form (client only)' : 'Add or update card'}
            </button>
          ) : (
            <>
              {setupLoading && <p className="text-xs text-brand-dim">Loading secure payment form…</p>}
              {!setupLoading && clientSecret && (
                <StripeElementsProvider clientSecret={clientSecret}>
                  <EmbeddedSubscribeForm
                    clientId={clientIdParam}
                    onSuccess={() => {
                      setSuccessMessage('Card saved.')
                      void refreshPaymentMethods()
                      setShowPaymentForm(false)
                      setClientSecret(null)
                    }}
                    onError={setError}
                  />
                </StripeElementsProvider>
              )}
            </>
          )}
        </div>
      )}

      {paymentMethods.length > 0 && (
        <div>
          <div className="text-[10px] font-bold uppercase text-brand-dim mb-2">Cards on file</div>
          <ul className="space-y-1.5">
            {paymentMethods.map(pm => (
              <li
                key={pm.id}
                className="flex items-center justify-between py-2 px-3 rounded-lg bg-gray-50 border border-brand-border text-xs"
              >
                <span>
                  {pm.brand} •••• {pm.last4}
                  {pm.isDefault && (
                    <span className="ml-2 text-[10px] font-bold text-accent uppercase">Default</span>
                  )}
                </span>
                {!pm.isDefault && (
                  <button
                    type="button"
                    className="text-accent font-semibold"
                    onClick={() => void setDefaultCard(pm.id)}
                  >
                    Make default
                  </button>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {adminView && client.stripe_subscription_id?.trim() && !clientOnFree && (
        <div className="flex flex-wrap gap-2 pt-2 border-t border-brand-border">
          {canCancel && !cancelAtPeriodEnd && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runCancel('cancel_at_period_end')}
              className="px-2 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-[10px] font-bold text-amber-900 disabled:opacity-50"
            >
              Cancel at period end
            </button>
          )}
          {cancelAtPeriodEnd && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void runCancel('resume')}
              className="px-2 py-1.5 rounded-lg bg-green-50 border border-green-200 text-[10px] font-bold text-green-900 disabled:opacity-50"
            >
              Resume subscription
            </button>
          )}
          {canCancel && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => {
                if (!window.confirm('Cancel subscription immediately?')) return
                void runCancel('cancel_immediately')
              }}
              className="px-2 py-1.5 rounded-lg bg-red-50 border border-red-200 text-[10px] font-bold text-red-800 disabled:opacity-50"
            >
              Cancel now
            </button>
          )}
          {adminView && (
            <button
              type="button"
              disabled={busy !== null}
              onClick={() => void syncFromStripe()}
              className="px-2 py-1.5 rounded-lg bg-white border border-brand-border text-[10px] font-semibold disabled:opacity-50"
            >
              {busy === 'sync' ? '…' : 'Refresh from Stripe'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
