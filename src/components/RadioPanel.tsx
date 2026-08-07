'use client'

import type { Radio } from '@/lib/radio'

/**
 * The carriage TV's controls: a Spotify embed in a small panel.
 *
 * The player lives here rather than on the 3D screen itself. drei's `Html` can
 * project an iframe into the scene, but at the set's actual size — 65 cm wide,
 * a couple of metres away, at an angle — the controls would be unreadable and
 * awkward to hit. The screen in the carriage says what is on; this is where you
 * work it.
 */
export function RadioPanel({ radio }: { radio: Radio }) {
  if (!radio.open) return null

  return (
    <div className="pointer-events-auto fixed bottom-6 left-6 z-30 w-[21rem] overflow-hidden rounded-xl border border-white/12 bg-[#0d121c]/92 backdrop-blur-xl md:bottom-9 md:left-10">
      <div className="flex items-center justify-between border-b border-white/8 px-4 py-2.5">
        <p className="font-mono text-[10px] tracking-[0.24em] text-white/45">車内テレビ · TV</p>
        <button
          onClick={() => radio.setOpen(false)}
          aria-label="Close"
          className="font-mono text-[10px] tracking-[0.18em] text-white/40 transition hover:text-white"
        >
          ✕
        </button>
      </div>

      {radio.url ? (
        <iframe
          src={radio.url}
          title="Carriage playlist"
          width="100%"
          height={352}
          style={{ border: 0, display: 'block' }}
          allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture"
          loading="lazy"
        />
      ) : (
        <div className="px-4 py-4">
          <p className="text-[13.5px] leading-relaxed text-white/60">
            No signal. Open a playlist in Spotify, hit{' '}
            <span className="font-mono text-white/80">⋯ → Share → Copy link</span>, and paste the id
            into <span className="font-mono text-white/80">src/lib/radio.ts</span>.
          </p>
          <p className="mt-3 font-mono text-[10.5px] leading-relaxed tracking-wide text-white/35">
            open.spotify.com/<span className="text-white/60">playlist</span>/
            <span className="text-white/60">37i9dQZF1DX…</span>
            <br />
            <span className="text-white/25">kind ↑</span>{' '}
            <span className="text-white/25">id ↑</span>
          </p>
        </div>
      )}
    </div>
  )
}
