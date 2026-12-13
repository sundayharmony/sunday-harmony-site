'use client'

import { useCallback, useEffect, useState } from 'react'

const ROLES = [
  { value: 'lead_procurement', label: 'Lead procurement' },
  { value: 'sales_closer', label: 'Sales closer' },
  { value: 'client_relations', label: 'Client relations' },
] as const

type Member = { id: string; name: string; email: string; role: string }

export default function MarketingTeamPanel() {
  const [members, setMembers] = useState<Member[]>([])
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<(typeof ROLES)[number]['value']>('lead_procurement')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [saving, setSaving] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [editing, setEditing] = useState<Member | null>(null)
  const [editForm, setEditForm] = useState({ name: '', email: '', role: 'lead_procurement' as string })

  const load = useCallback(async () => {
    const res = await fetch('/api/admin/staff-users?team=marketing')
    if (res.ok) setMembers(await res.json())
  }, [])

  useEffect(() => {
    void load()
  }, [load])

  async function addMember(event: React.FormEvent) {
    event.preventDefault()
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch('/api/admin/staff-users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, role }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not add this person')
      setName('')
      setEmail('')
      setNotice(data.emailSent ? `Setup email sent to ${data.email}` : data.warning || 'Account created')
      await load()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add this person')
    } finally {
      setSaving(false)
    }
  }

  async function saveEdit(event: React.FormEvent) {
    event.preventDefault()
    if (!editing) return
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/admin/staff-users/${editing.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not save changes')
      setMembers((prev) => prev.map((m) => (m.id === data.id ? data : m)))
      setEditing(null)
      setNotice(`Updated ${data.name}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save changes')
    } finally {
      setSaving(false)
    }
  }

  async function removeMember(member: Member) {
    if (!window.confirm(`Remove ${member.name} (${member.email})? Their login is deleted and they lose access to the marketing desk. Any leads assigned to them become unassigned.`)) return
    setBusyId(member.id)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/admin/staff-users/${member.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not remove this person')
      setMembers((prev) => prev.filter((m) => m.id !== member.id))
      setNotice(`Removed ${member.name}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove this person')
    } finally {
      setBusyId(null)
    }
  }

  async function sendSetup(member: Member) {
    setBusyId(member.id)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/admin/staff-users/${member.id}/send-setup`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Could not send the setup email')
      setNotice(`Password setup email sent to ${member.email}`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not send the setup email')
    } finally {
      setBusyId(null)
    }
  }

  const inputClass = 'w-full py-2 px-3 bg-neutral-50 border border-brand-border rounded-lg text-sm'

  return (
    <section>
      <h2 className="text-sm font-bold text-brand-text mb-1">Marketing team</h2>
      <p className="text-xs text-brand-muted mb-3">
        Lead procurement, sales, and client relations. Each person only sees their part of the pipeline.
      </p>
      {error && <p className="text-sm text-brand-red mb-2">{error}</p>}
      {notice && <p className="text-sm text-brand-muted mb-2">{notice}</p>}
      <ul className="space-y-2 mb-4">
        {members.map((member) => (
          <li
            key={member.id}
            className="flex flex-wrap items-center justify-between gap-3 p-3 bg-neutral-50 rounded-lg border border-brand-border"
          >
            <div className="min-w-0">
              <p className="text-sm font-semibold text-brand-text">{member.name}</p>
              <p className="text-xs text-brand-muted break-all">
                {member.email} · {ROLES.find((item) => item.value === member.role)?.label || member.role}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={busyId === member.id}
                onClick={() => sendSetup(member)}
                className="min-h-[44px] px-4 text-xs font-semibold bg-brand-text text-white rounded-full hover:opacity-90 disabled:opacity-50"
              >
                Send setup email
              </button>
              <button
                type="button"
                disabled={busyId === member.id}
                onClick={() => {
                  setEditing(member)
                  setEditForm({ name: member.name, email: member.email, role: member.role })
                  setError('')
                }}
                className="min-h-[44px] px-4 text-xs font-semibold border border-brand-border rounded-full hover:bg-white disabled:opacity-50"
              >
                Edit
              </button>
              <button
                type="button"
                disabled={busyId === member.id}
                onClick={() => removeMember(member)}
                className="min-h-[44px] px-4 text-xs font-semibold text-brand-red border border-red-200 rounded-full hover:bg-red-50 disabled:opacity-50"
              >
                {busyId === member.id ? 'Removing…' : 'Remove'}
              </button>
            </div>
          </li>
        ))}
        {members.length === 0 && <li className="text-sm text-brand-muted">No marketing logins yet. You can do all three jobs as admin.</li>}
      </ul>
      <form onSubmit={addMember} className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <label className="text-sm">
          Name
          <input className={`${inputClass} mt-1`} required value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="text-sm">
          Email
          <input type="email" className={`${inputClass} mt-1`} required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="text-sm sm:col-span-2">
          Role
          <select className={`${inputClass} mt-1`} value={role} onChange={(event) => setRole(event.target.value as typeof role)}>
            {ROLES.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </label>
        <div>
          <button type="submit" disabled={saving} className="px-4 py-2 text-sm font-semibold bg-brand-text text-white rounded-lg disabled:opacity-60">
            {saving ? 'Adding…' : 'Send setup email'}
          </button>
        </div>
      </form>

      {editing && (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/40">
          <div className="w-full max-w-md bg-white border border-brand-border rounded-xl shadow-xl p-6">
            <h3 className="text-lg font-bold text-brand-text mb-4">Edit team member</h3>
            <form onSubmit={saveEdit} className="space-y-3">
              <label className="block text-sm">
                Name
                <input className={`${inputClass} mt-1`} required value={editForm.name} onChange={(event) => setEditForm((f) => ({ ...f, name: event.target.value }))} />
              </label>
              <label className="block text-sm">
                Email
                <input type="email" className={`${inputClass} mt-1`} required value={editForm.email} onChange={(event) => setEditForm((f) => ({ ...f, email: event.target.value }))} />
              </label>
              <label className="block text-sm">
                Role
                <select className={`${inputClass} mt-1`} value={editForm.role} onChange={(event) => setEditForm((f) => ({ ...f, role: event.target.value }))}>
                  {ROLES.map((item) => (
                    <option key={item.value} value={item.value}>{item.label}</option>
                  ))}
                </select>
              </label>
              <div className="flex gap-2 justify-end pt-1">
                <button type="button" onClick={() => setEditing(null)} className="min-h-[44px] px-4 text-sm font-semibold border border-brand-border rounded-full">
                  Cancel
                </button>
                <button type="submit" disabled={saving} className="min-h-[44px] px-4 text-sm font-semibold bg-brand-text text-white rounded-full disabled:opacity-60">
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  )
}
