import type { Metadata, Viewport } from 'next'
import { JetBrains_Mono, Saira } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'
import { OWNER } from '@/lib/content'

/** Only the music and chat panels use this, so it waits until one opens. */
const mono = JetBrains_Mono({
  variable: '--font-mono',
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
  preload: false,
})

/** The city: wayfinding, building signs and the interface over them. */
const cityFace = Saira({
  variable: '--font-city',
  subsets: ['latin'],
  axes: ['wdth'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: `${OWNER.name} — ${OWNER.role}`,
  description:
    'Step off the last train into a rain-soaked city where every building is a piece of my work in machine learning. Walk it, ride it, or read the plain page.',
  openGraph: {
    title: `${OWNER.name} — ${OWNER.role}`,
    description: 'A walkable night city. Every building is something I have built or published.',
    type: 'website',
  },
}

export const viewport: Viewport = {
  themeColor: '#0d121c',
  colorScheme: 'dark',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${mono.variable} ${cityFace.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#0d121c] text-white">
        {children}
        <Analytics />
      </body>
    </html>
  )
}
