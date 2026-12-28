import * as THREE from 'three'
import { placeById, RING } from '../places'
import { city, IDLE_RACE } from '../store'
import { Batch } from './batch'
import type { Built, Zone } from './kit'
import { terminal } from './kit'
import type { Mats } from './pbr'
import { glow } from './shared'

/**
 * Night Courier: carry the camera-ready paper round the city to the Archive
 * before submissions close. A time trial on the hoverboard.
 */

const deg = (d: number, r = RING.r): [number, number] => [Math.cos((d * Math.PI) / 180) * r, Math.sin((d * Math.PI) / 180) * r]
const spoke = (id: string, k: number): [number, number] => {
  const p = placeById(id)!
  return [p.x * k, p.z * k]
}

const ROUTE: [number, number][] = [
  [0, 26], deg(64), deg(38), deg(8), deg(-20), spoke('c1x', 0.76), deg(-52), deg(-78), spoke('hana', 0.7), deg(-112), deg(-148), deg(180), deg(158), deg(196), spoke('archive', 0.72),
]
const LIMIT = 50
const MEDALS: [string, number][] = [['Gold', 28], ['Silver', 36], ['Bronze', LIMIT]]
const KEY = 'night-courier-best'

export class Courier {
  readonly group = new THREE.Group()
  readonly built: Built
  private gates: THREE.Object3D[] = []
  private t = 0
  private last = -1
  onStart: () => void = () => {}

  constructor(mats: Mats) {
    const accent = '#ffb35c'
    const b = new Batch()
    const at = { x: 9.5, z: 21.5 }
    const icon = terminal(b, at, Math.atan2(-at.x, 10 - at.z), accent, 'play')
    this.group.add(b.build(mats), icon)
    const zone: Zone = { id: 'courier', x: at.x, z: at.z, r: 2.6, label: 'Race Night Courier', kind: 'game', target: 'courier' }
    this.built = {
      group: this.group,
      colliders: [{ t: 'circle', x: at.x, z: at.z, r: 0.42, h: 1.4 }],
      zones: [zone],
      lights: [{ x: at.x, z: at.z, h: 2, color: new THREE.Color(accent), power: 6 }],
      noMirror: [icon],
      update: (t) => {
        icon.rotation.y = Math.PI + Math.sin(t * 0.7) * 0.35
      },
    }
    const ringMat = [new THREE.MeshBasicMaterial({ color: glow(accent, 6) }), new THREE.MeshBasicMaterial({ color: glow('#5f7ea6', 1.1) })]
    ROUTE.forEach((p, i) => {
      const prev = ROUTE[Math.max(0, i - 1)]
      const next = ROUTE[Math.min(ROUTE.length - 1, i + 1)]
      const g = new THREE.Group()
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.7, 0.07, 10, 80), ringMat[0])
      const inner = new THREE.Mesh(new THREE.TorusGeometry(2.45, 0.02, 6, 80), ringMat[0])
      g.add(ring, inner)
      g.position.set(p[0], 2.1, p[1])
      g.rotation.y = Math.atan2(next[0] - prev[0], next[1] - prev[1])
      g.userData.set = (on: boolean) => {
        ring.material = inner.material = ringMat[on ? 0 : 1]
      }
      g.visible = false
      this.gates.push(g)
      this.group.add(g)
    })
  }

  get active() {
    const s = city.get().race.state
    return s === 'count' || s === 'run'
  }

  start() {
    const best = Number(localStorage.getItem(KEY)) || null
    this.t = -3
    this.last = -1
    city.set({ race: { ...IDLE_RACE, state: 'count', gates: ROUTE.length, best, count: 3 } })
    this.show(0)
    this.onStart()
  }

  stop() {
    this.gates.forEach((g) => (g.visible = false))
    city.set({ race: IDLE_RACE })
  }

  private show(n: number) {
    this.gates.forEach((g, i) => {
      g.visible = i === n || i === n + 1
      g.userData.set(i === n)
    })
  }

  /** Is this spot on the course? */
  blocks(x: number, z: number, room: number) {
    return ROUTE.some(([bx, bz], i) => {
      if (!i) return false
      const [ax, az] = ROUTE[i - 1]
      const l = (bx - ax) ** 2 + (bz - az) ** 2
      const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (z - az) * (bz - az)) / l))
      return Math.hypot(x - ax - (bx - ax) * t, z - az - (bz - az) * t) < room
    })
  }

  target() {
    return ROUTE[Math.min(city.get().race.gate, ROUTE.length - 1)]
  }

  get clock() {
    return Math.max(0, this.t)
  }

  update(time: number, dt: number, x: number, z: number) {
    const race = city.get().race
    if (race.state !== 'count' && race.state !== 'run') return
    this.t += dt
    if (race.state === 'count') {
      const c = Math.ceil(-this.t)
      if (this.t >= 0) city.set({ race: { ...race, state: 'run', count: 0 } })
      else if (c !== this.last) {
        this.last = c
        city.set({ race: { ...race, count: c } })
      }
      return
    }
    const g = this.gates[race.gate]
    g.scale.setScalar(1 + Math.sin(time * 5) * 0.02)
    if (Math.hypot(x - g.position.x, z - g.position.z) < 3.4) {
      const gate = race.gate + 1
      if (gate === ROUTE.length) {
        const best = race.best === null ? this.t : Math.min(race.best, this.t)
        localStorage.setItem(KEY, best.toFixed(2))
        this.gates.forEach((q) => (q.visible = false))
        city.set({ race: { ...race, gate, state: 'done', time: this.t, best, medal: MEDALS.find(([, s]) => this.t <= s)?.[0] ?? null } })
        return
      }
      this.show(gate)
      city.set({ race: { ...race, gate } })
    }
    if (this.t > LIMIT) {
      this.gates.forEach((q) => (q.visible = false))
      city.set({ race: { ...city.get().race, state: 'done', time: this.t, medal: null } })
    }
  }
}
