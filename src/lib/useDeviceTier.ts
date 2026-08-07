'use client'

import { useSyncExternalStore } from 'react'

export type DeviceTier = 'full' | 'lite' | 'fallback'

export type DeviceInfo = {
  tier: DeviceTier
  reducedMotion: boolean
}

const QUERIES = {
  reducedMotion: '(prefers-reduced-motion: reduce)',
  coarse: '(pointer: coarse)',
  narrow: '(max-width: 820px)',
} as const

function hasWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas')
    const gl =
      canvas.getContext('webgl2') ??
      canvas.getContext('webgl') ??
      canvas.getContext('experimental-webgl')
    return Boolean(gl)
  } catch {
    return false
  }
}

function compute(): DeviceInfo {
  const reducedMotion = window.matchMedia(QUERIES.reducedMotion).matches

  if (!hasWebGL() || reducedMotion) return { tier: 'fallback', reducedMotion }

  const coarse = window.matchMedia(QUERIES.coarse).matches
  const narrow = window.matchMedia(QUERIES.narrow).matches
  const weak = (navigator.hardwareConcurrency ?? 8) <= 4

  // A phone can run this, but not at full pixel ratio with bloom on top. A
  // narrow window on a desktop is fine — it is a touch pointer *and* a small
  // viewport together that actually signals a phone.
  const tier: DeviceTier = (coarse && narrow) || weak ? 'lite' : 'full'
  return { tier, reducedMotion }
}

/**
 * `useSyncExternalStore` must hand back the same reference every call or React
 * re-renders forever, so the computed result is cached and only invalidated
 * when one of the media queries actually changes.
 */
let cache: DeviceInfo | null = null

function subscribe(onChange: () => void) {
  const lists = Object.values(QUERIES).map((q) => window.matchMedia(q))
  const handler = () => {
    cache = null
    onChange()
  }
  lists.forEach((l) => l.addEventListener('change', handler))
  return () => lists.forEach((l) => l.removeEventListener('change', handler))
}

function getSnapshot(): DeviceInfo {
  cache ??= compute()
  return cache
}

/**
 * `null` on the server and through hydration. The caller holds a flat dark
 * field until this resolves — guessing a tier during SSR and correcting it
 * afterwards is a hydration mismatch, and on a WebGL page the correction is a
 * very visible flash.
 */
function getServerSnapshot(): null {
  return null
}

export function useDeviceTier(): DeviceInfo | null {
  return useSyncExternalStore<DeviceInfo | null>(subscribe, getSnapshot, getServerSnapshot)
}

/**
 * True when the viewport is too narrow to compose against — portrait phones,
 * mostly.
 *
 * Keyed on aspect ratio rather than width because the thing that actually
 * breaks is the horizontal field of view, which is a function of shape, not
 * size. A short wide window is fine; a tall narrow one is not.
 */
const NARROW = '(max-aspect-ratio: 5/4)'

let narrowCache: boolean | null = null

function subscribeNarrow(onChange: () => void) {
  const mql = window.matchMedia(NARROW)
  const handler = () => {
    narrowCache = null
    onChange()
  }
  mql.addEventListener('change', handler)
  return () => mql.removeEventListener('change', handler)
}

function narrowSnapshot(): boolean {
  narrowCache ??= window.matchMedia(NARROW).matches
  return narrowCache
}

export function useIsNarrow(): boolean {
  return useSyncExternalStore(subscribeNarrow, narrowSnapshot, () => false)
}
