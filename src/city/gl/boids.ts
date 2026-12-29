import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { Batch } from './batch'
import { FOG_GLSL } from './fog'
import type { Mats } from './pbr'
import type { View } from './scatter'
import { damp, glow, rng, wrapAngle } from './shared'

/**
 * Flying cars, steered as boids.
 *
 * Nobody is on rails. Each driver knows three things: keep clear of the cars
 * around you, match their speed and heading, do not drift away from them. Add
 * a route to follow and buildings to go round, and traffic comes out: it
 * bunches, streams, overtakes, and closes up again after something scatters it.
 *
 * Neighbours come from a uniform grid. The fleet is instanced: one draw per
 * material and one for all the tail-light trails.
 */

const NEAR = 15
const CLEAR = 9
/** Closer than this and the cars are simply moved apart. */
const TOUCH = 3.6
const HALF = 105
const W = Math.ceil((HALF * 2) / NEAR)
const STEPS = 480

/** Things to fly round: x, z, radius, height. */
const SOLID: [number, number, number, number][] = [
  [0, 0, 8, 14],
  [0, -64, 10, 16],
  [0, -64, 3, 64],
  [55, -34, 10, 20],
  [60, 24, 13, 13],
  [-60, 24, 10, 27],
  [-55, -34, 6, 13],
  [33, 58, 12, 9],
  [-33, 58, 4, 31],
  [0, 74, 14, 14],
]

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Three routes at three heights, so crossing streams pass over one another. */
function routes() {
  const loop = (r: (a: number) => number, y: (a: number) => number, way: 1 | -1) =>
    new THREE.CatmullRomCurve3(
      Array.from({ length: 28 }, (_, i) => {
        const a = (i / 28) * Math.PI * 2 * way
        return V(Math.cos(a) * r(a), y(a), Math.sin(a) * r(a))
      }),
      true,
    )
  return [
    loop((a) => 37 + 4 * Math.sin(a * 4), (a) => 13 + 1.6 * Math.sin(a * 3), 1),
    loop((a) => 47 - 22 * Math.cos(a * 2 + 0.6), (a) => 21 + 2.5 * Math.sin(a * 2), -1),
    loop((a) => 79 + 4 * Math.sin(a * 5), (a) => 27 + 4 * Math.sin(a * 3 + 1), 1),
  ]
}

/** A closed skin through a row of rounded-rectangle sections: z, half width, half height, centre y, roundness. */
function loft(rows: [number, number, number, number, number][], along: number, round: number) {
  const curve = (k: number) => new THREE.CatmullRomCurve3(rows.map((r) => V(r[k], 0, 0)), false, 'catmullrom', 0.5)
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

/** Built to be seen from below: lift rings, belly light, and a full-width tail. */
function model(mats: Mats, detail: number) {
  const b = new Batch()
  const n = (k: number) => Math.max(6, Math.round((k * detail) / 2) * 2)
  b.add('ceramic', loft([[-2.35, 0.62, 0.05, 0.12, 3], [-2.25, 0.92, 0.2, 0.1, 4], [-1.3, 1.02, 0.34, 0.06, 4], [0, 0.98, 0.34, 0.02, 3.6], [1.3, 0.9, 0.24, -0.06, 3.4], [2.2, 0.66, 0.11, -0.14, 3], [2.5, 0.3, 0.03, -0.17, 2.4]], n(44), n(36)))
  b.add('stone', loft([[-1.75, 0.2, 0.02, 0.36, 2.4], [-1.1, 0.62, 0.22, 0.4, 2.8], [-0.1, 0.7, 0.38, 0.38, 2.6], [0.8, 0.6, 0.24, 0.26, 2.6], [1.55, 0.24, 0.02, 0.12, 2.4]], n(32), n(28)))
  b.add('stone', loft([[-1.9, 0.5, 0.03, -0.24, 3], [-1.2, 0.72, 0.1, -0.3, 4], [1, 0.66, 0.1, -0.3, 4], [1.8, 0.3, 0.02, -0.24, 3]], n(16), n(20)))
  for (const s of [-1, 1])
    for (const [z, r] of [[1.32, 0.4], [-1.36, 0.5]] as const) {
      const x = s * (r + 0.98)
      b.box('ceramic', [0.5, 0.09, 0.42], [s * 1, -0.03, z], { r: 0.04 })
      b.torus('ceramic', r, 0.085, [x, -0.04, z], { seg: n(36), tube: n(12) })
      b.torus('neon', r - 0.07, 0.022, [x, -0.1, z], { seg: n(36), tube: detail > 0.8 ? 6 : 3, color: glow('#7fdcff', 6) })
      b.cyl('metal', 0.09, 0.05, 0.16, [x, -0.04, z], { seg: 16 })
      for (let k = 0; k < 5; k++) b.box('metal', [r * 1.86, 0.012, 0.07], [x, -0.03, z], { rot: [0.35, (k / 5) * Math.PI, 0], r: 0.004 })
    }
  for (const s of [-1, 1]) {
    b.box('ceramic', [0.05, 0.42, 0.66], [s * 0.78, 0.44, -1.98], { rot: [-0.45, 0, s * -0.16], r: 0.02 })
    b.box('neon', [0.42, 0.035, 0.04], [s * 0.42, -0.07, 2.33], { rot: [0, s * 0.42, 0], color: glow('#eaf3ff', 12) })
  }
  b.box('neon', [1.66, 0.045, 0.04], [0, 0.17, -2.33], { color: glow('#ff2a1a', 10) })
  b.box('neon', [0.07, 0.02, 2.3], [0, -0.41, -0.1], { color: glow('#7fdcff', 4) })
  return b.build(mats, { cast: false }).children as THREE.Mesh[]
}

/** Two crossed ribbons behind each tail lamp, fading out along their length. */
function trails() {
  const one = (x: number, upright: boolean) => {
    const g = new THREE.PlaneGeometry(1, 1)
    g.translate(0.5, 0, 0)
    if (upright) g.rotateX(Math.PI / 2)
    // Length runs backward from the lamp; width is set in the shader's units.
    const p = g.attributes.position as THREE.BufferAttribute
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i)
      const w = (upright ? p.getZ(i) : p.getY(i)) * 0.09
      p.setXYZ(i, x + (upright ? 0 : w), 0.17 + (upright ? w : 0), -2.36 - u)
    }
    return g
  }
  return mergeGeometries([-0.78, 0.78].flatMap((x) => [one(x, false), one(x, true)]))!
}

