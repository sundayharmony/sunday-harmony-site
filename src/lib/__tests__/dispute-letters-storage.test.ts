import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { buildLetterPackageZipObjectPath, disputeLetterRoundIndex, disputeLettersZipDownloadName, isValidLetterPackageZipStoragePath, validateDisputeReportFile } from '../dispute-letters-storage'

describe('validateDisputeReportFile', () => {
  it('accepts PDF under size limit', () => {
    const r = validateDisputeReportFile('application/pdf', 1024, 'report.pdf')
    assert.equal(r.ok, true)
  })

  it('rejects oversize files', () => {
    const r = validateDisputeReportFile('application/pdf', 60 * 1024 * 1024, 'big.pdf')
    assert.equal(r.ok, false)
    if (!r.ok) assert.match(r.error, /too large/i)
  })

  it('rejects unsupported extensions', () => {
    const r = validateDisputeReportFile('application/octet-stream', 100, 'file.exe')
    assert.equal(r.ok, false)
  })

  it('accepts HTML by extension', () => {
    const r = validateDisputeReportFile('application/octet-stream', 500, 'report.html')
    assert.equal(r.ok, true)
    if (r.ok) assert.equal(r.effectiveMime, 'text/html')
  })

  it('accepts TXT by extension', () => {
    const r = validateDisputeReportFile('application/octet-stream', 500, 'report.txt')
    assert.equal(r.ok, true)
    if (r.ok) assert.equal(r.effectiveMime, 'text/plain')
  })

  it('rejects a declared type that conflicts with the file extension', () => {
    const r = validateDisputeReportFile('image/png', 500, 'report.txt')
    assert.equal(r.ok, false)
  })
})

describe('disputeLettersZipDownloadName', () => {
  it('uses consumer name with round suffix', () => {
    assert.equal(disputeLettersZipDownloadName('Jane Doe', 1, new Date('2026-12-14T03:00:00Z')), 'Jane Doe - 2026-12-13 - Round 1 - Dispute Letters.zip')
    assert.equal(disputeLettersZipDownloadName('Jane Doe', 3, new Date('2026-12-14T03:00:00Z')), 'Jane Doe - 2026-12-13 - Round 3 - Dispute Letters.zip')
  })

  it('falls back when name is missing', () => {
    assert.equal(disputeLettersZipDownloadName('', 1, new Date('2026-12-14T03:00:00Z')), 'Client - 2026-12-13 - Round 1 - Dispute Letters.zip')
  })

  it('names later sessions as round 2+', () => {
    assert.equal(disputeLettersZipDownloadName('Jane Doe', 2, new Date('2026-12-13T15:00:00Z')), 'Jane Doe - 2026-12-13 - Round 2 - Dispute Letters.zip')
    assert.equal(
      disputeLetterRoundIndex(
        [
          { id: 'new', created_at: '2026-09-12T00:00:00Z' },
          { id: 'old', created_at: '2026-08-01T00:00:00Z' },
        ],
        'new'
      ),
      2
    )
  })
})

describe('letter package ZIP storage paths', () => {
  it('builds a packages/ object path under the session', () => {
    const sessionId = '11111111-2222-3333-4444-555555555555'
    const packageId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee'
    const path = buildLetterPackageZipObjectPath(sessionId, packageId, 2)
    assert.equal(path, `sessions/${sessionId}/packages/${packageId}-v2.zip`)
    assert.equal(isValidLetterPackageZipStoragePath(path, sessionId), true)
  })

  it('rejects paths outside the session packages folder', () => {
    const sessionId = '11111111-2222-3333-4444-555555555555'
    assert.equal(
      isValidLetterPackageZipStoragePath(`sessions/${sessionId}/letters/x.zip`, sessionId),
      false
    )
  })
})
