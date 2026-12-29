import * as THREE from 'three'
import { TessellateModifier } from 'three/examples/jsm/modifiers/TessellateModifier.js'
import { mergeGeometries, toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Kit } from './car'
import { patchPBR } from './pbr'
import { glow } from './shared'

/**
 * Cars drawn in code, on the same wheelbase as the model so they drive the same.
 *
 * Each starts as its outline from the side. A skin is stretched over that
 * outline, two flanks are cut to match it, and one function says how wide the
 * car is at any height and length, which is what gives it its shape.
 */

type Surface = 'paint' | 'gloss' | 'soft' | 'lamps' | 'glass' | 'tail'
type Coat = { s: Surface; c?: THREE.Color }
/** Along, up. */
type P = [number, number]
/** A corner: along, up, how rounded, and what covers the stretch that starts here. */
type Corner = [number, number, number, Coat?]

const hex = (h: string) => new THREE.Color(h)
const PAINT: Coat = { s: 'paint' }
const BLACK: Coat = { s: 'gloss', c: hex('#0b0d11') }
const LINER = hex('#14161b')
const WHITE = hex('#ffffff')
const GLASS: Coat = { s: 'glass' }
const WHEEL_Y = 0.384

/** Round off the corners of a line, keeping track of what covers each stretch. */
function soften(pts: Corner[], closed = false) {
  const out: { p: P; coat: Coat }[] = []
  const n = pts.length
  let coat = pts[0][3] ?? PAINT
  pts.forEach((c, i) => {
    const before = coat
    if (c[3]) coat = c[3]
    const a = pts[(i - 1 + n) % n]
    const b = pts[(i + 1) % n]
    if (!c[2] || (!closed && (i === 0 || i === n - 1))) return out.push({ p: [c[0], c[1]], coat })
    const la = Math.hypot(a[0] - c[0], a[1] - c[1])
    const lb = Math.hypot(b[0] - c[0], b[1] - c[1])
    const ka = Math.min(c[2], la * 0.48) / la
    const kb = Math.min(c[2], lb * 0.48) / lb
    const steps = 7
    for (let k = 0; k <= steps; k++) {
      const t = k / steps
      const u = 1 - t
      const at = (j: 0 | 1) => u * u * (c[j] + (a[j] - c[j]) * ka) + 2 * u * t * c[j] + t * t * (c[j] + (b[j] - c[j]) * kb)
      out.push({ p: [at(0), at(1)], coat: t < 0.5 ? before : coat })
    }
  })
  return out
}

/** No stretch longer than this, so the curve of the body has something to bend. */
function fine<T extends { p: P }>(line: T[], most = 0.12): T[] {
  return line.flatMap((q, i) => {
    const r = line[i + 1]
    if (!r) return [q]
    const n = Math.max(1, Math.ceil(Math.hypot(r.p[0] - q.p[0], r.p[1] - q.p[1]) / most))
    return Array.from({ length: n }, (_, k) => ({ ...q, p: [q.p[0] + ((r.p[0] - q.p[0]) * k) / n, q.p[1] + ((r.p[1] - q.p[1]) * k) / n] as P }))
  })
}

/** Which way is out, at every point of a line that runs front to back over the top. */
const outward = (line: P[]): P[] =>
  line.map((_, i) => {
    const a = line[Math.max(0, i - 1)]
    const b = line[Math.min(line.length - 1, i + 1)]
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1
    return [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]
  })

const arc = (z: number, r: number, from: number, to: number, n: number): P[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = from + ((to - from) * i) / n
    return [z + Math.cos(a) * r, WHEEL_Y + Math.sin(a) * r]
  })

class Skin {
  private bins = new Map<Surface, THREE.BufferGeometry[]>()

  constructor(
    /** Half the width of the car at a height and a distance along. */
    private wide: (y: number, z: number) => number,
    private round: number,
  ) {}

