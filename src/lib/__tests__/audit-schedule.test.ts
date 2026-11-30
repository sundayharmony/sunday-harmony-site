import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { auditSenderStatus, type AuditSendLog } from '../outreach/audit-schedule'

const send = (leadId: string, step: number, sentAt: string, status = 'sent'): AuditSendLog => ({ leadId, step, status, sentAt })

describe('auditSenderStatus', () => {
  it('counts sequence steps by latest step and replies', () => {
    const rows = [
      send('a', 1, '2026-11-24T15:00:00Z'),
      send('a', 2, '2026-11-27T15:00:00Z'),
      send('b', 1, '2026-11-24T15:00:00Z'),
      send('c', 1, '2026-11-24T15:00:00Z', 'failed'),
    ]
    const status = auditSenderStatus(rows, new Set(['b']), new Date('2026-11-30T17:00:00Z')) // Mon
    assert.deepEqual(status.steps, [1, 1, 0])
    assert.equal(status.leadsEmailed, 2)
    assert.equal(status.leadsReplied, 1)
    assert.equal(status.state, 'waiting')
    assert.equal(status.nextSendDay, 'Tue, Dec 1')
    assert.equal(status.cap, 117) // two earlier send days: 75 * 1.25^2
  })

  it('reports sending, today count and cap on a send day', () => {
    const rows = [send('a', 1, '2026-11-24T15:00:00Z'), send('b', 1, '2026-12-01T15:00:00Z')]
    const status = auditSenderStatus(rows, new Set(), new Date('2026-12-01T18:00:00Z')) // Tue
    assert.equal(status.state, 'sending')
    assert.equal(status.sentToday, 1)
    assert.equal(status.cap, 94)
    assert.equal(status.nextSendDay, 'Tue, Dec 1')
  })

  it('pauses when the last send day bounced over 3%', () => {
    const rows = Array.from({ length: 20 }, (_, i) => send(`l${i}`, 1, '2026-11-26T15:00:00Z', i < 2 ? 'bounced' : 'sent'))
    const status = auditSenderStatus(rows, new Set(), new Date('2026-12-01T18:00:00Z'))
    assert.equal(status.state, 'paused')
    assert.equal(status.lastDayBounced, 2)
    assert.equal(status.lastDaySent, 20)
  })

  it('shows stopped when the kill switch is on', () => {
    assert.equal(auditSenderStatus([], new Set(), new Date('2026-12-01T18:00:00Z'), true).state, 'stopped')
  })
})
