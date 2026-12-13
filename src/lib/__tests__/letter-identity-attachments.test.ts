import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  buildLetterZipFiles,
  identityAttachmentFileName,
  missingLetterIdentityRequirements,
  namedLetterIdentityAttachments,
  pickLetterIdentityDocuments,
  selectedLetterIdentityDocuments,
  type LetterIdentityDoc,
} from '../dispute-letters/letter-identity-attachments'

function doc(partial: Partial<LetterIdentityDoc> & Pick<LetterIdentityDoc, 'id' | 'document_type'>): LetterIdentityDoc {
  return {
    storage_path: `${partial.document_type}/${partial.id}.pdf`,
    file_name: `${partial.id}.pdf`,
    mime_type: 'application/pdf',
    scan_status: 'clean',
    ...partial,
  }
}

describe('letter identity attachments', () => {
  it('attaches every photo ID and a photo of mail, not a selfie or separate proof of address', () => {
    const picked = pickLetterIdentityDocuments([
      doc({ id: 'id-front', document_type: 'photo_id', file_name: 'front.jpg', mime_type: 'image/jpeg' }),
      doc({ id: 'id-back', document_type: 'photo_id', file_name: 'back.jpg', mime_type: 'image/jpeg' }),
      doc({ id: 'mail', document_type: 'mail_proof' }),
      doc({ id: 'address', document_type: 'proof_of_address' }),
      doc({ id: 'selfie', document_type: 'selfie_with_id' }),
    ])
    assert.deepEqual(
      picked.photoIds.map((row) => row.id),
      ['id-front', 'id-back']
    )
    assert.equal(picked.mailPhoto?.id, 'mail')
    assert.equal(picked.ssnCard, null)
    assert.deepEqual(
      selectedLetterIdentityDocuments([
        doc({ id: 'address', document_type: 'proof_of_address' }),
        doc({ id: 'selfie', document_type: 'selfie_with_id' }),
      ]).map((row) => row.id),
      []
    )
  })

  it('uses the photo of mail for the address enclosure', () => {
    const picked = pickLetterIdentityDocuments([
      doc({ id: 'id-1', document_type: 'photo_id' }),
      doc({ id: 'mail', document_type: 'mail_proof' }),
    ])
    assert.equal(picked.mailPhoto?.id, 'mail')
  })

  it('skips rejected scans and still returns usable identity files', () => {
    const selected = selectedLetterIdentityDocuments([
      doc({ id: 'bad-id', document_type: 'photo_id', scan_status: 'rejected' }),
      doc({ id: 'good-id', document_type: 'photo_id' }),
      doc({ id: 'bad-mail', document_type: 'mail_proof', scan_status: 'rejected' }),
    ])
    assert.deepEqual(
      selected.map((row) => row.id),
      ['good-id']
    )
  })

  it('names mailing copies Government Photo ID and Photo of Mail', () => {
    const used = new Set<string>()
    assert.equal(
      identityAttachmentFileName(doc({ id: 'id-1', document_type: 'photo_id', file_name: 'dl.png' }), used),
      'Government Photo ID.png'
    )
    assert.equal(
      identityAttachmentFileName(doc({ id: 'id-2', document_type: 'photo_id', file_name: 'dl-back.png' }), used),
      'Government Photo ID (2).png'
    )
    assert.equal(
      identityAttachmentFileName(doc({ id: 'mail', document_type: 'mail_proof', file_name: 'bill.pdf' }), used),
      'Photo of Mail.pdf'
    )
    assert.equal(
      identityAttachmentFileName(doc({ id: 'ssn', document_type: 'ssn_card', file_name: 'ssn.png' }), used),
      'Social Security Card.png'
    )
  })

  it('requires government ID, proof of residence, and social security card for letters', () => {
    const missingAll = missingLetterIdentityRequirements([])
    assert.deepEqual(
      missingAll.map((row) => row.key),
      ['photo_id', 'proof_of_residence', 'ssn_card']
    )
    const missingSsn = missingLetterIdentityRequirements([
      doc({ id: 'id-1', document_type: 'photo_id' }),
      doc({ id: 'mail', document_type: 'mail_proof' }),
    ])
    assert.deepEqual(
      missingSsn.map((row) => row.key),
      ['ssn_card']
    )
    const ready = missingLetterIdentityRequirements([
      doc({ id: 'id-1', document_type: 'photo_id' }),
      doc({ id: 'mail', document_type: 'mail_proof' }),
      doc({ id: 'ssn', document_type: 'ssn_card' }),
    ])
    assert.deepEqual(ready, [])
    const selected = selectedLetterIdentityDocuments([
      doc({ id: 'id-1', document_type: 'photo_id' }),
      doc({ id: 'mail', document_type: 'mail_proof' }),
      doc({ id: 'ssn', document_type: 'ssn_card' }),
    ])
    assert.deepEqual(
      selected.map((row) => row.id),
      ['id-1', 'mail', 'ssn']
    )
  })

  it('keeps every letter in one folder without separate ID files', () => {
    const payload = new Uint8Array([0x25, 0x50, 0x44, 0x46])
    const files = buildLetterZipFiles([
      { title: 'Experian — 4 item(s)', data: payload },
      { title: 'Equifax — 2 item(s)', data: payload },
    ])
    assert.deepEqual(
      files.map((file) => file.name),
      ['Experian — 4 item(s) - Dispute Letter.pdf', 'Equifax — 2 item(s) - Dispute Letter.pdf']
    )
    assert.equal(
      files.some((file) => file.name.includes('/')),
      false
    )
    assert.equal(namedLetterIdentityAttachments([doc({ id: 'id-1', document_type: 'photo_id' })]).length, 1)
  })

  it('uses the letter copy instead of the original photo ID', () => {
    const originalId = '123e4567-e89b-42d3-a456-426614174000'
    const picked = pickLetterIdentityDocuments([
      doc({
        id: originalId,
        document_type: 'photo_id',
        file_name: 'client.jpg',
        storage_path: `app/photo_id/${originalId}_client.jpg`,
      }),
      doc({
        id: 'letter-copy',
        document_type: 'photo_id',
        file_name: 'clear.jpg',
        storage_path: `app/photo_id/letter-current_${originalId}_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee_clear.jpg`,
        created_at: '2026-11-07T12:00:00.000Z',
      }),
      doc({
        id: 'id-back',
        document_type: 'photo_id',
        file_name: 'back.jpg',
        storage_path: 'app/photo_id/back.jpg',
      }),
    ])
    assert.deepEqual(
      picked.photoIds.map((row) => row.id),
      ['letter-copy', 'id-back']
    )
  })

  it('uses the letter copy of mail proof for the address enclosure', () => {
    const originalId = '223e4567-e89b-42d3-a456-426614174111'
    const picked = pickLetterIdentityDocuments([
      doc({
        id: originalId,
        document_type: 'mail_proof',
        file_name: 'blurry.pdf',
        storage_path: `app/mail_proof/${originalId}_blurry.pdf`,
      }),
      doc({
        id: 'mail-copy',
        document_type: 'mail_proof',
        file_name: 'clear.pdf',
        storage_path: `app/mail_proof/letter-current_${originalId}_aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee_clear.pdf`,
      }),
    ])
    assert.equal(picked.mailPhoto?.id, 'mail-copy')
  })

  it('still packages letters when identity documents are missing', () => {
    const payload = new Uint8Array([0x25, 0x50, 0x44, 0x46])
    const files = buildLetterZipFiles([{ title: 'Experian — 1 item(s)', data: payload }])
    assert.deepEqual(
      files.map((file) => file.name),
      ['Experian — 1 item(s) - Dispute Letter.pdf']
    )
  })
})