  put(coat: Coat, geo: THREE.BufferGeometry) {
    const g = geo.index ? geo.toNonIndexed() : geo
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k)
    const p = g.attributes.position
    const nr = g.attributes.normal
    const uv = new Float32Array(p.count * 2)
    const col = new Float32Array(p.count * 3)
    const c = coat.c ?? WHITE
    for (let i = 0; i < p.count; i++) {
      const top = Math.abs(nr.getY(i)) > 0.7
      uv[i * 2] = p.getZ(i) * 1.5
      uv[i * 2 + 1] = (top ? p.getX(i) : p.getY(i)) * 1.5
      col.set([c.r, c.g, c.b], i * 3)
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.bins.set(coat.s, [...(this.bins.get(coat.s) ?? []), g])
  }

  private raw(coat: Coat, pos: number[], crease = 0.5) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    this.put(coat, toCreasedNormals(g, crease))
  }

  box(coat: Coat, size: [number, number, number], at: [number, number, number], rot: [number, number, number] = [0, 0, 0], r = 0.02) {
    const g = coat.s === 'lamps' ? new THREE.BoxGeometry(...size) : new RoundedBoxGeometry(...size, 2, Math.min(r, Math.min(...size) * 0.49))
    g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(1, 1, 1)))
    this.put(coat, g)
  }

  /** The same box on both sides. */
  pair(coat: Coat, size: [number, number, number], at: [number, number, number], rot: [number, number, number] = [0, 0, 0], r = 0.02) {
    this.box(coat, size, at, rot, r)
    this.box(coat, size, [-at[0], at[1], at[2]], [rot[0], -rot[1], -rot[2]], r)
  }

  /** Stretch the skin over the outline and cut both flanks to fit. */
  body(outline: Corner[], o: { belt: number; floor: number; arch: number; facets: number; wheels: [number, number]; windows: Corner[][]; crown: number }) {
    const line = fine(soften(outline))
    const n = outward(line.map((q) => q.p))
    const r = this.round
    const xs = [-1, -0.995, -0.98, -0.955, -0.92, -0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 0.92, 0.955, 0.98, 0.995, 1]
    const at = (i: number, x: number, deep = 0) => {
      const w = this.wide(line[i].p[1], line[i].p[0])
      const t = Math.max(0, (Math.abs(x) - (1 - r / w)) / (r / w))
      const off = -r * (1 - Math.sqrt(Math.max(0, 1 - t * t))) + o.crown * (1 - x * x) - deep
      const z = line[i].p[0] + n[i][0] * off
      const y = line[i].p[1] + n[i][1] * off
      return [x * (this.wide(y, z) - deep), y, z]
    }
    const runs = new Map<Coat, number[]>()
    const lining: number[] = []
    for (let i = 0; i < line.length - 1; i++) {
      const { coat } = line[i]
      const pos = runs.get(coat) ?? []
      runs.set(coat, pos)
      for (let j = 0; j < xs.length - 1; j++) {
        const quad = (deep: number) => [at(i, xs[j], deep), at(i, xs[j + 1], deep), at(i + 1, xs[j], deep), at(i + 1, xs[j + 1], deep)]
        const [a, b, c, d] = quad(0)
        pos.push(...a, ...b, ...c, ...b, ...d, ...c)
        if (coat.s === 'glass') continue
        const [e, f, g, h] = quad(0.035)
        lining.push(...e, ...g, ...f, ...f, ...g, ...h)
      }
    }
    runs.forEach((pos, coat) => this.raw(coat, pos))
    this.raw({ s: 'soft', c: LINER }, lining)

    const edge = line.map((q, i): P => [q.p[0] - n[i][0] * r, q.p[1] - n[i][1] * r])
    const cross = (a: P, b: P): P => [a[0] + ((b[0] - a[0]) * (o.belt - a[1])) / (b[1] - a[1]), o.belt]
    const up = edge.findIndex((p) => p[1] > o.belt)
    const down = edge.length - 1 - [...edge].reverse().findIndex((p) => p[1] > o.belt)
    const F = cross(edge[up - 1], edge[up])
    const B = cross(edge[down], edge[down + 1])
    const dip = Math.asin((WHEEL_Y - o.floor) / o.arch)
    const arches = o.wheels.map((z) => arc(z, o.arch, Math.PI + dip, -dip, o.facets))
    this.flank(PAINT, [...edge.slice(0, up), F, B, ...edge.slice(down + 1), ...[...arches].sort((a, b) => a[0][0] - b[0][0]).flat()], [])
    const holes = o.windows.map((w) => soften(w, true).map((q) => q.p))
    this.flank(PAINT, [F, ...edge.slice(up, down + 1), B], holes)
    for (const h of holes) {
      this.flank(GLASS, h, [], 0.018)
      this.lip(BLACK, [...h, h[0]], 0, 0.05)
    }
    for (const a of arches) {
      this.lip(BLACK, a, -0.014, 0.12)
      this.ribbon(BLACK, a, 0.075, 0.014)
    }
    for (const z of o.wheels) this.well(z, o.arch + 0.01)
  }

  /** A side panel, both sides, with its lining. */
  flank(coat: Coat, outline: P[], holes: P[][], deep = 0) {
    const shape = new THREE.Shape(outline.map(([z, y]) => new THREE.Vector2(z, y)))
    shape.holes = holes.map((h) => new THREE.Path(h.map(([z, y]) => new THREE.Vector2(z, y))))
    const g = new TessellateModifier(0.13, 7).modify(new THREE.ShapeGeometry(shape).toNonIndexed())
    const p = g.attributes.position
    const pos: number[] = []
    const nor: number[] = []
    const side = (s: number, inset: number, out: 1 | -1) => {
      for (let i = 0; i < p.count; i += 3) {
        const cy = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3
        for (const k of s * out > 0 ? [0, 2, 1] : [0, 1, 2]) {
          const y = p.getY(i + k)
          const z = p.getX(i + k)
          pos.push(s * (this.wide(y, z) - inset), y, z)
          // Straight from the width, so the shading does not depend on how the panel was cut up.
          // Measured a little inside the triangle: a crease along the edge belongs to neither side.
          const my = y + (cy - y) * 0.25
          const e = 0.004
          const dy = (this.wide(my + e, z) - this.wide(my - e, z)) / (2 * e)
          const dz = (this.wide(my, z + e) - this.wide(my, z - e)) / (2 * e)
          const l = Math.hypot(1, dy, dz) * out
          nor.push(s / l, -dy / l, -dz / l)
        }
      }
    }
    const flush = (c: Coat) => {
      const q = new THREE.BufferGeometry()
      q.setAttribute('position', new THREE.Float32BufferAttribute(pos.splice(0), 3))
      q.setAttribute('normal', new THREE.Float32BufferAttribute(nor.splice(0), 3))
      this.put(c, q)
    }
    side(1, deep, 1)
    side(-1, deep, 1)
    flush(coat)
    if (coat.s === 'glass') return
    side(1, deep + 0.04, -1)
    side(-1, deep + 0.04, -1)
    flush({ s: 'soft', c: LINER })
  }

  /** The edge of an opening, from the skin inwards. Seen from both sides. */
  lip(coat: Coat, line: P[], from: number, to: number) {
    const pos: number[] = []
    for (const s of [1, -1])
      for (let i = 0; i < line.length - 1; i++) {
        const v = (q: P, d: number) => [s * (this.wide(q[1], q[0]) - d), q[1], q[0]]
        const [a, b, c, d] = [v(line[i], from), v(line[i + 1], from), v(line[i], to), v(line[i + 1], to)]
        pos.push(...a, ...b, ...c, ...b, ...d, ...c, ...a, ...c, ...b, ...b, ...c, ...d)
      }
    this.raw(coat, pos, 0.1)
  }

  /** A band laid along the flanks: seams, stripes, trims. */
  ribbon(coat: Coat, line: P[], width: number, lift: number) {
    const l = fine(line.map((p) => ({ p }))).map((q) => q.p)
    const n = outward(l)
    const pos: number[] = []
    for (const s of [1, -1])
      for (let i = 0; i < l.length - 1; i++) {
        const v = (k: number, e: number) => {
          const z = l[k][0] + n[k][0] * e * width * 0.5
          const y = l[k][1] + n[k][1] * e * width * 0.5
          return [s * (this.wide(y, z) + lift), y, z]
        }
        const [a, b, c, d] = [v(i, 1), v(i + 1, 1), v(i, -1), v(i + 1, -1)]
        pos.push(...a, ...b, ...c, ...b, ...d, ...c, ...a, ...c, ...b, ...b, ...c, ...d)
      }
    this.raw(coat, pos, 0.1)
  }

  private well(z: number, r: number) {
    const dark: Coat = { s: 'soft', c: hex('#07080a') }
    const pos: number[] = []
    const line = arc(z, r, Math.PI + 0.35, -0.35, 20)
    for (const s of [1, -1])
      for (let i = 0; i < line.length - 1; i++) {
        const v = (q: P, x: number) => [s * x, q[1], q[0]]
        const [a, b, c, d] = [v(line[i], 1.03), v(line[i + 1], 1.03), v(line[i], 0.66), v(line[i + 1], 0.66)]
        pos.push(...a, ...b, ...c, ...b, ...d, ...c, ...a, ...c, ...b, ...b, ...c, ...d)
        const hub = [s * 0.66, WHEEL_Y, z]
        pos.push(...c, ...d, ...hub, ...d, ...c, ...hub)
      }
    this.raw(dark, pos, 0.4)
  }

  take(s: Surface) {
    const l = this.bins.get(s)
    const g = l?.length ? mergeGeometries(l) : null
    if (g) g.setIndex([...Array(g.attributes.position.count).keys()])
    return g
  }
}