export class Boids {
  readonly group = new THREE.Group()
  private p: Float32Array
  private v: Float32Array
  private a: Float32Array
  private yaw: Float32Array
  private bank: Float32Array
  private bankV: Float32Array
  private pitch: Float32Array
  private along: Float32Array
  private want: Float32Array
  private side: Float32Array
  private head = new Int32Array(W * W)
  private next: Int32Array
  private paths: THREE.Vector3[][]
  private meshes: THREE.InstancedMesh[]
  private matrix: THREE.InstancedBufferAttribute
  private t = 0
  /** You, and whoever is filming, when you are up here with them: where, how early they turn away, and how close they may come. */
  readonly wary: { p: THREE.Vector3; r: number; min: number }[] = []

  constructor(
    mats: Mats,
    readonly n: number,
    detail = 1,
  ) {
    const r = rng(1025)
    const curves = routes()
    this.paths = curves.map((c) => c.getSpacedPoints(STEPS).slice(0, STEPS))
    const f = (k: number) => new Float32Array(n * k)
    this.p = f(3)
    this.v = f(3)
    this.a = f(3)
    this.yaw = f(1)
    this.bank = f(1)
    this.bankV = f(1)
    this.pitch = f(1)
    this.along = f(1)
    this.want = f(1)
    this.side = f(2)
    this.next = new Int32Array(n)
    this.matrix = new THREE.InstancedBufferAttribute(f(16), 16).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute
    const paint = ['#dfe5ee', '#c9d2de', '#20242c', '#20242c', '#b3202c', '#e0a02c', '#1d4f8f', '#0f6b62'].map((c) => new THREE.Color(c))
    const own = r
    const tints = Array.from({ length: n }, () => paint[Math.floor(own() * paint.length)])
    const mk = (geo: THREE.BufferGeometry, mat: THREE.Material, tinted: boolean) => {
      const m = new THREE.InstancedMesh(geo, mat, n)
      m.instanceMatrix = this.matrix
      m.frustumCulled = false
      if (tinted) tints.forEach((c, i) => m.setColorAt(i, c))
      this.group.add(m)
      return m
    }
    this.meshes = model(mats, detail).map((m) => mk(m.geometry, m.material as THREE.Material, m.material === mats.ceramic))
    const streak = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `varying float vU; varying float vW; varying vec3 vP;
        void main() {
          vU = -2.36 - position.z; vW = uv.y;
          vec4 w = instanceMatrix * vec4(position.xy, -2.36 - vU * 7.0, 1.0);
          vP = w.xyz; gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `${FOG_GLSL} varying float vU; varying float vW; varying vec3 vP;
        void main() {
          float k = pow(clamp(1.0 - vU, 0.0, 1.0), 2.2) * smoothstep(0.0, 0.5, 0.5 - abs(vW - 0.5));
          gl_FragColor = vec4(vec3(1.0, 0.1, 0.045) * k * 2.6 * (1.0 - cityFog(vP, cameraPosition).a), 1.0);
        }`,
    })
    this.meshes.push(mk(trails(), streak, false))

    const share = [0.42, 0.3, 0.28]
    for (let i = 0; i < n; i++) {
      const k = this.route(i)
      const mates = Math.max(1, Math.round(n * share[k]))
      const s = (((i * 0.618) % 1) * STEPS + r() * (STEPS / mates)) % STEPS
      this.along[i] = s
      this.want[i] = 11.5 + r() * 4.5
      this.side.set([(r() - 0.5) * 7, (r() - 0.5) * 2.6], i * 2)
      const q = this.paths[k][Math.floor(s)]
      const d = this.paths[k][(Math.floor(s) + 1) % STEPS].clone().sub(q).normalize()
      this.p.set([q.x - d.z * this.side[i * 2], q.y + this.side[i * 2 + 1], q.z + d.x * this.side[i * 2]], i * 3)
      this.v.set([d.x * 12, d.y * 12, d.z * 12], i * 3)
      this.yaw[i] = Math.atan2(d.x, d.z)
    }
    this.write(0)
  }

  private route(i: number) {
    const k = i % 12
    return k < 5 ? 0 : k < 9 ? 1 : 2
  }

  /** The shockwave reaches the lower routes: cars are thrown wide and rock back level. */
  shock(x: number, y: number, z: number, reach = 30) {
    for (let i = 0; i < this.n; i++) {
      const j = i * 3
      const dx = this.p[j] - x
      const dy = this.p[j + 1] - y
      const dz = this.p[j + 2] - z
      const d = Math.max(1, Math.hypot(dx, dy, dz))
      if (d > reach) continue
      const k = Math.pow(1 - d / reach, 0.7)
      this.v[j] += (dx / d) * k * 16
      this.v[j + 1] += k * 7
      this.v[j + 2] += (dz / d) * k * 16
      this.bankV[i] += (i % 2 ? 1 : -1) * k * 9
    }
  }

  private cell(x: number) {
    const q = Math.floor((x + HALF) / NEAR)
    return q < 0 ? 0 : q >= W ? W - 1 : q
  }

  update(dt: number) {
    const { p, v, a, n, head, next } = this
    dt = Math.min(dt, 0.04)
    this.t += dt
    head.fill(-1)
    for (let i = 0; i < n; i++) {
      const c = this.cell(p[i * 3]) + W * this.cell(p[i * 3 + 2])
      next[i] = head[c]
      head[c] = i
    }

    for (let i = 0; i < n; i++) {
      const j = i * 3
      const x = p[j]
      const y = p[j + 1]
      const z = p[j + 2]
      const mine = this.route(i)
      const path = this.paths[mine]

      // Where am I on the route? Only ever look a little way ahead of last time.
      let s = Math.floor(this.along[i])
      for (let k = 0; k < 8; k++) {
        const q = path[(s + 1) % STEPS]
        const o = path[s]
        if ((q.x - x) ** 2 + (q.z - z) ** 2 >= (o.x - x) ** 2 + (o.z - z) ** 2) break
        s = (s + 1) % STEPS
      }
      this.along[i] = s
      const g = path[(s + 14) % STEPS]
      const h = path[(s + 15) % STEPS]
      const ux = h.x - g.x
      const uz = h.z - g.z
      const ul = Math.hypot(ux, uz) || 1
      const gx = g.x - (uz / ul) * this.side[i * 2] - x
      const gy = g.y + this.side[i * 2 + 1] - y
      const gz = g.z + (ux / ul) * this.side[i * 2] - z
      const gl = Math.hypot(gx, gy, gz) || 1
      const go = this.want[i]
      let ax = ((gx / gl) * go - v[j]) * 1.5
      let ay = ((gy / gl) * go - v[j + 1]) * 1.8
      let az = ((gz / gl) * go - v[j + 2]) * 1.5

      let m = 0
      let cx = 0
      let cz = 0
      let mx = 0
      let my = 0
      let mz = 0
      for (const { p: o, r, min } of this.wary) {
        const dx = p[j] - o.x
        const dy = p[j + 1] - o.y
        const dz = p[j + 2] - o.z
        const d = Math.hypot(dx, dy, dz)
        if (d < r && d > 1e-3) {
          const f = Math.pow((r - d) / r, 1.3) * 95
          ax += (dx / d) * f
          ay += (dy / d + (i % 2 ? 0.5 : -0.35)) * f
          az += (dz / d) * f
          // However fast you come at them, you never end up inside one.
          if (d < min) {
            p[j] += (dx / d) * (min - d)
            p[j + 1] += (dy / d) * (min - d)
            p[j + 2] += (dz / d) * (min - d)
          }
        }
      }
      const ix = this.cell(x)
      const iz = this.cell(z)
      for (let qz = Math.max(0, iz - 1); qz <= Math.min(W - 1, iz + 1); qz++)
        for (let qx = Math.max(0, ix - 1); qx <= Math.min(W - 1, ix + 1); qx++)
          for (let k = head[qx + W * qz]; k !== -1; k = next[k]) {
            if (k === i) continue
            const l = k * 3
            const dx = p[l] - x
            // Height counts double: passing under someone is not a near miss.
            const dy = (p[l + 1] - y) * 1.7
            const dz = p[l + 2] - z
            const d2 = dx * dx + dy * dy + dz * dz
            if (d2 > NEAR * NEAR || d2 < 1e-6) continue
            if (d2 < CLEAR * CLEAR) {
              const d = Math.sqrt(d2)
              const f = Math.pow((CLEAR - d) / CLEAR, 1.4) * 34
              ax -= (dx / d) * f
              ay -= (dy / d) * f
              az -= (dz / d) * f
            }
            if (this.route(k) !== mine) continue
            m++
            cx += dx
            cz += dz
            mx += v[l]
            my += v[l + 1]
            mz += v[l + 2]
          }
      if (m) {
        ax += (cx / m) * 0.16 + (mx / m - v[j]) * 0.7
        ay += (my / m - v[j + 1]) * 0.7
        az += (cz / m) * 0.16 + (mz / m - v[j + 2]) * 0.7
      }

      // Buildings: slide round whichever side you are already heading for.
      for (const [ox, oz, or, oh] of SOLID) {
        if (y > oh + 3) continue
        const dx = x - ox
        const dz = z - oz
        const d = Math.hypot(dx, dz) || 0.1
        const gap = d - or
        if (gap > 12) continue
        const nx = dx / d
        const nz = dz / d
        const k = Math.pow(1 - Math.max(0, gap) / 12, 2)
        const into = Math.max(0, -(v[j] * nx + v[j + 2] * nz))
        const turn = Math.sign(v[j + 2] * nx - v[j] * nz) || 1
        ax += nx * k * (14 + into * 5) - nz * turn * k * 8
        az += nz * k * (14 + into * 5) + nx * turn * k * 8
      }
      const rr = Math.hypot(x, z)
      if (rr > 87) {
        ax -= (x / rr) * (rr - 87) * 4
        az -= (z / rr) * (rr - 87) * 4
      }
      if (y < 10) ay += (10 - y) * 7
      a[j] = ax
      a[j + 1] = ay
      a[j + 2] = az
    }

    for (let i = 0; i < n; i++) {
      const j = i * 3
      const al = Math.hypot(a[j], a[j + 1], a[j + 2])
      const cap = al > 26 ? 26 / al : 1
      for (let q = 0; q < 3; q++) v[j + q] += (a[j + q] *= cap) * dt
      const s = Math.hypot(v[j], v[j + 1], v[j + 2])
      const top = this.want[i] * 1.35
      const to = s < 5 ? 5 : s > top ? damp(s, top, 2.2, dt) : s
      const k = to / Math.max(s, 1e-4)
      for (let q = 0; q < 3; q++) p[j + q] += (v[j + q] *= k) * dt
      // Steering is advice. Walls are not.
      for (const [ox, oz, or, oh] of SOLID) {
        const dx = p[j] - ox
        const dz = p[j + 2] - oz
        const d = Math.hypot(dx, dz) || 0.1
        if (d >= or || p[j + 1] > oh + 1) continue
        p[j] = ox + (dx / d) * or
        p[j + 2] = oz + (dz / d) * or
        const into = Math.min(0, (v[j] * dx + v[j + 2] * dz) / d)
        v[j] -= (dx / d) * into
        v[j + 2] -= (dz / d) * into
      }
    }
    for (let i = 0; i < n; i++)
      for (let k = next[i]; k !== -1; k = next[k]) this.part(i * 3, k * 3)
    this.write(dt)
  }

  /** Two cars all but touching ease apart, mostly by one going over the other. */
  private part(j: number, l: number) {
    const { p } = this
    const dx = p[j] - p[l]
    const dy = p[j + 1] - p[l + 1]
    const dz = p[j + 2] - p[l + 2]
    const d = Math.hypot(dx, dy, dz)
    if (d >= TOUCH) return
    const f = (TOUCH - d) * 0.12
    const up = dy >= 0 ? 1 : -1
    p[j + 1] += f * up
    p[l + 1] -= f * up
    if (d < 0.01) return
    p[j] += (dx / d) * f * 0.5
    p[l] -= (dx / d) * f * 0.5
    p[j + 2] += (dz / d) * f * 0.5
    p[l + 2] -= (dz / d) * f * 0.5
  }

  private write(dt: number) {
    const { p, v, a, matrix } = this
    for (let i = 0; i < this.n; i++) {
      const j = i * 3
      const flat = Math.hypot(v[j], v[j + 2])
      if (dt) {
        this.yaw[i] = wrapAngle(this.yaw[i] + wrapAngle(Math.atan2(v[j], v[j + 2]) - this.yaw[i]) * (1 - Math.exp(-4.5 * dt)))
        this.pitch[i] = damp(this.pitch[i], -Math.atan2(v[j + 1], Math.max(flat, 4)) * 0.75, 4, dt)
        // Roll is a spring, so a shove rocks it and it settles.
        const across = (a[j] * v[j + 2] - a[j + 2] * v[j]) / Math.max(flat, 1)
        const lean = THREE.MathUtils.clamp(-across * 0.05, -0.75, 0.75)
        this.bankV[i] += ((lean - this.bank[i]) * 26 - this.bankV[i] * 4.2) * dt
        this.bank[i] += this.bankV[i] * dt
      }
      E.set(this.pitch[i], this.yaw[i], this.bank[i], 'YXZ')
      M.compose(P.set(p[j], p[j + 1] + Math.sin(this.t * 1.7 + i) * 0.08, p[j + 2]), Q.setFromEuler(E), ONE).toArray(matrix.array, j * 5 + i)
    }
    matrix.needsUpdate = true
  }

  /** Off when none of them could be seen, overhead or in a puddle. */
  cull(view: View) {
    let any = false
    for (let j = 0; j < this.p.length && !any; j += 3) any = view.sees(this.p[j], this.p[j + 1], this.p[j + 2], 8)
    this.group.visible = any
  }

  /** Flock health, for tests: alignment of 1 is every neighbour heading the same way. */
  measure() {
    const { p, v, n } = this
    let order = 0
    let pairs = 0
    let touching = 0
    let inside = 0
    let bad = 0
    let closest = 99
    let off = 0
    let speed = 0
    for (let i = 0; i < n; i++) {
      const j = i * 3
      const sp = Math.hypot(v[j], v[j + 1], v[j + 2])
      speed += sp / n
      if (!Number.isFinite(p[j] + p[j + 1] + p[j + 2] + sp)) bad++
      if (SOLID.some(([x, z, r, h]) => p[j + 1] < h && Math.hypot(p[j] - x, p[j + 2] - z) < r - 1)) inside++
      const q = this.paths[this.route(i)][Math.floor(this.along[i])]
      off = Math.max(off, Math.hypot(q.x - p[j], q.z - p[j + 2]))
      for (let k = i + 1; k < n; k++) {
        const l = k * 3
        const d = Math.hypot(p[j] - p[l], p[j + 1] - p[l + 1], p[j + 2] - p[l + 2])
        closest = Math.min(closest, d)
        if (d < 2.2) touching++
        if (d > NEAR || this.route(i) !== this.route(k)) continue
        order += (v[j] * v[l] + v[j + 1] * v[l + 1] + v[j + 2] * v[l + 2]) / Math.max(sp * Math.hypot(v[l], v[l + 1], v[l + 2]), 1e-6)
        pairs++
      }
    }
    return { cars: n, alignment: pairs ? +(order / pairs).toFixed(3) : null, pairs, closest: +closest.toFixed(2), touching, insideBuildings: inside, furthestOffRoute: +off.toFixed(1), speed: +speed.toFixed(1), nan: bad }
  }
}

const E = new THREE.Euler()
const M = new THREE.Matrix4()
const P = new THREE.Vector3()
const Q = new THREE.Quaternion()
const ONE = new THREE.Vector3(1, 1, 1)
