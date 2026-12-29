import * as THREE from 'three'
import { Batch, sweep } from './batch'
import { pier, TEAL } from './expressway'
import { canvasTex } from './holo'
import type { Collider } from './kit'
import type { FixedLight } from './lightmap'
import { patchPBR, type Mats } from './pbr'
import { glow, rng } from './shared'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Airborne traffic: three lanes of cars looping the skyline. */
export function buildTraffic(mats: Mats, count: number) {
  const b = new Batch()
  const pts = [[0, -2.2], [0.5, -2.1], [0.82, -1.4], [0.95, -0.2], [0.9, 1.1], [0.6, 2.0], [0, 2.3]].map(([x, y]) => new THREE.Vector2(x, y))
  b.add('ceramic', new THREE.LatheGeometry(new THREE.SplineCurve(pts).getPoints(20), 20).rotateX(Math.PI / 2), { scale: [1, 0.42, 1], color: new THREE.Color(0.35, 0.37, 0.42) })
  b.add('stone', new THREE.SphereGeometry(0.7, 20, 12), { at: [0, 0.26, 0.2], scale: [0.8, 0.52, 1.5] })
  b.box('neon', [1.3, 0.07, 0.07], [0, 0, 2.05], { color: glow('#eaf2ff', 9) })
  b.box('neon', [1.4, 0.07, 0.07], [0, 0.05, -2.05], { color: glow('#ff2c1c', 7) })
  b.box('neon', [0.9, 0.03, 2.4], [0, -0.4, 0], { color: glow('#7fd8ff', 2.4) })
  const parts = b.build(mats, { cast: false }).children as THREE.Mesh[]
  const group = new THREE.Group()
  const inst = parts.map((p) => {
    const im = new THREE.InstancedMesh(p.geometry, p.material as THREE.Material, count)
    im.frustumCulled = false
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
    group.add(im)
    return im
  })
  const lane = (r: number, y: number, k: number) =>
    new THREE.CatmullRomCurve3(Array.from({ length: 18 }, (_, i) => {
      const a = (i / 18) * Math.PI * 2 * k
      const rr = r + Math.sin(a * 3 + r) * 10
      return V(Math.cos(a) * rr, y + Math.sin(a * 2 + r) * 6, Math.sin(a) * rr)
    }), true)
  const lanes = [lane(99, 34, 1), lane(103, 41, -1), lane(148, 62, 1), lane(158, 74, -1)]
  const LEN = lanes.map((l) => l.getLength())
  const TABLE = lanes.map((l) => l.getSpacedPoints(400))
  const r = rng(13)
  const cars = Array.from({ length: count }, (_, i) => ({ lane: i % lanes.length, s: r(), v: 15 + r() * 9, side: (r() - 0.5) * 3 }))
  const m = new THREE.Matrix4()
  const p = V(0, 0, 0)
  const q = V(0, 0, 0)
  const up = V(0, 1, 0)
  const sample = (l: number, s: number, o: THREE.Vector3) => {
    const f = (((s % 1) + 1) % 1) * 400
    const i = Math.floor(f)
    return o.lerpVectors(TABLE[l][i % 400], TABLE[l][(i + 1) % 400], f - i)
  }
  return {
    group,
    update(dt: number) {
      cars.forEach((c, i) => {
        c.s = (c.s + (c.v * dt) / LEN[c.lane]) % 1
        sample(c.lane, c.s, p)
        sample(c.lane, c.s + 0.006, q)
        m.lookAt(q, p, up)
        p.y += c.side
        m.setPosition(p)
        for (const im of inst) im.setMatrixAt(i, m)
      })
      for (const im of inst) im.instanceMatrix.needsUpdate = true
    },
  }
}