/** A tyre and what fills it, turned round the axle. `face` is the side you see. */
function wheel(style: 'steel' | 'aero') {
  const skin = new Skin(() => 1, 0.01)
  const turned = (coat: Coat, profile: P[], seg = 44) => {
    const g = new THREE.LatheGeometry(profile.map(([x, r]) => new THREE.Vector2(r, x)), seg)
    skin.put(coat, g.rotateZ(-Math.PI / 2))
  }
  const rubber: Coat = { s: 'soft', c: hex('#0d0e10') }
  turned(rubber, [[-0.14, 0.25], [-0.15, 0.31], [-0.135, 0.365], [-0.1, 0.383], [0.05, 0.383], [0.085, 0.365], [0.1, 0.31], [0.09, 0.25]])
  for (const x of [-0.065, -0.025, 0.015]) turned({ s: 'soft', c: hex('#040405') }, [[x - 0.004, 0.3835], [x, 0.3838], [x + 0.004, 0.3835]])
  if (style === 'steel') {
    const cream: Coat = { s: 'gloss', c: hex('#d9d6cc') }
    turned(cream, [[0.088, 0.262], [0.1, 0.25], [0.085, 0.235], [0.05, 0.22], [0.045, 0.15], [0.07, 0.11], [0.07, 0.0001]])
    turned({ s: 'gloss', c: hex('#aab2bd') }, [[0.07, 0.1], [0.092, 0.085], [0.104, 0.04], [0.106, 0.0001]])
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2
      skin.box({ s: 'soft', c: hex('#050506') }, [0.012, 0.05, 0.028], [0.05, Math.cos(a) * 0.187, Math.sin(a) * 0.187], [a, 0, 0], 0.005)
    }
  } else {
    turned({ s: 'gloss', c: hex('#16181d') }, [[0.088, 0.262], [0.098, 0.25], [0.05, 0.2], [0.03, 0.12], [0.03, 0.0001]])
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * Math.PI * 2
      skin.box({ s: 'gloss', c: hex('#5b626d') }, [0.022, 0.2, 0.075], [0.077, Math.cos(a) * 0.15, Math.sin(a) * 0.15], [a + 0.24, 0, 0.12], 0.008)
    }
    turned({ s: 'gloss', c: hex('#9aa3af') }, [[0.05, 0.07], [0.095, 0.055], [0.1, 0.0001]])
    turned({ s: 'lamps', c: glow('#dcecff', 1.1) }, [[0.094, 0.249], [0.101, 0.244], [0.094, 0.239]], 64)
  }
  return skin
}

