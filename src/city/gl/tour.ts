import * as THREE from 'three'
import { placeById, type PlaceId } from '../places'
import type { Car } from './car'
import { skyFloor } from './flight'
import { damp } from './shared'

/** The order that tells the story: the work, the projects, the skills behind them, the papers, the person. */
export const STOPS: PlaceId[] = ['hana', 'c1x', 'nit', 'workshop', 'reactor', 'archive', 'campus', 'uplink']

/** How far out to pass each one, and how tall it stands. */
const PASS: Record<string, [number, number]> = { hana: [23, 15], c1x: [21, 15], nit: [22, 11], workshop: [23, 9], reactor: [17, 11], archive: [20, 10], campus: [25, 24], uplink: [18, 31] }
const CRUISE = 21
/** Seconds spent going round each building. */
const LINGER = 8

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z)

/**
 * The car on autopilot: a lap of the city that slows to circle each building,
 * with the camera swinging out so the building is behind the car.
 */
export class Tour {
  /** Which stop is next, or being looked at. */
  i = 0
  done = false
  readonly shot = { x: 0, y: 0, z: 0, from: V(), fov: 52 }
  private at: THREE.Vector3[] = []
  private step = 1
  private marks: { from: number; to: number }[] = []
  private s = 0
  private v = 3
  private side = 0
  private off = V()
  private aim = V()
  private fresh = true

  constructor(x: number, y: number, z: number) {
    const pts = [V(x, y, z)]
    const ends: [number, number][] = []
    STOPS.forEach((id, k) => {
      const p = placeById(id)!
      const [r, h] = PASS[id]
      // Pass on the side facing the middle of the city. The middle itself is passed on the south-west.
      const base = id === 'reactor' ? 2.2 : Math.atan2(-p.z, -p.x)
      const on = (a: number) => V(p.x + Math.cos(a) * r, Math.max(12.5, Math.min(20, h * 0.8)), p.z + Math.sin(a) * r)
      const next = placeById(STOPS[k + 1] ?? 'terminus')!
      const far = (a: number) => Math.hypot(on(a).x - next.x, on(a).z - next.z)
      const way = far(base + 0.9) < far(base - 0.9) ? 1 : -1
      ends.push([pts.length, pts.length + 4])
      for (let q = -2; q <= 2; q++) pts.push(on(base + way * q * 0.42))
    })
    const c = new THREE.CatmullRomCurve3(pts, false, 'centripetal')
    const len = c.getLength()
    const n = Math.round(len)
    c.arcLengthDivisions = n * 2
    c.updateArcLengths()
    this.at = c.getSpacedPoints(n)
    this.step = len / n
    // Never lower than it is safe to fly, and never a sudden climb to get there.
    let ys = this.at.map((p) => Math.max(p.y, skyFloor(p.x, p.z) + 0.8))
    for (let pass = 0; pass < 3; pass++) ys = ys.map((_, i) => {
      let sum = 0
      let w = 0
      for (let k = Math.max(0, i - 9); k <= Math.min(ys.length - 1, i + 9); k++) {
        sum += ys[k]
        w++
      }
      return Math.max(sum / w, skyFloor(this.at[i].x, this.at[i].z) + 0.5)
    })
    this.at.forEach((p, i) => i && (p.y = ys[i]))
    const nearest = (q: THREE.Vector3) => this.at.reduce((b, p, i) => (Math.hypot(p.x - q.x, p.z - q.z) < Math.hypot(this.at[b].x - q.x, this.at[b].z - q.z) ? i : b), 0) * this.step
    this.marks = ends.map(([a, b]) => ({ from: nearest(pts[a]), to: nearest(pts[b]) }))
  }

  get length() {
    return (this.at.length - 1) * this.step
  }

  private point(s: number, o: THREE.Vector3) {
    const f = THREE.MathUtils.clamp(s / this.step, 0, this.at.length - 1.001)
    const i = Math.floor(f)
    return o.lerpVectors(this.at[i], this.at[i + 1], f - i)
  }

  /** On to the next building, with a cut. */
  skip() {
    if (this.i >= STOPS.length - 1) {
      this.done = true
      return
    }
    this.i++
    this.s = Math.max(this.s, this.marks[this.i].from - 16)
    this.v = 14
    this.side = 0
    this.fresh = true
  }

  /** True on a frame that begins with a cut. */
  update(dt: number, car: Car, paused: boolean, portrait: boolean) {
    const m = this.marks[this.i]
    const slow = (m.to - m.from) / LINGER
    const want = paused ? 0 : this.s > m.to ? CRUISE : Math.min(CRUISE, slow + Math.max(0, m.from - this.s) * 0.75)
    this.v = damp(this.v, want, paused ? 3 : 1.7, dt)
    this.s += this.v * dt
    if (this.s > m.to + 5) {
      if (this.i < STOPS.length - 1) this.i++
      else this.done = true
    }
    if (this.s >= this.length - 0.5) this.done = true
    const p = this.point(this.s, V())
    const q = this.point(this.s + 2.5, V())
    car.guide(dt, p, Math.hypot(q.x - p.x, q.z - p.z) > 0.2 ? Math.atan2(q.x - p.x, q.z - p.z) : car.yaw, this.v)

    const here = this.marks[this.i]
    this.side = damp(this.side, this.s > here.from - 9 && this.s < here.to + 2 ? 1 : 0, 1.5, dt)
    const w = this.side * this.side * (3 - 2 * this.side)
    const place = placeById(STOPS[this.i])!
    const tall = PASS[STOPS[this.i]][1]
    const back = portrait ? 1.45 : 1
    const fx = Math.sin(car.yaw)
    const fz = Math.cos(car.yaw)
    const chase = V(-fx * 9 * back, 3.1, -fz * 9 * back)
    const d = Math.hypot(p.x - place.x, p.z - place.z) || 1
    // Out from the building and a little behind, so the car leads across the frame without standing in front of it.
    const away = 11.5 * back
    const lag = portrait ? 3 : 7.5
    const out = V(((p.x - place.x) / d) * away - fx * lag, 3.6, ((p.z - place.z) / d) * away - fz * lag)
    const off = chase.lerp(out, w)
    const aim = V(fx * 7, 0.9, fz * 7).lerp(V((place.x - p.x) * 0.72, (Math.min(tall * 0.6, 15) - p.y) * 0.72 + 1.2, (place.z - p.z) * 0.72), w)
    // Upright, the caption has the bottom half of the screen.
    if (portrait) aim.y -= 5.5
    const cut = this.fresh
    if (cut) {
      this.off.copy(off)
      this.aim.copy(aim)
      this.fresh = false
    }
    for (const k of ['x', 'y', 'z'] as const) {
      this.off[k] = damp(this.off[k], off[k], 3, dt)
      this.aim[k] = damp(this.aim[k], aim[k], 3, dt)
    }
    this.shot.from.copy(p).add(this.off)
    this.shot.from.y = Math.max(this.shot.from.y, skyFloor(this.shot.from.x, this.shot.from.z) - 1.2)
    this.shot.x = p.x + this.aim.x
    this.shot.y = p.y + this.aim.y
    this.shot.z = p.z + this.aim.z
    this.shot.fov = 58 - w * 8
    return cut
  }
}
