import * as THREE from 'three'
import type { Collider } from './kit'

/**
 * Where a car may fly.
 *
 * Nothing in the air is tested against triangles. Each building is a cylinder
 * with a skirt sloping away from it at 45 degrees, and the lowest you can fly
 * is the highest skirt you are over. So a car flown straight at a wall rides up
 * and over it: there is no angle, speed or frame rate at which it goes through.
 */

/** x, z, radius, height, measured off the finished buildings. */
const MASS: [number, number, number, number][] = [
  [0, 0, 7, 11.5],
  [0, -64, 12.5, 15],
  [55, -34, 11, 15],
  [60, 24, 12.5, 11.5],
  [-55, -34, 10, 10],
  [-60, 24, 14, 24.5],
  [33, 58, 14, 9],
  [-33, 58, 7.5, 31],
  [-9, 75, 9.5, 13.5],
  [0, 75, 9.5, 13.5],
  [9, 75, 9.5, 13.5],
]
/** The light at the heart of HANA goes up too far to fly over, so you go round it. */
const SPIRE = { x: 0, z: -64, r: 4.3, h: 70 }

/** Above every lamp, tree and lantern. */
const LOW = 11.5
export const CEILING = 60
/** Inside the train line, which rings the city further out. */
export const AIR = 81

export function skyFloor(x: number, z: number) {
  let y = LOW
  for (const [mx, mz, r, h] of MASS) y = Math.max(y, h + 2.4 - Math.max(0, Math.hypot(x - mx, z - mz) - r - 1.6))
  return y
}

/** Keep to the city, and out of the spire. Takes away whatever speed was heading into them. */
export function fence(p: THREE.Vector3, v: THREE.Vector3) {
  const d = Math.hypot(p.x, p.z)
  if (d > AIR) turn(p, v, 0, 0, d, AIR, -1)
  const s = Math.hypot(p.x - SPIRE.x, p.z - SPIRE.z)
  if (s < SPIRE.r && p.y < SPIRE.h && s > 1e-4) turn(p, v, SPIRE.x, SPIRE.z, s, SPIRE.r, 1)
}

function turn(p: THREE.Vector3, v: THREE.Vector3, cx: number, cz: number, d: number, to: number, out: 1 | -1) {
  const nx = ((p.x - cx) / d) * out
  const nz = ((p.z - cz) / d) * out
  p.x = cx + ((p.x - cx) / d) * to
  p.z = cz + ((p.z - cz) / d) * to
  const into = v.x * nx + v.z * nz
  if (into < 0) {
    v.x -= nx * into
    v.z -= nz * into
  }
}

/** Strings of lanterns: soft, but not to be flown through. */
let strings: { x: number; z: number }[] = []
export function hang(spans: [THREE.Vector3, THREE.Vector3][]) {
  strings = spans.flatMap(([a, b]) => {
    const n = Math.max(2, Math.ceil(a.distanceTo(b)))
    return Array.from({ length: n + 1 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / n, z: a.z + ((b.z - a.z) * i) / n }))
  })
}

/** Is there room for a car to go straight up, or come straight down, just here? */
export function openSky(x: number, z: number, solid: Collider[], own?: Collider) {
  if (Math.hypot(x, z) > AIR) return false
  if (MASS.some(([mx, mz, r]) => Math.hypot(x - mx, z - mz) < r + 3.6)) return false
  if (strings.some((q) => Math.hypot(x - q.x, z - q.z) < 3)) return false
  return !solid.some((c) => {
    if (c === own || c.h < 0.3) return false
    const dx = x - c.x
    const dz = z - c.z
    // A lamp's arm reaches out over the road, and a tree is wider than what it stands in.
    if (c.t === 'circle') return Math.hypot(dx, dz) < c.r + (c.h > 5 ? 4.4 : c.r > 1.2 ? 3.9 : 2.7)
    const cs = Math.cos(c.rot)
    const sn = Math.sin(c.rot)
    return Math.hypot(Math.max(0, Math.abs(dx * cs - dz * sn) - c.hw), Math.max(0, Math.abs(dx * sn + dz * cs) - c.hd)) < 2.7
  })
}

export function nearestOpen(x: number, z: number, solid: Collider[], own?: Collider): { x: number; z: number }
export function nearestOpen(x: number, z: number, solid: Collider[], own: Collider | undefined, within: number): { x: number; z: number } | null
export function nearestOpen(x: number, z: number, solid: Collider[], own?: Collider, within = 90) {
  for (let r = 0; r < within; r += r < 12 ? 0.75 : 1.5) {
    const n = Math.max(1, Math.round(r * 4))
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2
      const px = x + Math.cos(a) * r
      const pz = z + Math.sin(a) * r
      if (openSky(px, pz, solid, own)) return { x: px, z: pz }
    }
  }
  return within < 90 ? null : { x: 0, z: 30 }
}

/** The glow under each folded wheel. One mesh, worn by whichever car is in the air. */
export function makeLift(hubs: THREE.Vector3[]) {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const f = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  f.addColorStop(0, '#ffffff')
  f.addColorStop(0.22, '#bff2ff')
  f.addColorStop(0.5, '#2a8fd0')
  f.addColorStop(1, '#000000')
  g.fillStyle = f
  g.fillRect(0, 0, 128, 128)
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (const h of hubs)
    // Two sheets a wheel, so it has some depth when seen from the side.
    for (const [y, r] of [[-0.3, 0.62], [-0.52, 0.4]]) {
      const b = pos.length / 3
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(h.x + Math.sign(h.x) * 0.06 + sx * r, h.y + y, h.z + sz * r)
        uv.push((sx + 1) / 2, (sz + 1) / 2)
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
    }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }))
  m.material.color.setRGB(1.5, 1.9, 2.2)
  m.matrixAutoUpdate = false
  m.frustumCulled = false
  return m
}