/** Three-by-five dots, as on a roof sign. */
const DOTS: Record<string, string> = { T: '111010010010010', A: '010101111101101', X: '101101010101101', I: '111010010010111' }

function cabin(skin: Skin, seat: number, dash: P) {
  const hide: Coat = { s: 'soft', c: hex('#2a2320') }
  const dark: Coat = { s: 'soft', c: hex('#101216') }
  skin.box(dark, [1.56, 0.05, 3.7], [0, 0.2, 0.1])
  // One seat in the middle, where the driver sits.
  skin.box(hide, [0.52, 0.15, 0.56], [0, 0.17 + seat, 0.52], [-0.1, 0, 0], 0.06)
  skin.box(hide, [0.5, 0.66, 0.14], [0, 0.5 + seat, 0.1], [-0.42, 0, 0], 0.06)
  skin.box(hide, [0.26, 0.17, 0.1], [0, 0.92 + seat, -0.09], [-0.36, 0, 0], 0.045)
  skin.pair(hide, [0.09, 0.44, 0.17], [0.25, 0.47 + seat, 0.16], [-0.42, 0, 0], 0.04)
  skin.box(dark, [1.7, 0.2, 0.34], [0, dash[1], dash[0]], [0.12, 0, 0], 0.07)
  skin.box({ s: 'lamps', c: glow('#7fc4e8', 0.5) }, [0.62, 0.006, 0.09], [0, dash[1] + 0.09, dash[0] - 0.14], [0.75, 0, 0])
}

