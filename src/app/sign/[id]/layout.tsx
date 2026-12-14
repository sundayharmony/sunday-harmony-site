import type { Metadata } from 'next'
import { NO_INDEX } from '@/lib/seo'

// Reached from a private signing link (its URL carries the document token): keep it out of
// search and don't pass the URL on to other sites.
export const metadata: Metadata = {
  title: 'Review and sign',
  robots: NO_INDEX,
  referrer: 'no-referrer',
}

export default function SignLayout({ children }: { children: React.ReactNode }) {
  return children
}
