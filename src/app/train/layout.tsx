import { Caveat, Zen_Kaku_Gothic_New } from 'next/font/google'

/**
 * The train's own typefaces, kept off every other page.
 *
 * Not preloaded, and that matters: Zen Kaku Gothic New is cut into some 120
 * slices a weight, and Next preloads all of them whatever `subsets` says. That
 * was 240 requests and 3 MB before anything appeared. Left to itself the
 * browser fetches only the slices the text needs.
 */
const display = Zen_Kaku_Gothic_New({
  variable: '--font-display',
  weight: ['400', '700', '900'],
  display: 'swap',
  preload: false,
})

/** Margin notes on the bespoke section stages. */
const hand = Caveat({
  variable: '--font-hand',
  weight: ['500', '700'],
  display: 'swap',
  preload: false,
})

export default function TrainLayout({ children }: LayoutProps<'/train'>) {
  return <div className={`${display.variable} ${hand.variable} contents font-sans`}>{children}</div>
}
