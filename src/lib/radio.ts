'use client'

import { useCallback, useState } from 'react'

/**
 * The carriage TV, backed by a Spotify embed.
 *
 * Streaming rather than self-hosting is the only way to put commercial music on
 * a public site without distributing it yourself: Spotify serves the audio,
 * handles the licensing, and pays out. Anyone signed in hears full tracks;
 * everyone else gets 30-second previews. Nothing is hosted here.
 *
 * It also looks better than a bare file player — the embed brings album art,
 * a real scrubber, and a track list.
 *
 * ── Setting it up ────────────────────────────────────────────────────────
 * 1. Open the playlist, album or track in Spotify.
 * 2. ⋯ → Share → Copy link.
 * 3. The link looks like
 *      https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M?si=...
 *                              ^^^^^^^^  ^^^^^^^^^^^^^^^^^^^^^^
 *                              kind      id
 * 4. Paste both below.
 *
 * Until then the set shows colour bars, which is the honest state for a
 * television with nothing plugged into it.
 */

export type SpotifyKind = 'playlist' | 'album' | 'track' | 'artist'

export const SPOTIFY: { kind: SpotifyKind; id: string; label: string } = {
  kind: 'playlist',
  // The `?si=` token on a share link is a referral tag, not part of the id —
  // it is dropped here deliberately.
  id: '5CrKi1OHynwUJCy8ZquYx1',
  label: 'Late train', // shown on the screen in the carriage
}

/** Dark theme, no external tracking beyond Spotify's own. */
export function embedUrl(): string | null {
  if (!SPOTIFY.id) return null
  return `https://open.spotify.com/embed/${SPOTIFY.kind}/${SPOTIFY.id}?utm_source=generator&theme=0`
}

export type Radio = ReturnType<typeof useRadio>

export function useRadio() {
  const [open, setOpenState] = useState(false)
  /**
   * Latches true on the first open and never clears.
   *
   * The iframe is mounted from that point on and stays mounted — closing the
   * panel only hides it. Unmounting, or hiding it with `display: none`, stops
   * playback, and music should keep running while you walk around the carriage
   * unless you actually stop it.
   */
  const [started, setStarted] = useState(false)
  const url = embedUrl()

  const setOpen = useCallback((v: boolean) => {
    setOpenState(v)
    if (v) setStarted(true)
  }, [])

  return {
    open,
    setOpen,
    started,
    url,
    /** Label for the 3D screen — null shows the test pattern. */
    label: url ? SPOTIFY.label : null,
    hasEmbed: url !== null,
  }
}
