import * as THREE from 'three'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { BOUND } from '../places'
import { Batch, shell } from './batch'
import type { Car } from './car'
import type { Collider } from './kit'
import type { Mats } from './pbr'
import { damp, glow, wrapAngle } from './shared'

/**
 * The walker.
 *
 * Gait is synthesised from joint-angle curves (degrees across one stride, heel
 * strike at 0) rather than a recorded clip. The hips are then dropped until the
 * lower foot meets the ground, which is where the bob comes from: nothing is
 * bouncing the body, the legs are holding it up.
 */

type Curve = [number, number][]

const WALK: Record<'hip' | 'knee' | 'ankle', Curve> = {
  hip: [[0, 27], [0.12, 22], [0.3, 6], [0.5, -11], [0.6, -8], [0.75, 17], [0.88, 29]],
  knee: [[0, 5], [0.13, 19], [0.3, 9], [0.42, 6], [0.55, 24], [0.7, 61], [0.84, 34], [0.95, 6]],
  ankle: [[0, 2], [0.07, -6], [0.3, 6], [0.46, 12], [0.6, -19], [0.75, -3], [0.88, 3]],
}
const RUN: typeof WALK = {
  hip: [[0, 38], [0.15, 26], [0.35, -10], [0.45, -14], [0.6, 14], [0.75, 48], [0.88, 50]],
  knee: [[0, 18], [0.13, 40], [0.3, 22], [0.4, 20], [0.55, 74], [0.68, 104], [0.82, 72], [0.94, 26]],
  ankle: [[0, 6], [0.15, 22], [0.35, -22], [0.5, -16], [0.7, 0], [0.9, 8]],
}

function at(c: Curve, t: number) {
  const n = c.length
  t = ((t % 1) + 1) % 1
  let i = n - 1
  for (let k = 0; k < n; k++) if (c[k][0] <= t) i = k
  if (t < c[0][0]) i = n - 1
  const P = (k: number): [number, number] => {
    const w = Math.floor(k / n)
    const q = c[((k % n) + n) % n]
    return [q[0] + w, q[1]]
  }
  const tt = i === n - 1 && t < c[0][0] ? t + 1 : t
  const [p0, p1, p2, p3] = [P(i - 1), P(i), P(i + 1), P(i + 2)]
  const f = (tt - p1[0]) / (p2[0] - p1[0])
  const m1 = ((p2[1] - p0[1]) / (p2[0] - p0[0])) * (p2[0] - p1[0])
  const m2 = ((p3[1] - p1[1]) / (p3[0] - p1[0])) * (p2[0] - p1[0])
  const f2 = f * f
  const f3 = f2 * f
  return (2 * f3 - 3 * f2 + 1) * p1[1] + (f3 - 2 * f2 + f) * m1 + (-2 * f3 + 3 * f2) * p2[1] + (f3 - f2) * m2
}

const RAD = Math.PI / 180
const X = new THREE.Vector3(1, 0, 0)
const mix = THREE.MathUtils.lerp

export type Input = { x: number; y: number; board: boolean; jump: boolean }
export type Pad = { x: number; z: number; r?: number; hw?: number; hd?: number; rot?: number; h: number }

function halo() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  g.addColorStop(0, 'rgba(255,255,255,0.75)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.32)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 128, 128)
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 3.1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: '#45cfff', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  m.visible = false
  return m
}

export class Player {
  readonly root = new THREE.Group()
  readonly body = new THREE.Group()
  readonly boardObj = new THREE.Group()
  /** What the board throws on the road. Paint, not a lamp: a real light at your feet burns out your legs. */
  readonly halo = halo()
  pos = new THREE.Vector3()
  vel = new THREE.Vector3()
  yaw = Math.PI
  speed = 0
  private phase = 0
  private ride = 0
  private lean = 0
  private vy = 0
  private air = 0
  private momentum = new THREE.Vector2()
  private heave = 0
  private squash = 0
  private squashV = 0
  /** Speed of a landing this frame, if there was one. */
  landed = 0
  /** A foot came down this frame. */
  stepped = false
  private rest = { hipY: 0.9, thigh: 0.4, shin: 0.4 }
  private blink = 2
  private t = 0
  wave = 0

