import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { isNegativeTradeline } from '../dispute-letters/bureau-coverage'
import { classifyMismatchKind } from '../dispute-letters/cross-bureau'
import { isCleanProfileRemovalTarget } from '../dispute-letters/dispute-selection'
import { healthFromStoredReport, HEALTH_RULES_VERSION } from '../dispute-letters/stored-report-health'
import type { ParsedReport, Tradeline } from '../dispute-letters/types'

// Fake data only.
function tl(partial: Partial<Tradeline>): Tradeline {
  return {
    id: 't1',
    creditor: 'TEST BANK',
    account_tu: '',
    account_exp: '',
    account_eqf: '',
    account_type: '',
    status: '',
    balance: '',
    past_due: '',
    remarks: '',
    credit_limit: '',
    high_credit: '',
    date_opened: '',
    date_of_first_delinquency: '',
    last_reported: '',
    payment_history: '',
    monthly_payment: '',
    bureaus: ['TUC'],
    is_collection: false,
    selected: false,
    dispute_reason: '',
    analysis_notes: '',
    suggested_dispute_reason: '',
    dispute_bureaus: ['TUC'],
    dispute_furnisher: false,
    legal_flags: [],
    repair_priority: 'none',
    item_category: '',
    ...partial,
  }
}

describe('positive accounts stay positive', () => {
  it('ignores an all-zero late count', () => {
    const row = tl({ status: 'Open. As Agreed', payment_history: 'Times late 30/60/90: 0/0/0', bureaus: ['TUC', 'EXP'] })
    assert.equal(classifyMismatchKind(row).kind, 'other')
    assert.equal(isNegativeTradeline(tl({ status: 'Open. Times late 30/60/90: 0/0/0' })), false)
    assert.equal(isNegativeTradeline(tl({ status: 'Open. Times late 30/60/90: 1/0/0' })), true)
  })

  it('does not mark a closed paid-as-agreed account for removal', () => {
    const row = tl({
      status: 'Closed. As Agreed',
      remarks: 'Closed Or Paid',
      past_due: '$0.00',
      balance: '$0.00',
      legal_flags: ['closed_account', 'obsolete_negative', 'closed_derogatory'],
    })
    assert.equal(isCleanProfileRemovalTarget(row), false)
    assert.equal(isCleanProfileRemovalTarget(tl({ status: 'Paid, Closed. Late 30 Days' })), true)
  })

  it('re-scores saved health from older rules', () => {
    const report = {
      tradelines: [tl({})],
      credit_health: { scores: {}, total_accounts: 1, negative_count: 1, collection_count: 0, high_priority_count: 0 },
    } as unknown as ParsedReport
    assert.equal(healthFromStoredReport('s1', report), null)
    report.credit_health.rules_version = HEALTH_RULES_VERSION
    assert.ok(healthFromStoredReport('s1', report))
  })
})
