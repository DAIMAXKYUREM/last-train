import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { Mats } from './pbr'

/**
 * Collects hundreds of parts and merges them into one mesh per material.
 *
 * Buildings are written as if every bolt were its own object, then drawn in five
 * or six calls. Colour (and glow, for `neon`) travels per vertex.
 */

export type MatKey = keyof Mats

const WHITE = new THREE.Color(1, 1, 1)
const m4 = new THREE.Matrix4()
const q = new THREE.Quaternion()
const e = new THREE.Euler()

type V3 = [number, number, number]

/** Texture repeats per metre when UVs are projected from position. */
const UV_SCALE = 0.42

function boxProject(g: THREE.BufferGeometry) {
  const p = g.attributes.position
  const n = g.attributes.normal
  const uv = new Float32Array(p.count * 2)
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i))
    const ay = Math.abs(n.getY(i))
    const az = Math.abs(n.getZ(i))
    let u: number
    let v: number
    if (ay > ax && ay > az) {
      u = p.getX(i)
      v = p.getZ(i)
    } else if (ax > az) {
      u = p.getZ(i)
      v = p.getY(i)
    } else {
      u = p.getX(i)
      v = p.getY(i)
    }
    uv[i * 2] = u * UV_SCALE
    uv[i * 2 + 1] = v * UV_SCALE
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
}

export class Batch {
  private parts = new Map<MatKey, THREE.BufferGeometry[]>()
  triangles = 0

  add(
    mat: MatKey,
    geo: THREE.BufferGeometry,
    opts: { at?: V3; rot?: V3; scale?: V3 | number; color?: THREE.Color; matrix?: THREE.Matrix4 } = {},
  ) {
    const g = geo.index ? geo.toNonIndexed() : geo.clone()
    for (const name of Object.keys(g.attributes)) {
      if (name !== 'position' && name !== 'normal') g.deleteAttribute(name)
    }
    g.morphAttributes = {}
    if (opts.matrix) m4.copy(opts.matrix)
    else {
      const s = opts.scale ?? 1
      const sv = typeof s === 'number' ? new THREE.Vector3(s, s, s) : new THREE.Vector3(...s)
      q.setFromEuler(e.set(...(opts.rot ?? [0, 0, 0])))
      m4.compose(new THREE.Vector3(...(opts.at ?? [0, 0, 0])), q, sv)
    }
    g.applyMatrix4(m4)
    if (mat === 'hull' || mat === 'concrete' || mat === 'flood') boxProject(g)
    const c = opts.color ?? WHITE
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      col[i * 3] = c.r
      col[i * 3 + 1] = c.g
      col[i * 3 + 2] = c.b
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    this.triangles += n / 3
    const list = this.parts.get(mat)
    if (list) list.push(g)
    else this.parts.set(mat, [g])
    return this
  }

  /** Bevelled box. The bevel is what catches a highlight and sells the edge. */
  box(mat: MatKey, size: V3, at: V3, opts: { rot?: V3; r?: number; color?: THREE.Color } = {}) {
    const r = Math.min(opts.r ?? 0.05, Math.min(...size) * 0.49)
    const geo = r > 0.004 && mat !== 'neon' ? new RoundedBoxGeometry(...size, 2, r) : new THREE.BoxGeometry(...size)
    return this.add(mat, geo, { at, rot: opts.rot, color: opts.color })
  }

  cyl(mat: MatKey, rt: number, rb: number, h: number, at: V3, opts: { rot?: V3; seg?: number; color?: THREE.Color; open?: boolean } = {}) {
    return this.add(mat, new THREE.CylinderGeometry(rt, rb, h, opts.seg ?? 40, 1, opts.open ?? false), { at, rot: opts.rot, color: opts.color })
  }

  /** Straight round bar between two points. */
  bar(mat: MatKey, a: THREE.Vector3, b: THREE.Vector3, r: number, color?: THREE.Color, seg = 10) {
    const d = b.clone().sub(a)
    const len = d.length()
    const matrix = new THREE.Matrix4().compose(
      a.clone().add(b).multiplyScalar(0.5),
      new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()),
      new THREE.Vector3(1, 1, 1),
    )
    return this.add(mat, new THREE.CylinderGeometry(r, r, len, seg), { matrix, color })
  }

  torus(mat: MatKey, R: number, r: number, at: V3, opts: { rot?: V3; seg?: number; tube?: number; color?: THREE.Color; arc?: number } = {}) {
    return this.add(mat, new THREE.TorusGeometry(R, r, opts.tube ?? 10, opts.seg ?? 96, opts.arc ?? Math.PI * 2), { at, rot: opts.rot ?? [Math.PI / 2, 0, 0], color: opts.color })
  }

  build(mats: Mats, opts: { cast?: boolean } = {}) {
    const group = new THREE.Group()
    for (const [key, geos] of this.parts) {
      const hasUV = geos.every((g) => g.attributes.uv)
      if (!hasUV) geos.forEach((g) => g.deleteAttribute('uv'))
      const merged = mergeGeometries(geos, false)
      geos.forEach((g) => g.dispose())
      if (!merged) continue
      merged.computeBoundingSphere()
      const mesh = new THREE.Mesh(merged, mats[key])
      mesh.castShadow = opts.cast !== false && key !== 'neon' && key !== 'glass'
      mesh.receiveShadow = key !== 'neon'
      mesh.matrixAutoUpdate = false
      group.add(mesh)
    }
    this.parts.clear()
    return group
  }
}

