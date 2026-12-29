import type RAPIER from '@dimforge/rapier3d'
import * as THREE from 'three'
import { Batch } from './batch'
import type { Collider } from './kit'
import { patchPBR, type Mats } from './pbr'
import type { Pad } from './player'
import type { View } from './scatter'
import { glow } from './shared'

/**
 * Motion physics: a rigid-body world for the things left lying about.
 *
 * Buildings, lamps and planters are fixed; you and the cars are kinematic, so
 * you push without being pushed; cones, crates and orbs are fully dynamic.
 * Solved by Rapier, fetched after the city is already on screen.
 */

type Kind = 'cone' | 'crate' | 'orb'
type Item = { kind: Kind; body: RAPIER.RigidBody; home: { p: THREE.Vector3; yaw: number }; slot: number; lost: number }
export type Knock = { x: number; y: number; z: number; v: number; kind: Kind }

const CRATE = 0.32
const ORB = 0.36

export class Physics {
  /** Where the crates are stacked: x, z, heading. */
  static readonly WALLS: [number, number, number][] = [[-6.4, 34, 0.35], [24, 49, -0.7], [-39.5, -8, 1.5], [41, -14, 1.2]]
  readonly group = new THREE.Group()
  private world: RAPIER.World
  private items: Item[] = []
  private meshes = new Map<Kind, THREE.InstancedMesh[]>()
  private walker: RAPIER.RigidBody
  private feet: RAPIER.Collider
  private cars: { body: RAPIER.RigidBody; shape: RAPIER.Collider; touching: Set<number> }[] = []
  private left = 0
  private byShape = new Map<number, Item>()
  /** Things a car hit since last asked. */
  knocks: Knock[] = []

