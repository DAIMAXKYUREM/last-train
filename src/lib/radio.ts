'use client'

import { useState } from 'react'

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
  const [open, setOpen] = useState(false)
  const url = embedUrl()

  return {
    open,
    setOpen,
    url,
    /** Label for the 3D screen — null shows the test pattern. */
    label: url ? SPOTIFY.label : null,
    hasEmbed: url !== null,
  }
}