/** Compressed models store positions as clamped 16-bit integers; unpack before transforming. */
export function unpack(g: THREE.BufferGeometry, keep = ['position', 'normal', 'uv']) {
  const out = new THREE.BufferGeometry()
  for (const name of keep) {
    const a = g.attributes[name]
    if (!a) continue
    const f = new Float32Array(a.count * a.itemSize)
    for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) f[i * a.itemSize + k] = a.getComponent(i, k)
    out.setAttribute(name, new THREE.BufferAttribute(f, a.itemSize))
  }
  if (g.index) out.setIndex(new THREE.BufferAttribute(new Uint32Array(g.index.array), 1))
  return out
}

/** A closed tube with a rectangular, softly rounded section swept along a curve. */
export function sweep(curve: THREE.Curve<THREE.Vector3>, w: number, h: number, seg = 120, closed = false, up = new THREE.Vector3(0, 1, 0)) {
  const ring: [number, number][] = []
  const rad = Math.min(w, h) * 0.28
  for (const [cx, cy, a0] of [[w / 2 - rad, h / 2 - rad, 0], [-w / 2 + rad, h / 2 - rad, 1], [-w / 2 + rad, -h / 2 + rad, 2], [w / 2 - rad, -h / 2 + rad, 3]] as const)
    for (let k = 0; k <= 3; k++) {
      const a = (a0 + k / 3) * (Math.PI / 2)
      ring.push([cx + Math.cos(a) * rad, cy + Math.sin(a) * rad])
    }
  const n = ring.length
  const pos: number[] = []
  const idx: number[] = []
  const p = new THREE.Vector3()
  const t = new THREE.Vector3()
  const s = new THREE.Vector3()
  const u = new THREE.Vector3()
  for (let i = 0; i <= seg; i++) {
    const f = closed && i === seg ? 0 : i / seg
    curve.getPointAt(f, p)
    curve.getTangentAt(f, t)
    s.crossVectors(t, up).normalize()
    u.crossVectors(s, t).normalize()
    for (const [a, b] of ring) pos.push(p.x + s.x * a + u.x * b, p.y + s.y * a + u.y * b, p.z + s.z * a + u.z * b)
  }
  for (let i = 0; i < seg; i++)
    for (let k = 0; k < n; k++) {
      const a = i * n + k
      const b = i * n + ((k + 1) % n)
      idx.push(a, b, a + n, b, b + n, a + n)
    }
  if (!closed)
    for (const [base, flip] of [[0, true], [seg * n, false]] as const)
      for (let k = 1; k < n - 1; k++) idx.push(base, base + (flip ? k + 1 : k), base + (flip ? k : k + 1))
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

/** Surface from a function of (u, v) in 0..1, with real thickness. */
export function shell(fn: (u: number, v: number, out: THREE.Vector3) => void, su: number, sv: number, thickness: number) {
  const front = new Float32Array((su + 1) * (sv + 1) * 3)
  const p = new THREE.Vector3()
  for (let j = 0; j <= sv; j++)
    for (let i = 0; i <= su; i++) {
      fn(i / su, j / sv, p)
      p.toArray(front, (j * (su + 1) + i) * 3)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(front, 3))
  const idx: number[] = []
  const w = su + 1
  for (let j = 0; j < sv; j++)
    for (let i = 0; i < su; i++) {
      const a = j * w + i
      idx.push(a, a + 1, a + w, a + 1, a + w + 1, a + w)
    }
  g.setIndex(idx)
  g.computeVertexNormals()
  const nrm = g.attributes.normal
  const count = front.length / 3
  const pos = new Float32Array(count * 6)
  pos.set(front)
  for (let i = 0; i < count; i++) {
    pos[(count + i) * 3] = front[i * 3] - nrm.getX(i) * thickness
    pos[(count + i) * 3 + 1] = front[i * 3 + 1] - nrm.getY(i) * thickness
    pos[(count + i) * 3 + 2] = front[i * 3 + 2] - nrm.getZ(i) * thickness
  }
  const all = idx.slice()
  for (let i = 0; i < idx.length; i += 3) all.push(count + idx[i], count + idx[i + 2], count + idx[i + 1])
  const rim: number[] = []
  for (let i = 0; i <= su; i++) rim.push(i)
  for (let j = 1; j <= sv; j++) rim.push(j * w + su)
  for (let i = su - 1; i >= 0; i--) rim.push(sv * w + i)
  for (let j = sv - 1; j > 0; j--) rim.push(j * w)
  for (let k = 0; k < rim.length; k++) {
    const a = rim[k]
    const b = rim[(k + 1) % rim.length]
    all.push(a, count + a, b, b, count + a, count + b)
  }
  const out = new THREE.BufferGeometry()
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  out.setIndex(all)
  out.computeVertexNormals()
  return out
}

/** A closed skin through a row of rounded-rectangle sections: z, half width, half height, centre y, roundness. */
export function loft(rows: [number, number, number, number, number][], along: number, round: number) {
  const curve = (k: number) => new THREE.CatmullRomCurve3(rows.map((r) => new THREE.Vector3(r[k], 0, 0)), false, 'catmullrom', 0.5)
  const c = [0, 1, 2, 3, 4].map(curve)
  const pos: number[] = []
  const idx: number[] = []
  const at = (k: number, t: number) => c[k].getPoint(t).x
  for (let i = 0; i <= along; i++) {
    const t = i / along
    const [z, w, h, y, n] = [0, 1, 2, 3, 4].map((k) => at(k, t))
    for (let j = 0; j < round; j++) {
      const a = (j / round) * Math.PI * 2
      const e = 2 / Math.max(1.6, n)
      pos.push(Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** e * Math.max(0, w), y + Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** e * Math.max(0, h), z)
    }
  }
  for (let i = 0; i < along; i++)
    for (let j = 0; j < round; j++) {
      const a = i * round + j
      const b = i * round + ((j + 1) % round)
      idx.push(a, b, a + round, b, b + round, a + round)
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}
