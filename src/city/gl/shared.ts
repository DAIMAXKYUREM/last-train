import * as THREE from 'three'

/** Uniforms every city material reads. One object, so one write updates them all. */
export const U = {
  uTime: { value: 0 },
  /** Height of the picture in pixels. */
  uRes: { value: 900 },
  uLightMap: { value: null as THREE.Texture | null },
}

/** Metres covered by the baked light map, centred on the origin. */
export const LIGHT_EXTENT = 230

/** Where the last of the sun is, just under the skyline to the north-east. */
export const SUN_DIR = new THREE.Vector3(0.52, 0.045, -0.85).normalize()

export const srgb = (hex: string) => new THREE.Color(hex)

/** Deterministic noise: the city is identical on every visit. */
export function rng(seed: number) {
  let s = seed | 0
  return () => {
    s = (s + 0x6d2b79f5) | 0
    let t = Math.imul(s ^ (s >>> 15), 1 | s)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Emissive colour at a brightness above 1, which is what bloom picks up. */
export const glow = (hex: string, power: number) => new THREE.Color(hex).multiplyScalar(power)

export const damp = (a: number, b: number, lambda: number, dt: number) =>
  a + (b - a) * (1 - Math.exp(-lambda * dt))

export function wrapAngle(a: number) {
  return Math.atan2(Math.sin(a), Math.cos(a))
}
