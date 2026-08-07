import type { Metadata, Viewport } from 'next'
import { Zen_Kaku_Gothic_New, JetBrains_Mono, Caveat } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'
import { OWNER } from '@/lib/content'

/**
 * Latin subset only. Zen Kaku Gothic New ships full Japanese coverage, which
 * is megabytes; the handful of kana on this site fall back to the system
 * Japanese face instead, which every OS has and which costs nothing.
 */
const display = Zen_Kaku_Gothic_New({
  variable: '--font-display',
  subsets: ['latin'],
  weight: ['400', '700', '900'],
  display: 'swap',
})

const mono = JetBrains_Mono({
  variable: '--font-mono',
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'swap',
})

/** Margin notes on the bespoke section stages. */
const hand = Caveat({
  variable: '--font-hand',
  subsets: ['latin'],
  weight: ['500', '700'],
  display: 'swap',
})

export const metadata: Metadata = {
  title: `${OWNER.name} — ${OWNER.role}`,
  description:
    'An interactive night train. Six posters in the overhead rack; each one opens something I have built.',
  openGraph: {
    title: `${OWNER.name} — ${OWNER.role}`,
    description: 'An interactive night train carriage. Drag to look, click a poster to read.',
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
      className={`${display.variable} ${mono.variable} ${hand.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-[#0d121c] text-white">
        {children}
        <Analytics />
      </body>
    </html>
  )
}