/** Steering wheel, on the end of its column. */
function helm(skin: Skin, at: [number, number, number], dash: P) {
  const g = new THREE.TorusGeometry(0.165, 0.016, 10, 40)
  g.rotateX(-0.45)
  g.translate(...at)
  skin.put({ s: 'soft', c: hex('#0a0b0d') }, g)
  skin.box({ s: 'soft', c: hex('#17191e') }, [0.3, 0.05, 0.03], at, [-0.45, 0, 0])
  const len = Math.hypot(dash[0] - at[2], dash[1] - at[1])
  skin.box({ s: 'soft', c: hex('#0a0b0d') }, [0.06, 0.06, len], [0, (at[1] + dash[1]) / 2, (at[2] + dash[0]) / 2], [Math.atan2(at[1] - dash[1], dash[0] - at[2]), 0, 0])
}

const line = (stops: P[]) => (v: number) => {
  for (let i = 1; i < stops.length; i++) if (v <= stops[i][0]) return THREE.MathUtils.lerp(stops[i - 1][1], stops[i][1], Math.max(0, (v - stops[i - 1][0]) / (stops[i][0] - stops[i - 1][0])))
  return stops[stops.length - 1][1]
}
const taper = (z: number, front: number, back: number) => 1 - front * Math.max(0, (z - 1.3) / 1.05) ** 2 - back * Math.max(0, (-z - 1.1) / 0.85) ** 2

