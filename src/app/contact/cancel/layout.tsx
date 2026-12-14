import type { Metadata } from 'next'
import { NO_INDEX } from '@/lib/seo'

// Reached only from a private link in a booking email; keep it (and its token) out of search.
export const metadata: Metadata = {
  title: 'Cancel your consultation',
  robots: NO_INDEX,
  referrer: 'no-referrer',
}

export default function CancelLayout({ children }: { children: React.ReactNode }) {
  return children
}
