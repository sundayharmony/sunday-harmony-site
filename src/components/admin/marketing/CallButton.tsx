'use client'

import type { MouseEvent, ReactNode } from 'react'
import { googleVoiceUrl } from '@/lib/call-sequence'

/**
 * Computers: opens Google Voice with the number filled in (reuses one Voice tab).
 * Phones: the phone's dialer. Numbers Voice can't take fall back to tel: everywhere.
 */
export default function CallButton({
  phone,
  className,
  children,
  onClick,
  label,
}: {
  phone: string
  className: string
  children: ReactNode
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void
  label?: string
}) {
  const voice = googleVoiceUrl(phone)
  if (!voice) {
    return <a href={`tel:${phone}`} onClick={onClick} className={className} aria-label={label}>{children}</a>
  }
  return (
    <>
      <a href={`tel:${phone}`} onClick={onClick} className={`${className} md:!hidden`} aria-label={label}>{children}</a>
      <a
        href={voice}
        target="google-voice"
        rel="noreferrer"
        onClick={onClick}
        className={`${className} !hidden md:!inline-flex`}
        aria-label={label ? `${label} in Google Voice` : undefined}
        title="Opens Google Voice with this number"
      >
        {children}
      </a>
    </>
  )
}