/** A blade: flat planes, one line from nose to roof, light only where it has to be. */
function blade(wheels: [number, number]) {
  const h = line([[0.2, 1.03], [0.86, 1.13], [1.27, 0.72]])
  const skin = new Skin((y, z) => h(y) * taper(z, 0.13, 0.05), 0.022)
  const bar: Coat = { s: 'lamps', c: glow('#e6f0ff', 3.2) }
  const tail: Coat = { s: 'tail' }
  skin.body(
    [
      [2.2, 0.21, 0, BLACK], [2.34, 0.4, 0.02], [2.37, 0.6, 0, bar], [2.366, 0.622, 0, PAINT], [2.34, 0.68, 0.02],
      [1.3, 0.948, 0, BLACK], [1.26, 0.958, 0, GLASS], [0.16, 1.238, 0, BLACK], [0.08, 1.258, 0.03], [-0.5, 1.232, 0, PAINT],
      [-1.88, 1.03, 0.02], [-1.9, 0.92, 0, tail], [-1.904, 0.885, 0, BLACK], [-1.92, 0.5, 0.02], [-1.8, 0.21, 0],
    ],
    { belt: 0.86, floor: 0.21, arch: 0.45, facets: 6, wheels, crown: 0.012, windows: [[[1.12, 0.915, 0.03], [0.14, 1.165, 0.04], [-0.42, 1.158, 0.05], [-0.66, 0.915, 0.05]]] },
  )
  // Louvres down the back, a splitter, sills and a diffuser.
  for (let i = 0; i < 7; i++) skin.box(BLACK, [1.12 - i * 0.012, 0.016, 0.1], [0, 1.212 - i * 0.0235, -0.68 - i * 0.16], [-0.32, 0, 0], 0.006)
  skin.box(BLACK, [1.86, 0.03, 0.34], [0, 0.17, 2.17], [0, 0, 0], 0.012)
  skin.pair(BLACK, [0.12, 0.09, 1.86], [1.01, 0.2, 0.086], [0, 0, 0], 0.03)
  skin.box(BLACK, [1.7, 0.03, 0.4], [0, 0.22, -1.78], [0.3, 0, 0], 0.012)
  for (const x of [-0.6, -0.3, 0, 0.3, 0.6]) skin.box(BLACK, [0.016, 0.14, 0.36], [x, 0.24, -1.82], [0.2, 0, 0], 0.006)
  skin.pair({ s: 'lamps', c: glow('#e6f0ff', 2.2) }, [0.34, 0.014, 0.02], [0.72, 0.43, 2.3], [0, 0.12, 0])
  // Shut lines, and cameras where mirrors would be.
  const seam: Coat = { s: 'soft', c: hex('#050608') }
  skin.ribbon(seam, [[1.0, 0.94], [1.0, 0.3], [-0.52, 0.3], [-0.72, 0.9]], 0.009, 0.002)
  skin.ribbon(seam, [[2.3, 0.63], [1.55, 0.858], [-1.86, 0.858]], 0.007, 0.002)
  skin.pair(BLACK, [0.2, 0.022, 0.05], [1.03, 0.965, 0.98], [0, 0.25, 0.1], 0.008)
  skin.pair(BLACK, [0.016, 0.022, 0.2], [1.128, 0.8, -0.28], [0, 0, 0], 0.006)
  return skin
}

