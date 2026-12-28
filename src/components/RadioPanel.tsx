'use client'

import type { Radio } from '@/lib/radio'

/**
 * The carriage TV's controls: a Spotify embed in a small panel.
 *
 * Two things this has to get right.
 *
 * Once opened, the iframe stays mounted for the life of the page and closing
 * only fades it out. Unmounting it — or hiding it with `display: none` or
 * `visibility: hidden` — stops playback, and music should keep running while
 * you move around the carriage until you actually stop it. Opacity leaves the
 * element composited, so the audio survives.
 *
 * It also lives bottom-right rather than bottom-left, clear of the section nav
 * running down the left edge, and lifted above the HUD's own button row.
 */
export function RadioPanel({ radio, title = '車内テレビ · TV' }: { radio: Radio; title?: string }) {
  // Nothing configured — only surface the setup note, and only when asked.
  if (!radio.url) {
    if (!radio.open) return null
    return (
      <div className="pointer-events-auto fixed bottom-24 left-4 right-4 z-30 overflow-hidden rounded-xl border border-white/12 bg-[#0d121c]/92 backdrop-blur-xl md:bottom-28 md:left-auto md:right-10 md:w-[21rem]">
        <Header radio={radio} title={title} />
        <div className="px-4 py-4">
          <p className="text-[13.5px] leading-relaxed text-white/60">
            No signal. Open a playlist in Spotify, hit{' '}
            <span className="font-mono text-white/80">⋯ → Share → Copy link</span>, and paste the id
            into <span className="font-mono text-white/80">src/lib/radio.ts</span>.
          </p>
        </div>
      </div>
    )
  }

  return (
    <>
      {/* Mounted from the first open onward, never torn down. */}
      {radio.started && (
        <div
          aria-hidden={!radio.open}
          className={`fixed bottom-24 left-4 right-4 z-30 overflow-hidden rounded-xl border border-white/12 bg-[#0d121c]/92 backdrop-blur-xl transition-opacity duration-300 md:bottom-28 md:left-auto md:right-10 md:w-[21rem] ${
            radio.open ? 'pointer-events-auto opacity-100' : 'pointer-events-none opacity-0'
          }`}
        >
          <Header radio={radio} title={title} />
          <iframe
            src={radio.url}
            title="Carriage playlist"
            width="100%"
            height={352}
            style={{ border: 0, display: 'block' }}
            allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          />
        </div>
      )}

      {/* Once something is playing, a way back to it that does not need you to
          find the television again. */}
      {radio.started && !radio.open && (
        <button
          onClick={() => radio.setOpen(true)}
          className="pointer-events-auto fixed bottom-24 right-6 z-30 flex items-center gap-2 rounded-full border border-white/15 bg-[#0d121c]/85 px-4 py-2 font-mono text-[10px] tracking-[0.2em] text-white/60 backdrop-blur transition hover:border-white/45 hover:text-white md:bottom-28 md:right-10"
        >
          <span className="text-[12px] leading-none text-emerald-300">♪</span> TV
        </button>
      )}
    </>
  )
}

function Header({ radio, title }: { radio: Radio; title: string }) {
  return (
    <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
      <p className="font-mono text-[10px] tracking-[0.24em] text-white/45">{title}</p>
      <button
        onClick={() => radio.setOpen(false)}
        aria-label="Hide player"
        className="font-mono text-[10px] tracking-[0.18em] text-white/40 transition hover:text-white"
      >
        ✕
      </button>
    </div>
  )
}