  constructor(R: typeof RAPIER, fixed: Collider[], pads: Pad[], cars: { x: number; z: number; yaw: number }[], mats: Mats, density: number) {
    const w = (this.world = new R.World({ x: 0, y: -9.81, z: 0 }))
    const turn = (yaw: number) => ({ x: 0, y: Math.sin(yaw / 2), z: 0, w: Math.cos(yaw / 2) })
    w.createCollider(R.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0).setFriction(0.8))
    for (const c of fixed) {
      const hh = Math.min(c.h, 12) / 2
      const d = c.t === 'circle' ? R.ColliderDesc.cylinder(hh, c.r) : R.ColliderDesc.cuboid(c.hw, hh, c.hd).setRotation(turn(c.rot))
      w.createCollider(d.setTranslation(c.x, hh, c.z))
    }
    for (const p of pads) {
      const d = p.r !== undefined ? R.ColliderDesc.cylinder(p.h / 2, p.r) : R.ColliderDesc.cuboid(p.hw!, p.h / 2, p.hd!).setRotation(turn(p.rot!))
      w.createCollider(d.setTranslation(p.x, p.h / 2, p.z))
    }
    this.walker = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.9, 50))
    this.feet = w.createCollider(R.ColliderDesc.capsule(0.55, 0.3).setFriction(0.3), this.walker)
    for (const c of cars) {
      const body = w.createRigidBody(R.RigidBodyDesc.kinematicPositionBased().setTranslation(c.x, 0, c.z).setRotation(turn(c.yaw)))
      // A low wedge of a nose and a taller cabin, so things ride up and over.
      const shape = w.createCollider(R.ColliderDesc.cuboid(1.02, 0.28, 2.15).setTranslation(0, 0.42, 0.24).setFriction(0.25).setRestitution(0.2), body)
      w.createCollider(R.ColliderDesc.cuboid(0.78, 0.22, 1.1).setTranslation(0, 0.88, -0.1).setFriction(0.25), body)
      this.cars.push({ body, shape, touching: new Set() })
    }

    const spots: { kind: Kind; x: number; y: number; z: number; yaw: number }[] = []
    const free = (x: number, z: number, r: number) =>
      [...fixed, ...cars.map((c): Collider => ({ t: 'circle', x: c.x, z: c.z, r: 2.6, h: 1 }))].every((c) => {
        const dx = x - c.x
        const dz = z - c.z
        if (c.t === 'circle') return Math.hypot(dx, dz) > c.r + r
        const cs = Math.cos(c.rot)
        const sn = Math.sin(c.rot)
        return Math.abs(dx * cs - dz * sn) > c.hw + r || Math.abs(dx * sn + dz * cs) > c.hd + r
      })
    // A slalom on the south-west of the ring road, clear of the courier's route.
    for (let i = 0; i < 12; i++) {
      const a = ((100 + i * 5.2) * Math.PI) / 180
      const r = 38 + (i % 2 ? 1.1 : -1.1)
      spots.push({ kind: 'cone', x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, yaw: a })
    }
    // Walls of crates to walk past, or not.
    const wall = (x: number, z: number, yaw: number, base: number) => {
      if (!free(x, z, base * CRATE)) return
      const step = CRATE * 2 + 0.02
      for (let row = 0; row < base; row++)
        for (let k = 0; k < base - row; k++) {
          const o = (k - (base - row - 1) / 2) * step
          spots.push({ kind: 'crate', x: x + Math.cos(yaw) * o, y: CRATE + 0.005 + row * (CRATE * 2 + 0.004), z: z - Math.sin(yaw) * o, yaw })
        }
    }
    const [south, workshop, west, east] = Physics.WALLS
    wall(...south, density > 0.6 ? 5 : 3)
    wall(...workshop, density > 0.6 ? 5 : 3)
    wall(...west, 4)
    if (density > 0.6) wall(...east, 5)
    for (let i = 0; i < 9; i++) {
      const a = 0.9 + i * 0.27
      const r = 19.6 + (i % 3) * 1.3
      spots.push({ kind: 'orb', x: Math.cos(a) * r, y: ORB + 0.02, z: Math.sin(a) * r, yaw: 0 })
    }

    const count = (k: Kind) => spots.filter((s) => s.kind === k).length
    this.build(mats, { cone: count('cone'), crate: count('crate'), orb: count('orb') })
    const next: Record<Kind, number> = { cone: 0, crate: 0, orb: 0 }
    for (const s of spots) {
      if (!free(s.x, s.z, 0.45)) {
        // Something already stands there. Park it out of sight rather than inside a wall.
        this.write(s.kind, next[s.kind]++, new THREE.Matrix4().makeScale(0, 0, 0))
        continue
      }
      const desc = R.RigidBodyDesc.dynamic().setTranslation(s.x, s.y, s.z).setRotation(turn(s.yaw)).setCanSleep(true)
      if (s.kind === 'orb') desc.setLinearDamping(0.25).setAngularDamping(0.35).setGravityScale(0.72)
      const body = w.createRigidBody(desc.setCcdEnabled(s.kind !== 'cone'))
      const shapes =
        s.kind === 'orb'
          ? [R.ColliderDesc.ball(ORB).setDensity(28).setRestitution(0.78).setFriction(0.5)]
          : s.kind === 'crate'
            ? [R.ColliderDesc.cuboid(CRATE, CRATE, CRATE).setDensity(70).setFriction(0.62).setRestitution(0.08)]
            : [R.ColliderDesc.cone(0.34, 0.17).setTranslation(0, 0.38, 0).setDensity(20).setFriction(0.6), R.ColliderDesc.cuboid(0.21, 0.025, 0.21).setTranslation(0, 0.025, 0).setDensity(420).setFriction(0.7)]
      const item: Item = { kind: s.kind, body, home: { p: new THREE.Vector3(s.x, s.y, s.z), yaw: s.yaw }, slot: next[s.kind]++, lost: 0 }
      for (const d of shapes) this.byShape.set(w.createCollider(d, body).handle, item)
      // Asleep until touched, so a wall of crates costs nothing.
      body.sleep()
      this.items.push(item)
      this.place(item)
    }
    this.flush()
  }

  private build(mats: Mats, n: Record<Kind, number>) {
    const add = (kind: Kind, geo: THREE.BufferGeometry, mat: THREE.Material, cast: boolean) => {
      const m = new THREE.InstancedMesh(geo, mat, n[kind])
      m.castShadow = cast
      m.receiveShadow = true
      m.frustumCulled = false
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      this.group.add(m)
      this.meshes.set(kind, [...(this.meshes.get(kind) ?? []), m])
    }
    const fromBatch = (kind: Kind, b: Batch) =>
      b.build(mats).traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) add(kind, m.geometry, m.material as THREE.Material, m.material !== mats.neon)
      })
    const cone = new Batch()
    cone.cyl('ceramic', 0.035, 0.16, 0.68, [0, 0.38, 0], { seg: 40, color: new THREE.Color('#ff6a2b') })
    cone.box('stone', [0.42, 0.05, 0.42], [0, 0.025, 0], { r: 0.015 })
    cone.torus('neon', 0.118, 0.012, [0, 0.36, 0], { seg: 40, color: glow('#fff0dc', 5) })
    cone.torus('neon', 0.082, 0.012, [0, 0.52, 0], { seg: 40, color: glow('#fff0dc', 5) })
    fromBatch('cone', cone)
    const crate = new Batch()
    const S = CRATE * 2
    crate.box('hull', [S, S, S], [0, 0, 0], { r: 0.035 })
    for (const s of [-1, 1]) {
      crate.box('metal', [S * 0.72, 0.03, 0.012], [0, s * 0.18, CRATE + 0.002], { r: 0.004 })
      crate.box('metal', [S * 0.72, 0.03, 0.012], [0, s * 0.18, -CRATE - 0.002], { r: 0.004 })
      crate.box('neon', [0.008, 0.2, 0.05], [s * (CRATE + 0.002), 0, 0], { color: glow('#ffb35c', 5) })
    }
    crate.box('neon', [0.26, 0.045, 0.008], [0, 0, CRATE + 0.004], { color: glow('#7fe7ff', 3.4) })
    crate.box('neon', [0.26, 0.045, 0.008], [0, 0, -CRATE - 0.004], { color: glow('#7fe7ff', 3.4) })
    fromBatch('crate', crate)
    const orb = patchPBR(new THREE.MeshStandardMaterial({ color: '#dfe8f2', roughness: 0.22, metalness: 0, emissive: glow('#6fd8ff', 0.5) }), 'std')
    add('orb', new THREE.SphereGeometry(ORB, 40, 28), orb, true)
    const bands = new Batch()
    for (const r of [[Math.PI / 2, 0, 0], [0, 0, 0], [0, Math.PI / 2, 0]] as [number, number, number][]) bands.torus('neon', ORB + 0.004, 0.011, [0, 0, 0], { rot: r, seg: 64, tube: 5, color: glow('#9be9ff', 5) })
    fromBatch('orb', bands)
  }

  private write(kind: Kind, slot: number, m: THREE.Matrix4) {
    this.meshes.get(kind)!.forEach((x) => x.setMatrixAt(slot, m))
  }

  private flush() {
    this.meshes.forEach((l) => l.forEach((m) => (m.instanceMatrix.needsUpdate = true)))
  }

  private place(i: Item) {
    const p = i.body.translation()
    const q = i.body.rotation()
    this.write(i.kind, i.slot, M.compose(P.set(p.x, p.y, p.z), Q.set(q.x, q.y, q.z, q.w), ONE))
  }

  /** The guide's shockwave: everything within reach goes outward and up. */
  shock(x: number, z: number, reach = 11) {
    for (const i of this.items) {
      const p = i.body.translation()
      const dx = p.x - x
      const dz = p.z - z
      const d = Math.hypot(dx, dz)
      if (d > reach) continue
      const k = Math.pow(1 - d / reach, 1.3) * i.body.mass()
      const n = Math.max(d, 0.3)
      i.body.applyImpulse({ x: (dx / n) * k * 13, y: k * 7.5, z: (dz / n) * k * 13 }, true)
      i.body.applyTorqueImpulse({ x: (Math.random() - 0.5) * k * 1.1, y: (Math.random() - 0.5) * k * 0.7, z: (Math.random() - 0.5) * k * 1.1 }, true)
    }
  }

  /** Put every crate and cone back where it started. */
  tidy() {
    for (const i of this.items) this.reset(i)
    this.flush()
  }

  private reset(i: Item) {
    i.body.setTranslation(i.home.p, false)
    i.body.setRotation({ x: 0, y: Math.sin(i.home.yaw / 2), z: 0, w: Math.cos(i.home.yaw / 2) }, false)
    i.body.setLinvel({ x: 0, y: 0, z: 0 }, false)
    i.body.setAngvel({ x: 0, y: 0, z: 0 }, false)
    i.body.sleep()
    i.lost = 0
    this.place(i)
  }

  update(dt: number, player: { pos: THREE.Vector3; seated: boolean }, cars: { pos: THREE.Vector3; yaw: number; speed: number; vel: THREE.Vector3 }[]) {
    // Fixed steps, so a slow frame and a fast one knock a crate the same way.
    this.left = Math.min(this.left + dt, 0.1)
    const H = 1 / 60
    const n = Math.floor(this.left / H)
    if (!n) return
    this.left -= n * H
    this.world.timestep = H
    const from = this.walker.translation()
    const to = player.seated ? { x: 0, y: -20, z: 0 } : { x: player.pos.x, y: player.pos.y + 0.87, z: player.pos.z }
    const far = Math.hypot(to.x - from.x, to.z - from.z) > 3 || Math.abs(to.y - from.y) > 3
    if (far) this.walker.setTranslation(to, false)
    const at = cars.map((c, k) => {
      const b = this.cars[k].body
      const p = b.translation()
      if (Math.hypot(p.x - c.pos.x, p.z - c.pos.z) < 5) return p
      // Sent home, not driven: arrive without ploughing through what is between.
      b.setTranslation({ x: c.pos.x, y: c.pos.y, z: c.pos.z }, false)
      return b.translation()
    })
    for (let s = 1; s <= n; s++) {
      const k = s / n
      if (!far) this.walker.setNextKinematicTranslation({ x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, z: from.z + (to.z - from.z) * k })
      cars.forEach((c, i) => {
        const b = this.cars[i].body
        b.setNextKinematicTranslation({ x: at[i].x + (c.pos.x - at[i].x) * k, y: at[i].y + (c.pos.y - at[i].y) * k, z: at[i].z + (c.pos.z - at[i].z) * k })
        b.setNextKinematicRotation({ x: 0, y: Math.sin(c.yaw / 2), z: 0, w: Math.cos(c.yaw / 2) })
      })
      this.world.step()
    }
    cars.forEach((c, i) => {
      const me = this.cars[i]
      if (Math.abs(c.speed) < 2) return me.touching.clear()
      const now = new Set<number>()
      this.world.contactPairsWith(me.shape, (o) => {
        const it = this.byShape.get(o.handle)
        if (!it) return
        now.add(o.handle)
        if (me.touching.has(o.handle)) return
        const p = it.body.translation()
        this.knocks.push({ x: p.x, y: p.y, z: p.z, v: c.vel.length(), kind: it.kind })
      })
      me.touching = now
    })
    let moved = false
    for (const i of this.items) {
      if (i.body.isSleeping()) continue
      moved = true
      const p = i.body.translation()
      // Anything knocked out of the city finds its own way home.
      if (p.y < -3 || Math.hypot(p.x, p.z) > 98) {
        if ((i.lost += dt) > 4) this.reset(i)
      }
      this.place(i)
    }
    if (moved) this.flush()
  }

  /** Skip whole kinds that are nowhere in view. */
  cull(view: View) {
    const seen = new Set<Kind>()
    for (const i of this.items) {
      if (seen.has(i.kind)) continue
      const p = i.body.translation()
      if (view.sees(p.x, p.y, p.z, 1.6)) seen.add(i.kind)
    }
    this.meshes.forEach((l, k) => l.forEach((m) => (m.visible = seen.has(k))))
  }

  get awake() {
    return this.items.filter((i) => !i.body.isSleeping()).length
  }

  get count() {
    return this.items.length
  }

  sample() {
    return this.items.map((i) => ({ kind: i.kind, ...i.body.translation(), moved: Math.hypot(i.body.translation().x - i.home.p.x, i.body.translation().z - i.home.p.z) }))
  }

  dispose() {
    this.world.free()
  }
}

const M = new THREE.Matrix4()
const P = new THREE.Vector3()
const Q = new THREE.Quaternion()
const ONE = new THREE.Vector3(1, 1, 1)