/** A Tokyo cab: upright, big-windowed, and lit up on top. */
function cab(wheels: [number, number]) {
  const flat = line([[0.2, 1.05], [0.62, 1.115], [1.06, 1.085], [1.72, 0.93]])
  // The same profile with the corners worn off it.
  const h = (y: number) => [-0.2, -0.15, -0.1, -0.05, 0, 0.05, 0.1, 0.15, 0.2].reduce((a, d) => a + flat(y + d) / 9, 0)
  const skin = new Skin((y, z) => h(y) * taper(z, 0.12, 0.035), 0.06)
  const chrome: Coat = { s: 'gloss', c: hex('#b9c0ca') }
  skin.body(
    [
      [2.2, 0.22, 0, BLACK], [2.33, 0.34, 0.06], [2.36, 0.46, 0, PAINT], [2.33, 0.8, 0.1], [2.14, 0.96, 0.14],
      [1.52, 1.075, 0.02, BLACK], [1.48, 1.09, 0, GLASS], [0.88, 1.63, 0, PAINT], [0.78, 1.7, 0.14],
      [-1.5, 1.74, 0.16], [-1.74, 1.6, 0.05, GLASS], [-1.86, 1.14, 0, PAINT], [-1.92, 1.0, 0.1], [-1.95, 0.5, 0, BLACK], [-1.93, 0.34, 0.06], [-1.8, 0.22, 0],
    ],
    {
      belt: 1.06, floor: 0.22, arch: 0.45, facets: 26, wheels, crown: 0.03,
      windows: [
        [[1.36, 1.11, 0.03], [0.82, 1.585, 0.08], [0.33, 1.6, 0.05], [0.33, 1.11, 0.04]],
        [[0.24, 1.11, 0.04], [0.24, 1.6, 0.05], [-0.86, 1.62, 0.05], [-0.86, 1.11, 0.04]],
        [[-0.95, 1.11, 0.04], [-0.95, 1.615, 0.05], [-1.5, 1.6, 0.1], [-1.66, 1.11, 0.06]],
      ],
    },
  )
  // Grille, lamps and plate.
  skin.box(BLACK, [1.36, 0.2, 0.04], [0, 0.66, 2.368], [-0.08, 0, 0], 0.02)
  for (let i = 0; i < 4; i++) skin.box(chrome, [1.3, 0.012, 0.03], [0, 0.6 + i * 0.042, 2.393 - i * 0.004], [0, 0, 0], 0.005)
  for (const s of [-1, 1]) {
    for (const [r, coat, z] of [[0.115, chrome, 2.325], [0.095, { s: 'lamps', c: glow('#ffe9c4', 0.9) }, 2.33], [0.05, { s: 'lamps', c: glow('#fff6e6', 1.9) }, 2.332]] as [number, Coat, number][]) {
      const g = new THREE.CylinderGeometry(r, r * 1.06, 0.07, 32).rotateX(Math.PI / 2)
      g.translate(s * 0.8, 0.67, z)
      skin.put(coat, g)
    }
    skin.box({ s: 'lamps', c: glow('#ff9a3c', 1.5) }, [0.12, 0.03, 0.03], [s * 0.8, 0.5, 2.345])
    skin.box({ s: 'tail' }, [0.12, 0.42, 0.05], [s * 0.88, 0.79, -1.972], [0, s * -0.12, 0], 0.02)
    skin.box(chrome, [0.14, 0.44, 0.03], [s * 0.88, 0.79, -1.958], [0, s * -0.12, 0], 0.02)
  }
  const plate: Coat = { s: 'soft', c: hex('#2f7a4a') }
  skin.box(plate, [0.36, 0.17, 0.015], [0, 0.42, 2.372], [-0.1, 0, 0], 0.01)
  skin.box(plate, [0.36, 0.17, 0.015], [0, 0.72, -1.95], [0, 0, 0], 0.01)
  skin.box(chrome, [1.9, 0.05, 0.05], [0, 0.44, -1.96], [0, 0, 0], 0.02)
  // Stripe, seams, handles and fender mirrors.
  const seam: Coat = { s: 'soft', c: hex('#0a0806') }
  skin.ribbon({ s: 'gloss', c: hex('#f1ede2') }, [[2.16, 0.86], [-1.84, 0.93]], 0.085, 0.003)
  skin.ribbon({ s: 'gloss', c: hex('#17503a') }, [[2.16, 0.795], [-1.84, 0.865]], 0.03, 0.0035)
  skin.ribbon(seam, [[1.0, 1.05], [1.0, 0.32], [0.285, 0.32], [0.285, 1.6]], 0.009, 0.005)
  skin.ribbon(seam, [[0.285, 0.32], [-0.62, 0.32]], 0.009, 0.005)
  skin.ribbon(seam, [[-0.905, 1.05], [-0.905, 0.88]], 0.009, 0.005)
  for (const z of [0.42, -0.72]) skin.pair(chrome, [0.024, 0.024, 0.16], [1.108, 1.0, z], [0, 0, 0], 0.01)
  skin.pair(BLACK, [0.1, 0.1, 1.86], [1.03, 0.22, 0.086], [0, 0, 0], 0.03)
  for (const s of [-1, 1]) {
    skin.box(chrome, [0.016, 0.16, 0.016], [s * 0.92, 1.02, 1.78], [0, 0, s * -0.25], 0.006)
    skin.box(BLACK, [0.17, 0.11, 0.05], [s * 0.95, 1.13, 1.77], [0, s * 0.2, 0], 0.025)
  }
  skin.box(BLACK, [0.5, 0.012, 0.014], [-0.3, 1.13, 1.475], [0, 0, 0.16], 0.004)
  skin.box(BLACK, [0.5, 0.012, 0.014], [0.36, 1.13, 1.475], [0, 0, 0.16], 0.004)
  // The roof lamp: a warm lozenge with its name in dots, front and back.
  skin.box(BLACK, [0.62, 0.04, 0.24], [0, 1.762, 0.35], [0, 0, 0], 0.015)
  skin.box({ s: 'gloss', c: hex('#e9e2cf') }, [0.58, 0.19, 0.17], [0, 1.865, 0.35], [0, 0, 0], 0.06)
  for (const s of [-1, 1])
    [...'TAXI'].forEach((ch, k) =>
      [...DOTS[ch]].forEach((on, i) => {
        if (on === '1') skin.box({ s: 'lamps', c: glow('#ff8a2a', 3.2) }, [0.021, 0.021, 0.008], [s * (-0.195 + k * 0.112 + (i % 3) * 0.026), 1.917 - Math.floor(i / 3) * 0.026, 0.35 + s * 0.087])
      }),
    )
  return skin
}

