import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { planForLetter } from '../dispute-letters/dispute-lifecycle-db'

const tu = { id: 'p-tu', letter_type: 'bureau_transunion', recipient_name: 'TransUnion LLC' }
const ex = { id: 'p-ex', letter_type: 'bureau_experian', recipient_name: 'Experian' }
const fu = { id: 'p-fu', letter_type: 'furnisher', recipient_name: 'SAMPLE BANK CORP' }

describe('planForLetter', () => {
  it('uses the plan id when it still exists', () => {
    assert.equal(planForLetter({ plan_id: 'p-ex', title: 'Pat Doe - TransUnion - 01-02-2026 RD 1 letter' }, [tu, ex])?.id, 'p-ex')
  })

  it('finds the bureau plan by title after plans were re-saved with new ids', () => {
    assert.equal(planForLetter({ plan_id: 'gone', title: 'Pat Doe - TransUnion - 01-02-2026 RD 1 letter' }, [tu, ex, fu])?.id, 'p-tu')
    assert.equal(planForLetter({ plan_id: 'gone', title: 'Experian — 3 item(s)' }, [tu, ex])?.id, 'p-ex')
  })

  it('finds a furnisher plan by its name in the title', () => {
    assert.equal(planForLetter({ plan_id: 'gone', title: 'SAMPLE BANK CORP — 1 item(s)' }, [tu, fu])?.id, 'p-fu')
  })

  it('does not guess between two plans for the same bureau', () => {
    const tu2 = { ...tu, id: 'p-tu2', recipient_name: 'TransUnion LLC (letter 2 of 2)' }
    assert.equal(planForLetter({ plan_id: 'gone', title: 'TransUnion LLC — 4 item(s)' }, [tu, tu2]), undefined)
  })

  it('does not fall back to another bureau', () => {
    assert.equal(planForLetter({ plan_id: 'gone', title: 'Pat Doe - Equifax - 01-02-2026 RD 1 letter' }, [tu, ex]), undefined)
  })

  it('uses the only plan when the title names nothing', () => {
    assert.equal(planForLetter({ plan_id: 'gone', title: 'Dispute letter' }, [fu])?.id, 'p-fu')
  })
})
