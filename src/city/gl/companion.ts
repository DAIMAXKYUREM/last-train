import * as THREE from 'three'
import { Batch } from './batch'
import type { Mats } from './pbr'
import type { Player } from './player'
import { damp, glow, wrapAngle } from './shared'

/** The guide: a palm-sized drone that keeps to your shoulder and answers questions. */
export class Companion {
  readonly group = new THREE.Group()
  private body = new THREE.Group()
  private halo: THREE.Object3D
  private iris: THREE.Mesh
  private pos = new THREE.Vector3(0, 2, 0)
  private yaw = 0
  talking = false

  constructor(mats: Mats) {
    const b = new Batch()
    b.add('ceramic', new THREE.SphereGeometry(0.15, 64, 48))
    b.add('stone', new THREE.SphereGeometry(0.128, 48, 32), { at: [0, 0, 0.042] })
    b.torus('metal', 0.112, 0.012, [0, 0, 0.108], { rot: [0, 0, 0], seg: 64 })
    for (const s of [-1, 1]) {
      b.box('ceramic', [0.02, 0.13, 0.17], [s * 0.185, 0, -0.02], { r: 0.009 })
      b.box('neon', [0.006, 0.09, 0.012], [s * 0.198, 0, 0.055], { color: glow('#7fe7ff', 5) })
      b.cyl('metal', 0.012, 0.012, 0.07, [s * 0.16, 0, -0.02], { rot: [0, 0, Math.PI / 2], seg: 12 })
    }
    this.body.add(b.build(mats))
    this.iris = new THREE.Mesh(new THREE.RingGeometry(0.022, 0.058, 48), new THREE.MeshBasicMaterial({ color: glow('#7fe7ff', 6) }))
    this.iris.position.z = 0.172
    this.body.add(this.iris)
    const h = new Batch()
    h.torus('metal', 0.235, 0.006, [0, 0, 0], { seg: 96 })
    h.add('neon', new THREE.SphereGeometry(0.013, 12, 8), { at: [0.235, 0, 0], color: glow('#ffb35c', 9) })
    this.halo = h.build(mats)
    this.body.add(this.halo)
    this.group.add(this.body)
  }

  reset(p: Player) {
    this.pos.set(p.pos.x + 0.8, p.pos.y + 1.7, p.pos.z)
  }

  update(t: number, dt: number, p: Player, cam: THREE.Camera) {
    // Beside the shoulder, never between you and what you are looking at.
    const a = p.yaw + (this.talking ? 0.6 : -1.8)
    const d = this.talking ? 1 : 0.95
    const tx = p.pos.x + Math.sin(a) * d
    const tz = p.pos.z + Math.cos(a) * d
    const k = 3.2 + p.speed * 0.8
    this.pos.x = damp(this.pos.x, tx, k, dt)
    this.pos.z = damp(this.pos.z, tz, k, dt)
    // Turn quickly and the straight line to the other shoulder runs through your chest. Go round.
    const ox = this.pos.x - p.pos.x
    const oz = this.pos.z - p.pos.z
    const od = Math.hypot(ox, oz)
    if (od < 0.72) {
      const b = od > 1e-3 ? Math.atan2(ox, oz) : a
      this.pos.x = p.pos.x + Math.sin(b) * 0.72
      this.pos.z = p.pos.z + Math.cos(b) * 0.72
    }
    this.pos.y = damp(this.pos.y, p.pos.y + (this.talking ? 1.5 : 1.72) + (p.speed > 8 ? 0.35 : 0), 4, dt)
    this.group.position.set(this.pos.x, this.pos.y + Math.sin(t * 1.9) * 0.045, this.pos.z)
    const want = this.talking ? Math.atan2(cam.position.x - this.pos.x, cam.position.z - this.pos.z) : p.yaw + Math.sin(t * 0.6) * 0.5
    this.yaw += wrapAngle(want - this.yaw) * (1 - Math.exp(-5 * dt))
    this.body.rotation.set(Math.sin(t * 1.1) * 0.07, this.yaw, Math.sin(t * 1.3) * 0.06)
    this.halo.rotation.set(0.35 + Math.sin(t) * 0.1, t * 1.6, 0)
    const pulse = this.talking ? 1 + 0.16 * Math.sin(t * 13) * Math.sin(t * 3.1) : 1
    this.iris.scale.setScalar(pulse * (Math.sin(t * 0.83) > 0.992 ? 0.2 : 1))
  }
}
