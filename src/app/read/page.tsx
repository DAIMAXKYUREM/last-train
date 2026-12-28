import type { Metadata } from 'next'
import { PlainPage } from '@/components/city/PlainPage'
import { OWNER } from '@/lib/resume'

export const metadata: Metadata = {
  title: `${OWNER.name}: work, papers and projects`,
  description: OWNER.summary,
}

export default function Read() {
  return <PlainPage />
}