/** The Last Train itself, still running its loop round the edge of the city. */
export function buildMaglev(mats: Mats) {
  const group = new THREE.Group()
  const pts: THREE.Vector3[] = [V(-34, 6.4, 79), V(-17, 5.3, 77), V(0, 5.3, 77), V(17, 5.3, 77), V(34, 6.4, 79)]
  for (let i = 1; i <= 15; i++) {
    const a = Math.PI / 2 - 0.42 - (i / 16) * (Math.PI * 2 - 0.84)
    const y = 13 - 5.5 * Math.pow(Math.abs(i - 8) / 8, 6)
    pts.push(V(Math.cos(a) * 88, y, Math.sin(a) * 88))
  }
  const track = new THREE.CatmullRomCurve3(pts, true, 'centripetal')
  const len = track.getLength()
  const b = new Batch()
  b.add('hull', sweep(track, 1.5, 0.7, 420, true))
  const rail = (o: number, y: number) => {
    const ps = track.getSpacedPoints(420).slice(0, -1)
    return new THREE.CatmullRomCurve3(ps.map((p, i) => {
      const t = ps[(i + 1) % ps.length].clone().sub(p).setY(0).normalize()
      return V(p.x - t.z * o, p.y + y, p.z + t.x * o)
    }), true)
  }
  for (const s of [-1, 1]) b.add('neon', new THREE.TubeGeometry(rail(s * 0.78, -0.12), 700, 0.035, 5, true), { color: glow('#ffb35c', 3.4) })
  const n = Math.round(len / 15)
  const piers: FixedLight[] = []
  const colliders: Collider[] = []
  for (let i = 0; i < n; i++) {
    const p = track.getPointAt(i / n)
    if (p.z > 60 && Math.abs(p.x) < 24) continue
    const rot = -Math.atan2(p.z, p.x)
    pier(b, new THREE.Matrix4().makeRotationY(rot).setPosition(p.x, 0, p.z), p.y - 0.3, 0.52, 1.35, 0.95)
    // The column, and the floodlights bolted down either side of it.
    colliders.push({ t: 'box', x: p.x, z: p.z, hw: 0.64, hd: 0.54, rot, h: p.y }, { t: 'box', x: p.x, z: p.z, hw: 0.4, hd: 1.4, rot, h: 0.36 })
    piers.push({ x: p.x * 0.97, z: p.z * 0.97, h: 3, color: new THREE.Color(TEAL), power: 7 })
  }
  group.add(b.build(mats, { cast: false }))

  // Carriage: superellipse section lofted along its length, nose cars tapered.
  const L = 13.6
  const car = (nose: number) => {
    const S = 72
    const K = 56
    const pos: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    for (let i = 0; i <= S; i++) {
      const f = i / S
      const z = (f - 0.5) * L
      const e = nose > 0 ? f : 1 - f
      const tip = nose === 0 ? 1 : 1 - Math.pow(Math.max(0, (e - 0.5) / 0.5), 2.6) * 0.86
      const sq = nose === 0 ? 1 : 1 - Math.pow(Math.max(0, (e - 0.5) / 0.5), 2) * 0.3
      for (let k = 0; k <= K; k++) {
        const a = (k / K) * Math.PI * 2 - Math.PI / 2
        const n2 = 2 / 3.4
        const x = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), n2) * 1.42 * (0.35 + 0.65 * tip) * sq
        const y = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), n2) * 1.5 * tip
        pos.push(x, y + 1.62 - (1 - tip) * 0.75, z)
        uv.push(f, k / K)
      }
    }
    for (let i = 0; i < S; i++) for (let k = 0; k < K; k++) {
      const a = i * (K + 1) + k
      idx.push(a, a + 1, a + K + 1, a + 1, a + K + 2, a + K + 1)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
    g.setIndex(idx)
    g.computeVertexNormals()
    return g
  }
  const paint = (emissive: boolean) => {
    const c = document.createElement('canvas')
    c.width = 1024
    c.height = 512
    const x = c.getContext('2d')!
    x.fillStyle = emissive ? '#000' : '#aab0ba'
    x.fillRect(0, 0, 1024, 512)
    for (const v of [0.27, 0.73]) {
      const y = 512 * (1 - v)
      x.fillStyle = emissive ? '#000' : '#0a0d12'
      x.fillRect(20, y - 46, 984, 92)
      for (let k = 0; k < 9; k++) {
        x.fillStyle = emissive ? (k % 4 === 3 ? '#ffe2b8' : '#ffc27a') : '#14181f'
        x.beginPath()
        x.roundRect(52 + k * 104, y - 34, 84, 62, 10)
        x.fill()
      }
      x.fillStyle = emissive ? '#ff8a2c' : '#ff9a4d'
      x.fillRect(0, y + (v < 0.5 ? 60 : -66), 1024, 6)
    }
    return canvasTex(c)
  }
  const mat = patchPBR(new THREE.MeshStandardMaterial({ map: paint(false), emissiveMap: paint(true), emissive: '#ffffff', emissiveIntensity: 3.2, metalness: 0.75, roughness: 0.22, side: THREE.DoubleSide }), 'std')
  const cars = [1, 0, 0, 0, -1].map((nose) => {
    const m = new THREE.Mesh(car(nose), mat)
    if (nose) {
      const h = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.06, 0.08), new THREE.MeshBasicMaterial({ color: nose > 0 ? glow('#f4f7ff', 12) : glow('#ff2a1a', 9) }))
      h.position.set(0, 1.02, nose * (L / 2 - 0.5))
      m.add(h)
    }
    group.add(m)
    return m
  })
  let s = 0.02
  const p = V(0, 0, 0)
  const q = V(0, 0, 0)
  return {
    group,
    cars,
    track,
    /** Floodlights at the foot of each pier. */
    lights: piers,
    colliders,
    update(dt: number) {
      const head = track.getPointAt(s % 1, p)
      const near = Math.hypot(head.x, head.z - 77)
      const v = 7 + 25 * Math.min(1, Math.max(0, (near - 14) / 50))
      s = (s + (v * dt) / len) % 1
      cars.forEach((c, i) => {
        const u = (((s - (i * (L + 0.35)) / len) % 1) + 1) % 1
        track.getPointAt(u, p)
        track.getPointAt((u + 1 / len) % 1, q)
        c.position.copy(p)
        c.lookAt(q)
      })
    },
  }
}
