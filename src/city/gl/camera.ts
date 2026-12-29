import * as THREE from 'three'
import type { Collider } from './kit'
import type { Player } from './player'
import { skyFloor } from './flight'
import { damp, wrapAngle } from './shared'

const mix = THREE.MathUtils.lerp

export class Rig {
  yaw = 0
  pitch = 0.16
  dist = 4.6
  private want = 4.6
  private idle = 0
  private look = new THREE.Vector3()
  private fresh = true
  /** While set, the camera glides to frame this instead of the player. */
  shot: { x: number; y: number; z: number; from: THREE.Vector3; fov?: number } | null = null
  private lens = 52
  private blend = 0
  private hold: NonNullable<Rig['shot']> | null = null
  /** Set while driving: further back, lower, and quicker to fall in behind. */
  vehicle = false
  private far = 0
  /** Off the ground: further back again, and never below the rooftops. */
  flying = false
  private high = 0
  /** Photo mode. The camera is yours: it does not drift back behind you, and it can go further out. */
  free = false
  private jolt = 0

  constructor(
    readonly cam: THREE.PerspectiveCamera,
    private colliders: Collider[],
  ) {}

  drag(dx: number, dy: number) {
    this.yaw = wrapAngle(this.yaw - dx * 0.0042)
    this.pitch = THREE.MathUtils.clamp(this.pitch + dy * 0.0032, -0.42, 1.15)
    this.idle = 0
  }

  zoom(d: number) {
    this.want = THREE.MathUtils.clamp(this.want * (1 + d), this.free ? 1.4 : 2.2, this.free ? 26 : 11)
  }

  /** A knock, in metres a second. */
  shake(v: number) {
    this.jolt = Math.min(0.22, Math.max(this.jolt, v * 0.018))
  }

  snap() {
    this.fresh = true
  }

  update(dt: number, p: Player, aspect: number) {
    this.idle += dt
    const riding = p.speed > 5 || this.vehicle
    this.far = this.fresh ? Number(this.vehicle) : damp(this.far, this.vehicle ? 1 : 0, 3.5, dt)
    this.high = this.fresh ? Number(this.flying) : damp(this.high, this.flying ? 1 : 0, 1.8, dt)
    this.jolt = damp(this.jolt, 0, 7, dt)
    // Fall in behind the walker once the mouse has been still for a moment.
    if (!this.free && p.speed > 0.6 && this.idle > (riding ? 0.45 : 1.3)) {
      const d = wrapAngle(p.yaw + Math.PI - this.yaw)
      const side = 1 - Math.pow(Math.abs(d) / Math.PI, 6)
      this.yaw = wrapAngle(this.yaw + d * side * (1 - Math.exp(-(this.vehicle ? 3.4 : riding ? 2.3 : 0.95) * dt)))
      if (riding) this.pitch = damp(this.pitch, this.vehicle ? 0.15 + this.high * 0.13 : 0.2, 1.4, dt)
    }
    const portrait = aspect < 0.9
    const target = new THREE.Vector3(p.pos.x, p.pos.y + mix(1.36 + (riding ? 0.25 : 0), 1.15, this.far), p.pos.z)
    if (this.fresh) this.look.copy(target)
    this.look.x = damp(this.look.x, target.x, 14, dt)
    this.look.z = damp(this.look.z, target.z, 14, dt)
    this.look.y = damp(this.look.y, target.y, 7, dt)
    const want = this.want + Math.min(1, p.speed / 13) * 2.1 + (portrait ? 1.1 : 0) + this.far * 1.9 + this.high * 2.2
    const cp = Math.cos(this.pitch)
    const dir = new THREE.Vector3(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp)
    const clear = this.sweep(this.look, dir, want)
    this.dist = this.fresh ? clear : clear < this.dist ? damp(this.dist, clear, 22, dt) : damp(this.dist, clear, 3.2, dt)
    const pos = this.look.clone().addScaledVector(dir, this.dist)
    pos.y = Math.max(pos.y, 0.28)
    if (this.high > 0.01 && this.flying) pos.y = Math.max(pos.y, mix(0, skyFloor(pos.x, pos.z) - 1.2, this.high))
    // Slight shoulder offset, so the walker does not stand on what you look at.
    const right = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw))
    const off = portrait ? 0 : 0.42 * (1 - this.far)
    const lookAt = this.look.clone().addScaledVector(right, off)
    pos.addScaledVector(right, off)

    if (this.shot) this.hold = this.shot
    // A snap is a cut: no gliding in or out.
    if (this.fresh) this.blend = this.shot ? 1 : 0
    this.blend = damp(this.blend, this.shot ? 1 : 0, 3.4, dt)
    if (this.hold && this.blend > 0.002) {
      const e = this.blend * this.blend * (3 - 2 * this.blend)
      pos.lerp(this.hold.from, e)
      lookAt.lerp(new THREE.Vector3(this.hold.x, this.hold.y, this.hold.z), e)
    }
    if (this.jolt > 0.002) pos.add(new THREE.Vector3((Math.random() - 0.5) * this.jolt, (Math.random() - 0.5) * this.jolt, (Math.random() - 0.5) * this.jolt))
    this.cam.position.copy(pos)
    this.cam.lookAt(lookAt)
    const base = portrait ? 66 : aspect < 1.3 ? 60 : 52
    const fov = base + Math.min(1, Math.max(0, (p.speed - 4) / 9)) * 13
    this.lens = this.fresh ? fov : damp(this.lens, fov, 3, dt)
    const e = this.blend * this.blend * (3 - 2 * this.blend)
    this.cam.fov = this.hold?.fov ? mix(this.lens, this.hold.fov * (portrait ? 1.7 : 1), e) : this.lens
    this.cam.aspect = aspect
    this.cam.updateProjectionMatrix()
    this.fresh = false
  }

  /** March out from the player until something solid is in the way. */
  private sweep(from: THREE.Vector3, dir: THREE.Vector3, max: number) {
    for (let d = 0.5; d < max; d += 0.16) {
      const x = from.x + dir.x * d
      const y = from.y + dir.y * d
      const z = from.z + dir.z * d
      for (const c of this.colliders) {
        if (y > c.h || c.h < 1.6) continue
        const dx = x - c.x
        const dz = z - c.z
        if (c.t === 'circle') {
          // Posts are thinner than they are annoying; let the view pass them.
          if (c.r > 0.7 && dx * dx + dz * dz < (c.r + 0.25) ** 2) return Math.max(0.7, d - 0.3)
        } else {
          const cs = Math.cos(c.rot)
          const sn = Math.sin(c.rot)
          if (Math.abs(dx * cs - dz * sn) < c.hw + 0.25 && Math.abs(dx * sn + dz * cs) < c.hd + 0.25) return Math.max(0.7, d - 0.3)
        }
      }
    }
    return max
  }
}
