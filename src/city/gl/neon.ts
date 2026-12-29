import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Batch, sweep } from './batch'
import type { Built } from './kit'
import type { FixedLight } from './lightmap'
import type { Mats } from './pbr'
import { Scatter } from './scatter'
import { glow, rng } from './shared'
import type { Tower } from './towers'

/**
 * Tokyo after dark: vertical signs, paper lanterns, vending machines.
 *
 * Every sign is a cell of one atlas (public/city/signs.webp, drawn ahead of time
 * so nobody needs Japanese fonts) and every sign in the city is one mesh, so a
 * few hundred of them cost a single draw. Each also drops its colour into the
 * baked light map, which is what tints the wet street underneath.
 *
 * Half are what you would find in any Shinjuku alley. The rest are the résumé:
 * speech research, memory, diffusion models, evaluation, machine learning.
 */

type Cell = { u: number; v: number; w: number; h: number; color: string }

const ATLAS_W = 2048
const ATLAS_H = 1024
const column = (i: number, color: string): Cell => ({ u: (i % 16) * 128, v: i < 16 ? 0 : 512, w: 128, h: 512, color })

const TALL: Cell[] = [
  '#ff5a4a', '#ff4f86', '#ffd9b0', '#5fd8ff', '#4dff9a', '#ffae3b', '#cfe0ff', '#b07bff',
  '#ff6a3c', '#4f9bff', '#ffb45c', '#ffe23a', '#ffd23c', '#6dff8a', '#4f8bff', '#ff3b30',
  '#ff43c4', '#ffd9a0', '#ff8a3c', '#ff6a2c', '#3fd8ff', '#cfe0ff', '#ffb347', '#a15cff',
].map((c, i) => column(i, c))

const WIDE: Cell[] = ['#39e6ff', '#ff5a4a', '#ffae3b', '#ffd9b0', '#ff4fd8', '#4fa8ff', '#ff4038', '#ffd23c'].map((color, i) => ({
  u: 1280 + (i % 2) * 384,
  v: 512 + (i >> 1) * 128,
  w: 384,
  h: 128,
  color,
}))

const VENDING: Cell = { u: 1024, v: 512, w: 256, h: 512, color: '#dfeaff' }

const Y = new THREE.Vector3(0, 1, 0)
const pose = (x: number, y: number, z: number, rot: number) => new THREE.Matrix4().makeRotationAxis(Y, rot).setPosition(x, y, z)

export class Neon {
  readonly lights: FixedLight[] = []
  private faces: THREE.BufferGeometry[] = []
  private r = rng(815)
  private decks: Record<'tall' | 'wide', Cell[]> = { tall: [], wide: [] }

  constructor(private atlas: THREE.Texture) {}

  /** Dealt from a shuffled deck, so a sign only comes round again once all the others have. */
  pick(kind: 'tall' | 'wide') {
    const deck = this.decks[kind]
    if (!deck.length) {
      deck.push(...(kind === 'tall' ? TALL : WIDE))
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(this.r() * (i + 1))
        ;[deck[i], deck[j]] = [deck[j], deck[i]]
      }
    }
    return deck.pop()!
  }

  private face(c: Cell, w: number, h: number, m: THREE.Matrix4) {
    const g = new THREE.PlaneGeometry(w, h)
    const uv = g.attributes.uv
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (c.u + 3 + uv.getX(i) * (c.w - 6)) / ATLAS_W, 1 - (c.v + 3 + (1 - uv.getY(i)) * (c.h - 6)) / ATLAS_H)
    this.faces.push(g.applyMatrix4(m))
  }

  /** A box sign. `m` puts its centre, with +z the side people read; `both` lights the back as well. */
  sign(b: Batch, c: Cell, m: THREE.Matrix4, w: number, h: number, both: boolean, deep = 0.16) {
    b.add('hull', new THREE.BoxGeometry(w + 0.06, h + 0.06, deep), { matrix: m })
    this.face(c, w, h, m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, deep / 2 + 0.012)))
    if (both) this.face(c, w, h, m.clone().multiply(pose(0, 0, -deep / 2 - 0.012, Math.PI)))
  }

  light(c: Cell, x: number, z: number, h: number, power: number) {
    this.lights.push({ x, z, h, color: new THREE.Color(c.color), power })
  }

  vending(b: Batch, x: number, z: number, rot: number, color: string) {
    const m = pose(x, 0, z, rot)
    const at = (dx: number, dy: number, dz: number) => m.clone().multiply(new THREE.Matrix4().makeTranslation(dx, dy, dz))
    b.add('ceramic', new RoundedBoxGeometry(1.04, 1.94, 0.76, 3, 0.055), { matrix: at(0, 1.03, 0), color: new THREE.Color(color) })
    b.add('hull', new THREE.BoxGeometry(0.98, 0.1, 0.68), { matrix: at(0, 0.05, 0) })
    b.add('hull', new THREE.BoxGeometry(0.96, 1.84, 0.05), { matrix: at(0, 1.03, -0.375) })
    this.face(VENDING, 0.9, 1.8, at(0, 1.03, 0.386))
    this.light(VENDING, x + Math.sin(rot) * 1.1, z + Math.cos(rot) * 1.1, 1.5, 4.5)
  }

  mesh() {
    const m = new THREE.Mesh(mergeGeometries(this.faces)!, new THREE.MeshBasicMaterial({ map: this.atlas, color: new THREE.Color(1.05, 1.05, 1.05), toneMapped: false }))
    m.name = 'signs'
    m.frustumCulled = false
    return m
  }
}

