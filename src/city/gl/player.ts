import * as THREE from 'three'
import type { VRM, VRMHumanBoneName } from '@pixiv/three-vrm'
import { BOUND } from '../places'
import { GIRTH, makeBike, NOSE, RIDE, TAIL, Wake } from './bike'
import type { Car } from './car'
import type { Collider } from './kit'
import type { Mats } from './pbr'
import { damp, wrapAngle } from './shared'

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
const FLAT = new THREE.Quaternion()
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
    new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), color: '#ff5a48', transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }),
  )
  m.visible = false
  return m
}

export class Player {
  readonly root = new THREE.Group()
  readonly body = new THREE.Group()
  /** The hoverbike. */
  readonly boardObj = new THREE.Group()
  readonly wake = new Wake()
  /** What the bike throws on the road. Paint, not a lamp: a real light at your feet burns out your legs. */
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
  private rest = { hipY: 0.9, hipZ: 0, thigh: 0.4, shin: 0.4 }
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
      this.rest = { hipY: h.getNormalizedBoneNode('hips')!.position.y, hipZ: h.getNormalizedBoneNode('hips')!.position.z, thigh: y('leftUpperLeg') - y('leftLowerLeg'), shin: y('leftLowerLeg') - y('leftFoot') }
    }
    this.boardObj.add(makeBike(mats))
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

  /**
   * Push out of anything solid. `ahead` tests a point that far in front of you,
   * for the ends of the bike. An end that has gone into a wall comes back out on
   * the rider's side of it: the nearest way out of a thin wall may be the far one.
   */
  private collide(rad: number, ahead = 0) {
    const p = this.pos
    const ex = Math.sin(this.yaw) * ahead
    const ez = Math.cos(this.yaw) * ahead
    for (const c of this.colliders) {
      if (p.y > c.h) continue
      const dx = p.x - c.x
      const dz = p.z - c.z
      if (c.t === 'circle') {
        // Nearest the post comes to the line from you to that end, not just the end itself.
        const k = ahead ? THREE.MathUtils.clamp(-(dx * ex + dz * ez) / (ahead * ahead), 0, 1) : 0
        let nx = dx + ex * k
        let nz = dz + ez * k
        let d = Math.hypot(nx, nz)
        const m = c.r + rad
        if (d >= m) continue
        if (d < 1e-3) {
          nx = ahead ? ez / ahead : 1
          nz = ahead ? -ex / ahead : 0
          d = 1e-3
        } else {
          nx /= d
          nz /= d
        }
        p.x += nx * (m - d)
        p.z += nz * (m - d)
      } else {
        const cs = Math.cos(c.rot)
        const sn = Math.sin(c.rot)
        const lx = (dx + ex) * cs - (dz + ez) * sn
        const lz = (dx + ex) * sn + (dz + ez) * cs
        const mx = c.hw + rad
        const mz = c.hd + rad
        if (Math.abs(lx) >= mx || Math.abs(lz) >= mz) continue
        const ux = dx * cs - dz * sn
        const uz = dx * sn + dz * cs
        const sx = ahead ? Math.sign(ux) || 1 : Math.sign(lx) || 1
        const sz = ahead ? Math.sign(uz) || 1 : Math.sign(lz) || 1
        // Only through a face you are actually in front of, if there is one.
        const inX = !ahead || Math.abs(ux) > c.hw
        const inZ = !ahead || Math.abs(uz) > c.hd
        const ox = sx * mx - lx
        const oz = sz * mz - lz
        const viaX = inX === inZ ? Math.abs(ox) < Math.abs(oz) : inX
        const px = viaX ? ox : 0
        const pz = viaX ? 0 : oz
        p.x += px * cs + pz * sn
        p.z += -px * sn + pz * cs
      }
    }
    const d = Math.hypot(p.x + ex, p.z + ez)
    if (d > BOUND - rad) {
      const k = (BOUND - rad) / d - 1
      p.x += (p.x + ex) * k
      p.z += (p.z + ez) * k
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
      // The bike only pushes along its own length. Sideways speed has to be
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
    this.lean = damp(this.lean, THREE.MathUtils.clamp(-turn * 0.2, -0.6, 0.6) * this.ride, 6, dt)

    const bx = this.pos.x
    const bz = this.pos.z
    // Substep so a fast bike cannot tunnel through a lamp post.
    const steps = Math.max(1, Math.ceil((this.speed * dt) / 0.18))
    for (let i = 0; i < steps; i++) {
      this.pos.x += (m.x * dt) / steps
      this.pos.z += (m.y * dt) / steps
      if (this.ride > 0.05) {
        const x = this.pos.x
        const z = this.pos.z
        this.collide(GIRTH, NOSE * this.ride)
        this.collide(GIRTH, TAIL * this.ride)
        // Somewhere too short for the bike the two ends push against each other.
        // Never far enough in one go to carry you past a wall.
        const far = Math.hypot(this.pos.x - x, this.pos.z - z)
        if (far > 0.2) {
          this.pos.x = x + ((this.pos.x - x) * 0.2) / far
          this.pos.z = z + ((this.pos.z - z) * 0.2) / far
        }
      }
      this.collide(0.32)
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
    const tip = this.heave * 0.45 - this.air * 0.2
    this.boardObj.rotation.set(tip, 0, this.lean)
    const lift = this.pos.y - ground
    this.halo.visible = this.ride > 0.02
    this.halo.position.y = 0.035 - lift
    this.halo.material.opacity = (this.ride * 0.07) / (1 + lift * 2.2)
    this.body.position.set(0, 0, 0)
    this.body.rotation.set(mix(this.heave, tip, this.ride), 0, this.lean)
    this.pose(dt, hover)
    // The tail light, out behind and leaning with the rest.
    const back = TAIL - 0.3
    const up = hover + 0.85
    const out = -Math.sin(this.lean) * up
    this.wake.update(
      this.pos.x + Math.sin(this.yaw) * back + Math.cos(this.yaw) * out,
      this.pos.y + Math.cos(this.lean) * up,
      this.pos.z + Math.cos(this.yaw) * back - Math.sin(this.yaw) * out,
      this.ride > 0.6 ? THREE.MathUtils.smoothstep(this.speed, 2.5, 8) : 0,
    )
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
    this.wake.update(car.pos.x, 0, car.pos.z, 0)
    this.pos.copy(car.pos)
    this.vel.copy(car.vel)
    this.speed = Math.abs(car.speed)
    this.yaw = car.yaw
    car.body.updateWorldMatrix(true, false)
    car.body.matrixWorld.decompose(this.root.position, this.root.quaternion, this.root.scale)
    this.body.rotation.set(0, 0, 0)
    this.body.position.set(0, 0.29 + car.seat - this.rest.hipY, 0.5)
    const vrm = this.vrm
    if (!vrm) return
    const b = (n: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(n)
    const set = (n: VRMHumanBoneName, x: number, y: number, z: number) => b(n)?.rotation.set(x, y, z)
    const hips = b('hips')
    if (hips) hips.position.set(0, this.rest.hipY, this.rest.hipZ)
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

  /** Bend a limb so its end lands on a point: `aim` is in the bike's space, `bend` is which way the joint goes. */
  private reach(names: [VRMHumanBoneName, VRMHumanBoneName, VRMHumanBoneName], aim: THREE.Vector3, bend: THREE.Vector3, bike: THREE.Matrix4, k: number) {
    const [upper, lower, end] = names.map((n) => this.vrm!.humanoid.getNormalizedBoneNode(n))
    if (!upper?.parent || !lower || !end) return
    upper.updateWorldMatrix(true, false)
    const from = upper.getWorldPosition(new THREE.Vector3())
    const base = upper.parent.getWorldQuaternion(new THREE.Quaternion())
    const to = aim.clone().applyMatrix4(bike).sub(from)
    const a = lower.position.length()
    const b = end.position.length()
    const d = THREE.MathUtils.clamp(to.length(), Math.abs(a - b) + 0.02, (a + b) * 0.995)
    to.normalize()
    const side = bend.clone().transformDirection(bike)
    side.addScaledVector(to, -side.dot(to)).normalize()
    const cos = THREE.MathUtils.clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1)
    const joint = to.clone().multiplyScalar(cos * a).addScaledVector(side, Math.sqrt(1 - cos * cos) * a)
    const turn = (bone: THREE.Vector3, dir: THREE.Vector3, parent: THREE.Quaternion) => new THREE.Quaternion().setFromUnitVectors(bone.clone().normalize(), dir.clone().normalize().applyQuaternion(parent.clone().invert()))
    const q1 = turn(lower.position, joint, base)
    const q2 = turn(end.position, to.clone().multiplyScalar(d).sub(joint), base.clone().multiply(q1))
    upper.quaternion.slerp(q1, k)
    lower.quaternion.slerp(q2, k)
    return base.multiply(q1).multiply(q2)
  }

  /** On the bike: hips on the saddle, chest down over the tank, hands on the bars and feet on the pegs. */
  private straddle(hover: number, k: number) {
    const b = (n: VRMHumanBoneName) => this.vrm!.humanoid.getNormalizedBoneNode(n)
    const ease = (n: VRMHumanBoneName, x: number, y: number, z: number) => b(n)?.quaternion.slerp(new THREE.Quaternion().setFromEuler(new THREE.Euler(x * RAD, y * RAD, z * RAD)), k)
    // Tuck in further the faster you go.
    const tuck = Math.min(1, this.speed / 13)
    const look = -this.lean * 24
    const hips = b('hips')
    if (hips) hips.position.lerp(new THREE.Vector3(0, RIDE.hips.y + hover - Math.max(0, this.squash) * 0.05, RIDE.hips.z), k)
    ease('hips', 22 + tuck * 5, 0, 0)
    ease('spine', 15 + tuck * 3, 0, 0)
    ease('chest', 9 + tuck * 3, look * 0.2, 0)
    ease('neck', -17 - tuck * 4, look * 0.4, 0)
    ease('head', -19 - tuck * 5, look * 0.4, -this.lean * 18)
    this.root.updateWorldMatrix(true, false)
    const bike = this.root.matrixWorld.clone().multiply(new THREE.Matrix4().makeRotationFromEuler(this.boardObj.rotation)).multiply(new THREE.Matrix4().makeTranslation(0, hover, 0))
    const level = new THREE.Quaternion().setFromRotationMatrix(bike)
    for (const [s, x] of [['left', 1], ['right', -1]] as const) {
      const flip = (v: THREE.Vector3) => new THREE.Vector3(v.x * x, v.y, v.z)
      const shin = this.reach([`${s}UpperLeg`, `${s}LowerLeg`, `${s}Foot`], flip(RIDE.peg).add(new THREE.Vector3(0, 0.07, -0.06)), new THREE.Vector3(x * 0.28, 0.1, 1), bike, k)
      const foot = b(`${s}Foot`)
      if (shin && foot) foot.quaternion.slerp(shin.invert().multiply(level).multiply(FLAT.setFromAxisAngle(X, 14 * RAD)), k)
      const wrist = flip(RIDE.grip).add(new THREE.Vector3(0, 0.05, -0.075))
      this.reach([`${s}UpperArm`, `${s}LowerArm`, `${s}Hand`], wrist, new THREE.Vector3(x * 0.75, -0.6, -0.35), bike, k)
      ease(`${s}Hand`, 24, x * -12, 0)
      for (const f of ['Index', 'Middle', 'Ring', 'Little'] as const) for (const seg of ['Proximal', 'Intermediate'] as const) ease(`${s}${f}${seg}` as VRMHumanBoneName, 0, 0, -x * 58)
    }
  }

  private pose(dt: number, hover: number) {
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
    const sq = Math.max(0, this.squash)
    const L = { hip: mix(l.hip, 34, air), knee: mix(l.knee, 58, air), ankle: l.ankle }
    const Q = { hip: mix(r.hip, 8, air), knee: mix(r.knee, 34, air), ankle: r.ankle }
    for (const x of [L, Q]) {
      x.hip += sq * 52
      x.knee += sq * 104
      x.ankle += sq * 48
    }
    set('leftUpperLeg', -L.hip * RAD, 0, 0.02)
    set('rightUpperLeg', -Q.hip * RAD, 0, -0.02)
    set('leftLowerLeg', L.knee * RAD, 0, 0)
    set('rightLowerLeg', Q.knee * RAD, 0, 0)
    set('leftFoot', -L.ankle * RAD, 0, 0)
    set('rightFoot', -Q.ankle * RAD, 0, 0)

    const drop = (x: { hip: number; knee: number }) => this.rest.thigh * Math.cos(x.hip * RAD) + this.rest.shin * Math.cos((x.hip - x.knee) * RAD)
    const hipY = this.rest.hipY - (this.rest.thigh + this.rest.shin) + Math.max(drop(L), drop(Q))
    const s2 = Math.sin(ph * Math.PI * 2)
    const c2 = Math.cos(ph * Math.PI * 2)
    const flight = run * go * 0.035 * Math.max(0, Math.sin(ph * Math.PI * 4 - 1.4))
    const breathe = Math.sin(t * 1.5) * 0.5 + 0.5
    const hips = b('hips')
    if (hips) {
      hips.position.set(-s2 * 0.018 * go, hipY + flight, this.rest.hipZ)
      hips.rotation.set((mix(1, 7, run) * go + sq * 16) * RAD, -c2 * 7 * RAD * go, s2 * 2.4 * RAD * go)
    }
    set('spine', (mix(0, 5, run) * go + breathe * 0.4) * RAD, c2 * 5 * RAD * go, -s2 * 1.6 * RAD * go)
    set('chest', (breathe * 0.9 + mix(0, 3, run) * go) * RAD, c2 * 7 * RAD * go, 0)
    set('neck', -2 * RAD, 0, 0)
    set('head', (Math.sin(t * 0.47) * 1.5 - mix(0, 7, run) * go) * RAD, Math.sin(t * 0.33) * 0.12 * (1 - go) - c2 * 4 * RAD * go, 0)

    const swing = mix(24, 40, run) * go
    const elbow = mix(14, 82, run) * go + 12 * (1 - go)
    const armL = mix(c2 * swing - 4, 0, air)
    const armR = mix(-c2 * swing - 4, 0, air)
    const out = air * 0.8
    const sway = Math.sin(t * 1.5) * 1.2
    const wave = this.wave
    set('leftUpperArm', armL * RAD, 0, mix(-(76 + sway) * RAD, -26 * RAD, out))
    set('rightUpperArm', mix(armR * RAD, 0, wave), 0, mix(mix((76 + sway) * RAD, 34 * RAD, out), -35 * RAD, wave))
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

    if (R > 0.01) this.straddle(hover, R)

    this.blink -= dt
    const bl = this.blink < 0.14 && this.blink > 0 ? Math.sin((this.blink / 0.14) * Math.PI) : 0
    if (this.blink < 0) this.blink = 2 + Math.random() * 3.5
    vrm.expressionManager?.setValue('blink', bl)
    vrm.expressionManager?.setValue('relaxed', 0.25 + 0.35 * wave)
    vrm.update(Math.min(dt, 0.04))
  }
}