  constructor(
    private vrm: VRM | null,
    mats: Mats,
    private colliders: Collider[],
    private pads: Pad[],
  ) {
    this.root.add(this.body, this.boardObj, this.halo)
    if (vrm) {
      this.body.add(vrm.scene)
      vrm.scene.traverse((o) => {
        o.frustumCulled = false
        const m = o as THREE.Mesh
        if (m.isMesh) m.castShadow = true
      })
      const h = vrm.humanoid
      const y = (n: VRMHumanBoneName) => h.getNormalizedBoneNode(n)?.getWorldPosition(new THREE.Vector3()).y ?? 0
      vrm.scene.updateMatrixWorld(true)
      this.rest = { hipY: h.getNormalizedBoneNode('hips')!.position.y, thigh: y('leftUpperLeg') - y('leftLowerLeg'), shin: y('leftLowerLeg') - y('leftFoot') }
    }
    const b = new Batch()
    const deck = (lift: number, w: number) => (u: number, v: number, o: THREE.Vector3) => {
      const k = v * 2 - 1
      const taper = Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(k), 4)))
      o.set((u - 0.5) * w * taper, lift + Math.pow(Math.abs(k), 3) * 0.13, k * 0.82)
    }
    b.add('ceramic', shell(deck(0.2, 0.46), 14, 48, 0.035))
    b.add('stone', shell(deck(0.206, 0.3), 10, 40, 0.012))
    for (const s of [-1, 1]) {
      b.cyl('metal', 0.1, 0.13, 0.05, [0, 0.13, s * 0.5], { seg: 36 })
      b.add('neon', new THREE.TorusGeometry(0.1, 0.013, 8, 48).rotateX(Math.PI / 2), { at: [0, 0.105, s * 0.5], color: glow('#7fe7ff', 9) })
    }
    b.box('neon', [0.02, 0.012, 1.15], [0, 0.155, 0], { color: glow('#7fe7ff', 6) })
    this.boardObj.add(b.build(mats))
  }

  place(x: number, z: number, yaw: number) {
    this.pos.set(x, this.floor(x, z), z)
    this.vel.set(0, 0, 0)
    this.momentum.set(0, 0)
    this.yaw = yaw
  }

  floor(x: number, z: number) {
    let h = 0
    for (const p of this.pads) {
      const dx = x - p.x
      const dz = z - p.z
      if (p.r !== undefined) {
        if (dx * dx + dz * dz < p.r * p.r) h = Math.max(h, p.h)
      } else {
        const c = Math.cos(p.rot!)
        const s = Math.sin(p.rot!)
        if (Math.abs(dx * c - dz * s) < p.hw! && Math.abs(dx * s + dz * c) < p.hd!) h = Math.max(h, p.h)
      }
    }
    return h
  }

  private collide(rad: number) {
    const p = this.pos
    for (const c of this.colliders) {
      if (p.y > c.h) continue
      const dx = p.x - c.x
      const dz = p.z - c.z
      if (c.t === 'circle') {
        const d = Math.hypot(dx, dz)
        const m = c.r + rad
        if (d < m && d > 1e-4) {
          p.x = c.x + (dx / d) * m
          p.z = c.z + (dz / d) * m
        }
      } else {
        const cs = Math.cos(c.rot)
        const sn = Math.sin(c.rot)
        const lx = dx * cs - dz * sn
        const lz = dx * sn + dz * cs
        const ox = c.hw + rad - Math.abs(lx)
        const oz = c.hd + rad - Math.abs(lz)
        if (ox > 0 && oz > 0) {
          const nx = ox < oz ? lx + Math.sign(lx) * ox : lx
          const nz = ox < oz ? lz : lz + Math.sign(lz) * oz
          p.x = c.x + nx * cs + nz * sn
          p.z = c.z - nx * sn + nz * cs
        }
      }
    }
    const d = Math.hypot(p.x, p.z)
    if (d > BOUND - rad) {
      p.x *= (BOUND - rad) / d
      p.z *= (BOUND - rad) / d
    }
  }

  update(dt: number, input: Input, camYaw: number) {
    this.t += dt
    const mag = Math.min(1, Math.hypot(input.x, input.y))
    this.ride = damp(this.ride, input.board ? 1 : 0, 7, dt)
    const top = input.board ? 13.5 : 4.1
    const prevYaw = this.yaw
    if (mag > 0.05) {
      const want = camYaw + Math.atan2(-input.x, input.y) + Math.PI
      this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-(input.board ? 5.5 : 12) * dt))
    }
    const fx = Math.sin(this.yaw)
    const fz = Math.cos(this.yaw)
    const m = this.momentum
    const was = m.x * fx + m.y * fz
    if (input.board) {
      // The board only pushes along its own length. Sideways speed has to be
      // scrubbed off, so a hard turn carries you wide before it bites.
      let along = was
      let across = m.x * fz - m.y * fx
      along = damp(along, mag > 0.05 ? top * mag : 0, mag > 0.05 ? 1.9 : 0.55, dt)
      across *= Math.exp(-2.6 * dt)
      m.set(fx * along + fz * across, fz * along - fx * across)
    } else {
      // On foot: legs can only change your momentum so fast, and barely at all in the air.
      const tx = fx * top * mag - m.x
      const tz = fz * top * mag - m.y
      const need = Math.hypot(tx, tz)
      const can = (this.air > 0.3 ? 5 : mag > 0.05 ? 20 : 26) * dt
      const k = need > can ? can / need : 1
      m.set(m.x + tx * k, m.y + tz * k)
    }
    this.speed = m.length()
    if (this.speed < 0.02) {
      this.speed = 0
      m.set(0, 0)
    }
    const push = (m.x * fx + m.y * fz - was) / Math.max(dt, 1e-3)
    this.heave = damp(this.heave, THREE.MathUtils.clamp(push * (input.board ? 0.022 : 0.009), -0.2, 0.2), 7, dt)
    const turn = wrapAngle(this.yaw - prevYaw) / Math.max(dt, 1e-3)
    this.lean = damp(this.lean, THREE.MathUtils.clamp(-turn * 0.16, -0.42, 0.42) * this.ride, 6, dt)

    const bx = this.pos.x
    const bz = this.pos.z
    // Substep so a fast board cannot tunnel through a lamp post.
    const steps = Math.max(1, Math.ceil((this.speed * dt) / 0.18))
    for (let i = 0; i < steps; i++) {
      this.pos.x += (m.x * dt) / steps
      this.pos.z += (m.y * dt) / steps
      this.collide(input.board ? 0.45 : 0.32)
    }
    const moved = Math.hypot(this.pos.x - bx, this.pos.z - bz) / Math.max(dt, 1e-3)
    this.vel.set((this.pos.x - bx) / Math.max(dt, 1e-3), 0, (this.pos.z - bz) / Math.max(dt, 1e-3))

    // Whatever a wall took out of your stride is gone; what is left slides along it.
    if (moved < this.speed * 0.97) {
      m.set(this.vel.x, this.vel.z)
      this.speed = moved
    }

    this.landed = 0
    const ground = this.floor(this.pos.x, this.pos.z)
    if (input.jump && this.pos.y <= ground + 0.02) this.vy = input.board ? 6.2 : 5
    this.vy -= 14 * dt
    this.pos.y += this.vy * dt
    if (this.pos.y <= ground) {
      if (this.vy < -2) {
        this.landed = -this.vy
        this.squashV += -this.vy * 1.15
      }
      this.pos.y = this.vy < -0.5 ? ground : damp(this.pos.y, ground, 18, dt)
      this.vy = 0
    } else if (this.vy <= 0 && this.pos.y - ground < 0.3 && this.air < 0.05) this.pos.y = damp(this.pos.y, ground, 14, dt)
    // Knees: a damped spring that every landing compresses.
    this.squashV += (-150 * this.squash - 17 * this.squashV) * dt
    this.squash = THREE.MathUtils.clamp(this.squash + this.squashV * dt, -0.05, 0.75)
    this.air = damp(this.air, this.pos.y > ground + 0.32 ? 1 : 0, 12, dt)

    this.root.position.copy(this.pos)
    this.root.rotation.set(0, this.yaw, 0)
    const hover = this.ride * (0.16 + Math.sin(this.t * 2.6) * 0.025)
    this.boardObj.visible = this.ride > 0.02
    this.boardObj.position.y = hover - (1 - this.ride) * 0.25
    this.boardObj.scale.setScalar(Math.max(0.001, this.ride))
    this.boardObj.rotation.set(-this.air * 0.2, 0, this.lean)
    const lift = this.pos.y - ground
    this.halo.visible = this.ride > 0.02
    this.halo.position.y = 0.035 - lift
    this.halo.material.opacity = (this.ride * 0.62) / (1 + lift * 2.2)
    this.body.position.set(0, this.ride * (hover + 0.215), 0)
    this.body.rotation.set(this.heave, 0, this.lean * 0.9)
    this.pose(dt)
  }

  /** Seated in a car: the body rides on the car's springs, hands on the wheel. */
  drive(dt: number, car: Car) {
    this.t += dt
    this.ride = 0
    this.lean = 0
    this.air = 0
    this.landed = 0
    this.stepped = false
    this.boardObj.visible = false
    this.halo.visible = false
    this.pos.copy(car.pos)
    this.vel.copy(car.vel)
    this.speed = Math.abs(car.speed)
    this.yaw = car.yaw
    car.body.updateWorldMatrix(true, false)
    car.body.matrixWorld.decompose(this.root.position, this.root.quaternion, this.root.scale)
    this.body.rotation.set(0, 0, 0)
    this.body.position.set(0, 0.29 - this.rest.hipY, 0.5)
    const vrm = this.vrm
    if (!vrm) return
    const b = (n: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(n)
    const set = (n: VRMHumanBoneName, x: number, y: number, z: number) => b(n)?.rotation.set(x, y, z)
    const hips = b('hips')
    if (hips) hips.position.set(0, this.rest.hipY, hips.position.z)
    const back = -24
    set('hips', back * RAD, 0, 0)
    set('spine', 4 * RAD, 0, 0)
    set('chest', 6 * RAD, 0, 0)
    // Look into the corner, a little ahead of the car.
    set('neck', 7 * RAD, car.steer * 0.35, 0)
    set('head', 7 * RAD, car.steer * 0.5, 0)
    for (const [s, k] of [['left', 1], ['right', -1]] as const) {
      set(`${s}UpperLeg`, -68 * RAD, 0, k * 0.1)
      set(`${s}LowerLeg`, 36 * RAD, 0, 0)
      set(`${s}Foot`, 0, 0, 0)
      const upper = b(`${s}UpperArm`)
      const lower = b(`${s}LowerArm`)
      const hand = b(`${s}Hand`)
      if (!upper || !lower || !hand) continue
      const turn = car.steer * 1.6
      const parent = new THREE.Quaternion().setFromAxisAngle(X, (back + 10) * RAD)
      const aim = (rest: THREE.Vector3, world: THREE.Vector3, p: THREE.Quaternion) => new THREE.Quaternion().setFromUnitVectors(rest.clone().normalize(), world.normalize().applyQuaternion(p.clone().invert()))
      upper.quaternion.copy(aim(lower.position, new THREE.Vector3(k * 0.32, -0.66 + k * turn * 0.25, 0.62), parent))
      lower.quaternion.copy(aim(hand.position, new THREE.Vector3(-k * 0.2, 0.22 + k * turn * 0.4, 0.95), parent.clone().multiply(upper.quaternion)))
      hand.rotation.set(0, 0, 0)
      for (const f of ['Index', 'Middle', 'Ring', 'Little'] as const)
        for (const seg of ['Proximal', 'Intermediate'] as const) set(`${s}${f}${seg}` as VRMHumanBoneName, 0, 0, -k * 0.9)
    }
    vrm.update(Math.min(dt, 0.04))
  }

  private pose(dt: number) {
    const vrm = this.vrm
    if (!vrm) return
    const b = (n: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(n)
    const set = (n: VRMHumanBoneName, x: number, y: number, z: number) => b(n)?.rotation.set(x, y, z)
    const t = this.t
    const v = this.speed * (1 - this.ride)
    const run = THREE.MathUtils.smoothstep(v, 1.7, 3.6)
    const go = THREE.MathUtils.smoothstep(v, 0.05, 1)
    const stride = mix(1.35, 2.45, run) * mix(0.7, 1, go)
    const old = this.phase
    this.phase = (this.phase + (v / stride) * dt) % 1
    // A heel comes down twice a stride.
    this.stepped = go > 0.4 && this.air < 0.2 && Math.floor(old * 2) !== Math.floor(this.phase * 2)
    const ph = this.phase
    const R = this.ride
    const air = this.air * (1 - R)

    const leg = (p: number) => ({
      hip: mix(at(WALK.hip, p), at(RUN.hip, p), run) * go,
      knee: mix(at(WALK.knee, p), at(RUN.knee, p), run) * go + (1 - go) * 2,
      ankle: mix(at(WALK.ankle, p), at(RUN.ankle, p), run) * go,
    })
    const l = leg(ph)
    const r = leg(ph + 0.5)
    // Riding: side-on, knees soft, weight low, arms out for balance.
    const crouch = 1 + Math.min(1, this.speed / 13) * 0.55 + Math.abs(this.lean) * 0.6
    const sq = Math.max(0, this.squash)
    const L = { hip: mix(mix(l.hip, 34, air), 25 * crouch, R), knee: mix(mix(l.knee, 58, air), 44 * crouch, R), ankle: mix(l.ankle, 16 * crouch, R) }
    const Q = { hip: mix(mix(r.hip, 8, air), 25 * crouch, R), knee: mix(mix(r.knee, 34, air), 44 * crouch, R), ankle: mix(r.ankle, 16 * crouch, R) }
    for (const x of [L, Q]) {
      x.hip += sq * 52
      x.knee += sq * 104
      x.ankle += sq * 48
    }
    const splay = R * 0.36
    set('leftUpperLeg', -L.hip * RAD, 0, 0.02 + splay)
    set('rightUpperLeg', -Q.hip * RAD, 0, -0.02 - splay)
    set('leftLowerLeg', L.knee * RAD, 0, 0)
    set('rightLowerLeg', Q.knee * RAD, 0, 0)
    set('leftFoot', -L.ankle * RAD, 0, -splay * 0.8)
    set('rightFoot', -Q.ankle * RAD, 0, splay * 0.8)

    const drop = (x: { hip: number; knee: number }) => this.rest.thigh * Math.cos(x.hip * RAD) + this.rest.shin * Math.cos((x.hip - x.knee) * RAD)
    const hipY = this.rest.hipY - (this.rest.thigh + this.rest.shin) + Math.max(drop(L), drop(Q)) * mix(1, Math.cos(splay), R)
    const s2 = Math.sin(ph * Math.PI * 2)
    const c2 = Math.cos(ph * Math.PI * 2)
    const flight = run * go * 0.035 * Math.max(0, Math.sin(ph * Math.PI * 4 - 1.4))
    const breathe = Math.sin(t * 1.5) * 0.5 + 0.5
    const hips = b('hips')
    if (hips) {
      hips.position.y = hipY + flight
      hips.position.x = -s2 * 0.018 * go * (1 - R)
      hips.rotation.set((mix(mix(1, 7, run) * go, 0, R) + sq * 16) * RAD, mix(-c2 * 7 * RAD * go, 1.25, R), s2 * 2.4 * RAD * go * (1 - R))
    }
    const lookBack = R * 1.0
    set('spine', mix(mix(0, 5, run) * go + breathe * 0.4, 12, R) * RAD, mix(c2 * 5 * RAD * go, -lookBack * 0.35, R), -s2 * 1.6 * RAD * go)
    set('chest', mix(breathe * 0.9 + mix(0, 3, run) * go, 7, R) * RAD, mix(c2 * 7 * RAD * go, -lookBack * 0.3, R), 0)
    set('neck', mix(-2, -8, R) * RAD, -lookBack * 0.25, 0)
    set('head', mix(Math.sin(t * 0.47) * 1.5 - mix(0, 7, run) * go, -12, R) * RAD, mix(Math.sin(t * 0.33) * 0.12 * (1 - go) - c2 * 4 * RAD * go, -lookBack * 0.33, R), 0)

    const swing = mix(24, 40, run) * go
    const elbow = mix(14, 82, run) * go + 12 * (1 - go)
    const armL = mix(c2 * swing * 1 - 4, 0, Math.max(R, air))
    const armR = mix(-c2 * swing * 1 - 4, 0, Math.max(R, air))
    const out = Math.max(R, air * 0.8)
    const sway = Math.sin(t * 1.5) * 1.2
    const wave = this.wave
    set('leftUpperArm', armL * RAD, mix(0, -0.35, R), mix(-(76 + sway) * RAD, -26 * RAD - this.lean * 0.5, out))
    set('rightUpperArm', mix(armR * RAD, 0, wave), mix(0, 0.2, R), mix(mix((76 + sway) * RAD, 34 * RAD - this.lean * 0.5, out), -35 * RAD, wave))
    set('leftLowerArm', 0, -mix(elbow, 26, out) * RAD, 0)
    set('rightLowerArm', 0, mix(mix(elbow, 34, out) * RAD, 0.2, wave), mix(0, -1.15 + Math.sin(t * 9) * 0.35, wave))
    set('leftHand', 0, 0, mix(-0.1, 0.1, out))
    set('rightHand', 0, 0, mix(0.1, -0.1, out))
    const curl = mix(0.28, 0.75, run * go) * (1 - out * 0.8) * (1 - wave)
    for (const f of ['Index', 'Middle', 'Ring', 'Little'] as const)
      for (const seg of ['Proximal', 'Intermediate'] as const) {
        set(`left${f}${seg}` as VRMHumanBoneName, 0, 0, -curl)
        set(`right${f}${seg}` as VRMHumanBoneName, 0, 0, curl)
      }

    this.blink -= dt
    const bl = this.blink < 0.14 && this.blink > 0 ? Math.sin((this.blink / 0.14) * Math.PI) : 0
    if (this.blink < 0) this.blink = 2 + Math.random() * 3.5
    vrm.expressionManager?.setValue('blink', bl)
    vrm.expressionManager?.setValue('relaxed', 0.25 + 0.35 * wave)
    vrm.update(Math.min(dt, 0.04))
  }
}