/** One paper lantern: ribbed, brightest round the middle where the bulb is. */
function paper(around: number, up: number) {
  const pts: THREE.Vector2[] = []
  for (let i = 0; i <= up; i++) {
    const t = i / up
    const belly = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(t * 2 - 1), 2.6)))
    pts.push(new THREE.Vector2((0.085 + 0.135 * belly) * (i % 2 ? 1 : 0.955), (t - 0.5) * 0.5))
  }
  const g = new THREE.LatheGeometry(pts, around)
  const p = g.attributes.position
  const c = new Float32Array(p.count * 3)
  const edge = glow('#b8180c', 0.5)
  const core = glow('#ff6a30', 1.15)
  const mix = new THREE.Color()
  for (let i = 0; i < p.count; i++) {
    mix.copy(edge).lerp(core, Math.pow(1 - Math.min(1, Math.abs(p.getY(i)) / 0.25), 0.8)).toArray(c, i * 3)
  }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3))
  return g
}

/** Lanterns strung from mast to mast. `spans` are pairs of points at the height they tie on. */
export function lanterns(mats: Mats, b: Batch, spans: [THREE.Vector3, THREE.Vector3][], every: number) {
  const at: THREE.Matrix4[] = []
  for (const [a, z] of spans) {
    const sag = 0.55 + a.distanceTo(z) * 0.02
    const on = (t: number) => a.clone().lerp(z, t).setY(a.y + (z.y - a.y) * t - sag * 4 * t * (1 - t))
    b.add('hull', sweep(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => on(i / 8))), 0.012, 0.012, 16, false, Y))
    const n = Math.max(2, Math.round(a.distanceTo(z) / every))
    for (let i = 1; i < n; i++) at.push(new THREE.Matrix4().makeRotationY(i * 1.7).setPosition(on(i / n).add(new THREE.Vector3(0, -0.34, 0))))
  }
  const caps = mergeGeometries([new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12).translate(0, 0.27, 0), new THREE.CylinderGeometry(0.085, 0.085, 0.05, 12).translate(0, -0.27, 0), new THREE.CylinderGeometry(0.006, 0.006, 0.1, 4).translate(0, 0.33, 0)])!
  const white = new THREE.BufferAttribute(new Float32Array(caps.attributes.position.count * 3).fill(0.35), 3)
  caps.setAttribute('color', white)
  return new Scatter(at, [
    { from: 0, parts: [{ geo: paper(20, 14), mat: mats.neon, cast: false }, { geo: caps, mat: mats.stone, cast: false }] },
    { from: 16, parts: [{ geo: paper(8, 5), mat: mats.neon, cast: false }] },
  ])
}

/** Signs for the skyline: blades down the corners, shop fascias at the foot, giants further back. */
export function dressTowers(neon: Neon, mats: Mats, towers: Tower[], bound: number): Built {
  const b = new Batch()
  const r = rng(2347)
  for (const t of towers) {
    const far = Math.hypot(t.x, t.z)
    if (t.y > 0 || t.tint > 1.5 || t.h < 11 || far > bound + 110) continue
    const near = far < bound + 46
    const inX = -t.x / far
    const inZ = -t.z / far
    const rot = Math.atan2(inX, inZ)
    // Where the face turned to the plaza is, allowing for towers set at a slant.
    const out = t.d / 2 + 0.5
    const put = (side: number, y: number, ahead: number) => ({ x: t.x + inX * (out + ahead) + Math.cos(rot) * side, y, z: t.z + inZ * (out + ahead) - Math.sin(rot) * side })
    if (near) {
      for (const s of [-1, 1]) {
        if (r() < 0.5) continue
        let y = 10.4 + r() * 1.5
        while (y < Math.min(t.h - 3, 30)) {
          const w = 1.7 + r() * 1.3
          const h = w * 4
          if (y + h > t.h + 1.5) break
          const c = neon.pick('tall')
          // Blades stand off the wall and are turned a little, as if to catch the street.
          const p = put(s * (t.w * 0.5 - 0.2), y + h / 2, w * 0.45)
          neon.sign(b, c, pose(p.x, p.y, p.z, rot - s * (0.5 + r() * 0.5)), w, h, true, 0.5)
          if (y < 14) neon.light(c, p.x + inX * 8, p.z + inZ * 8, 9, 10)
          y += h + 0.7 + r() * 2
        }
      }
      const w = Math.min(t.w * 0.82, 10)
      const p = put(0, 3.7, 0.35)
      const c = neon.pick('wide')
      neon.sign(b, c, pose(p.x, p.y, p.z, rot), w, w / 3, false, 0.4)
      neon.light(c, p.x + inX * 5, p.z + inZ * 5, 5, 7)
    } else if (r() < 0.3) {
      const w = 5 + r() * 3.5
      const h = w * 4
      if (h + 8 > t.h) continue
      const s = r() < 0.5 ? -1 : 1
      const p = put(s * t.w * 0.28, 8 + (t.h - h - 8) * (0.45 + r() * 0.5) + h / 2, 0.3)
      neon.sign(b, neon.pick('tall'), pose(p.x, p.y, p.z, rot), w, h, false, 0.8)
    }
  }
  return { group: b.build(mats, { cast: false }), colliders: [], zones: [], lights: [] }
}
