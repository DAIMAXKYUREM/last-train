import * as THREE from 'three'

/**
 * Cel-shading primitives shared by every mesh in the scene.
 *
 * The whole look rests on one idea: lighting is quantised into a few hard
 * bands instead of a smooth falloff. That is what `RAMP` does, and it is why
 * NearestFilter matters — linear filtering would blur the bands back into a
 * gradient and undo the effect entirely.
 */

/** Night-train palette. Cool interior, warm light sources, deep indigo outside. */
export const PALETTE = {
  floor: '#252a33',
  wall: '#3d4654',
  wallLower: '#333b47',
  ceiling: '#69737f',
  ceilingPanel: '#7b8592',
  seat: '#2f4a5c',
  seatEdge: '#24384a',
  pole: '#98a0ab',
  strapBand: '#3a3f4b',
  strapRing: '#d8c9a3',
  windowFrame: '#4a5260',
  glass: '#0d1420',
  posterFrame: '#5a6270',
  doorTrim: '#556070',

  sky: '#131a2b',
  cityFar: '#1b2440',
  cityMid: '#141c33',
  cityNear: '#0c1222',
  lightWarm: '#ffcc66',
  lightCool: '#9fd4ff',

  fluoro: '#dce8f5',
  ink: '#0d1117',
} as const

/**
 * Three-band lighting ramp: shadow, mid, light.
 *
 * Built lazily and cached — a DataTexture is cheap but there is no reason for
 * every material to own one, and sharing it keeps them all visually locked
 * together.
 */
let rampCache: THREE.DataTexture | null = null

export function toonRamp(): THREE.DataTexture {
  if (rampCache) return rampCache

  const bands = new Uint8Array([48, 130, 255])
  const tex = new THREE.DataTexture(bands, bands.length, 1, THREE.RedFormat)
  tex.minFilter = THREE.NearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.needsUpdate = true

  rampCache = tex
  return tex
}

/**
 * A toon material, cached per colour so repeated calls with the same colour
 * share one material and one draw-call bucket.
 */
const matCache = new Map<string, THREE.MeshToonMaterial>()

export function toonMat(
  color: string,
  opts: { transparent?: boolean; opacity?: number; side?: THREE.Side } = {},
): THREE.MeshToonMaterial {
  const key = `${color}|${opts.transparent ?? false}|${opts.opacity ?? 1}|${opts.side ?? THREE.FrontSide}`
  const hit = matCache.get(key)
  if (hit) return hit

  const mat = new THREE.MeshToonMaterial({
    color: new THREE.Color(color),
    gradientMap: toonRamp(),
    transparent: opts.transparent ?? false,
    opacity: opts.opacity ?? 1,
    side: opts.side ?? THREE.FrontSide,
  })

  matCache.set(key, mat)
  return mat
}

/** Unlit material for things that emit rather than receive light. */
const glowCache = new Map<string, THREE.MeshBasicMaterial>()

export function glowMat(color: string, opacity = 1): THREE.MeshBasicMaterial {
  const key = `${color}|${opacity}`
  const hit = glowCache.get(key)
  if (hit) return hit

  const mat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(color),
    toneMapped: false, // keep it at full intensity so bloom picks it up
    transparent: opacity < 1,
    opacity,
  })

  glowCache.set(key, mat)
  return mat
}

/**
 * Motion constants for the car.
 *
 * Exported rather than inlined because several components need to stay in
 * phase with the car's roll — the avatar's torso leans against it on a lag,
 * and the straps swing on the same base frequency. Divergence here reads
 * immediately as "these things are not in the same vehicle".
 */
export const SWAY = {
  rollHz: 1.6,
  rollAmp: 0.004,
  chatterHz: 5.2,
  chatterAmp: 0.006,
  driftHz: 0.9,
  driftAmp: 0.01,
} as const
