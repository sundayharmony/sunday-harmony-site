const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function getDisplayFirstName(options: { name?: string | null; email?: string | null }): string {
  const name = options.name?.trim()
  if (name && !EMAIL_RE.test(name)) {
    return name.split(/\s+/)[0] || 'there'
  }

  const email = options.email?.trim()
  if (email) {
    const local = email.split('@')[0] || ''
    const cleaned = local.replace(/[._+-]/g, ' ').trim()
    if (cleaned) {
      return cleaned.split(/\s+/)[0] || 'there'
    }
  }

  return 'there'
}

/**
 * Lead contact names often carry research notes, e.g.
 * "Steve Zdrofcoff (directory / company filings — verify before outreach)".
 * Returns just the name for display: drops parentheticals (closed or not),
 * anything after a dash note or semicolon, and alternate spellings after " / ".
 */
export function shortContactName(raw?: string | null): string {
  let name = (raw ?? '').trim()
  if (!name) return ''
  name = name.replace(/\([^)]*\)?/g, ' ')
  name = name.split(/\s[—–-]\s|;/)[0]
  name = name.split(/\s\/\s/)[0]
  name = name.replace(/\s+/g, ' ').replace(/[\s,:/]+$/, '').trim()
  return name || (raw ?? '').trim()
}