export type Design = 'blade' | 'cab'

/** Turn a design into the same kind of kit the model gives, borrowing its lacquer and glass. */
export function buildKit(design: Design, from: Kit): Kit {
  const zs = from.wheels.map((w) => w.at.z)
  const ends: [number, number] = [Math.max(...zs), Math.min(...zs)]
  const seat = design === 'cab' ? 0.24 : 0
  const skin = design === 'cab' ? cab(ends) : blade(ends)
  const dash: P = design === 'cab' ? [1.3, 0.98] : [1.2, 0.8]
  cabin(skin, seat, dash)
  helm(skin, [0, 0.6 + seat, 0.86], dash)

  const borrow = (name: RegExp) => from.body.find((p) => name.test(p.mat.name))!.mat.clone()
  const own = (name: string, o: THREE.MeshStandardMaterialParameters) => Object.assign(patchPBR(new THREE.MeshStandardMaterial({ vertexColors: true, ...o }), 'std'), { name }) as unknown as THREE.MeshPhysicalMaterial
  const mats: Record<Surface, THREE.MeshPhysicalMaterial> = {
    paint: patchPBR(borrow(/paint 1/i), 'std') as THREE.MeshPhysicalMaterial,
    glass: patchPBR(borrow(/glass/i), 'std') as THREE.MeshPhysicalMaterial,
    tail: patchPBR(borrow(/brakelight/i), 'std') as THREE.MeshPhysicalMaterial,
    gloss: own('Gloss', { metalness: 0.45, roughness: 0.32 }),
    soft: own('Soft', { metalness: 0, roughness: 0.82 }),
    lamps: Object.assign(new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), { name: 'Lamps' }) as unknown as THREE.MeshPhysicalMaterial,
  }
  const parts = (s: Skin) => (Object.keys(mats) as Surface[]).flatMap((k) => {
    const geo = s.take(k)
    return geo ? [{ geo, mat: mats[k] }] : []
  })
  const right = parts(wheel(design === 'cab' ? 'steel' : 'aero'))
  // The other side is the same wheel turned round, not mirrored, so it still faces out.
  const left = right.map((p) => ({ ...p, geo: p.geo.clone().rotateY(Math.PI) }))
  return {
    body: parts(skin),
    wheels: from.wheels.map((w) => ({ at: w.at, front: w.front, spin: w.at.x > 0 ? right : left, still: [] })),
    seat,
    tall: design === 'cab' ? 1.96 : 1.3,
    simple: true,
    label: design === 'cab' ? 'Drive the taxi' : 'Drive the Blade',
  }
}
