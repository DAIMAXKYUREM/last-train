import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BOUND } from '../places'
import { unpack } from './batch'
import { CEILING, fence, nearestOpen, skyFloor } from './flight'
import type { Collider, Zone } from './kit'
import { patchPBR } from './pbr'
import { damp, glow, MIRRORED, SEEN, U, wrapAngle } from './shared'
import { simplify, type View } from './scatter'
import { shadowOnly, unseen } from './still'

/**
 * Cars you can get into.
 *
 * The body is merged by material and the four wheels kept apart, so they roll
 * and steer. The handling is a small slip model: velocity is split into along
 * and across the car, the tyres bleed off the sideways part, and the handbrake
 * is simply worse tyres. Everything else you see (roll, dive, spray) follows
 * from those two numbers.
 */

const TOP = 23
const REVERSE = 7
const RADIUS = 0.385
const BASE = 2.8

type Part = { geo: THREE.BufferGeometry; mat: THREE.MeshPhysicalMaterial }
type WheelParts = { at: THREE.Vector3; front: boolean; spin: Part[]; still: Part[] }

export type Kit = {
  body: Part[]
  wheels: WheelParts[]
  /** How much higher the driver sits than in the model. */
  seat?: number
  /** Height of the roof, for anything that might go over or be hidden by it. */
  tall?: number
  /** Few enough triangles to be drawn whole at any distance. */
  simple?: boolean
  /** What the prompt says beside it. */
  label?: string
}

/** Sort the model into a body and four wheels, once, for every car to share. */
export function readCar(gltf: GLTF): Kit {
  gltf.scene.updateMatrixWorld(true)
  const mats = new Map<THREE.Material, THREE.MeshPhysicalMaterial>()
  const material = (src: THREE.Material) => {
    const had = mats.get(src)
    if (had) return had
    const base = src as THREE.MeshPhysicalMaterial
    const c = new THREE.MeshPhysicalMaterial({
      name: base.name,
      color: base.color,
      map: base.map,
      normalMap: base.normalMap,
      roughnessMap: base.roughnessMap,
      metalnessMap: base.metalnessMap,
      roughness: base.roughness,
      metalness: base.metalness,
      clearcoat: 0.0001,
      emissive: base.emissive,
      emissiveMap: base.emissiveMap,
    })
    // Real transmission would re-render the whole city once a frame for a windscreen.
    if (/glass/i.test(c.name)) Object.assign(c, { transparent: true, opacity: 0.26, roughness: 0.14, color: new THREE.Color('#0b1016') })
    if (/paint/i.test(c.name)) {
      c.clearcoat = 1
      c.clearcoatRoughness = 0.13 // a mirror finish turns every lamp into a ball of light
      c.normalScale.setScalar(0.16) // flakes you notice up close, not glitter
    }
    if (/paint 1/i.test(c.name)) c.color.set('#aeb6c2')
    if (/headlight/i.test(c.name)) c.emissive = glow('#dfeaff', 4)
    if (/signal/i.test(c.name)) c.emissive = glow('#ff8a3c', 1.2)
    if (/brakelight/i.test(c.name)) c.emissive = glow('#ff2a1a', 2.4)
    patchPBR(c, 'std')
    mats.set(src, c)
    return c
  }

  const body = new Map<THREE.Material, THREE.BufferGeometry[]>()
  const wheels = new Map<THREE.Object3D, { spin: Map<THREE.Material, THREE.BufferGeometry[]>; still: Map<THREE.Material, THREE.BufferGeometry[]> }>()
  const add = (to: Map<THREE.Material, THREE.BufferGeometry[]>, m: THREE.Material, g: THREE.BufferGeometry) => to.set(m, [...(to.get(m) ?? []), g])
  gltf.scene.traverse((o) => {
    const m = o as THREE.Mesh
    if (!m.isMesh) return
    let wheel: THREE.Object3D | null = null
    let path = ''
    for (let p: THREE.Object3D | null = m; p; p = p.parent) {
      path += ` ${p.name}`
      if (/^Wheel(Front|Rear)[LR]$/.test(p.name)) wheel = p
    }
    if (/licen|engine|floormat|pedal/i.test(path)) return
    const g = unpack(m.geometry)
    // The model was posed with its front wheels turned; undo that with the hub's own frame.
    g.applyMatrix4(wheel ? wheel.matrixWorld.clone().invert().multiply(m.matrixWorld) : m.matrixWorld)
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
    if (!g.index) g.setIndex([...Array(g.attributes.position.count).keys()])
    const mat = m.material as THREE.Material
    if (!wheel) return add(body, mat, g)
    if (!wheels.has(wheel)) wheels.set(wheel, { spin: new Map(), still: new Map() })
    add(/BrakePad/.test(path) ? wheels.get(wheel)!.still : wheels.get(wheel)!.spin, mat, g)
  })
  const join = (from: Map<THREE.Material, THREE.BufferGeometry[]>): Part[] =>
    [...from].flatMap(([src, geos]) => {
      const geo = mergeGeometries(geos)
      return geo ? [{ geo, mat: material(src) }] : []
    })
  return {
    body: join(body),
    wheels: [...wheels].map(([node, w]) => ({ at: node.getWorldPosition(new THREE.Vector3()), front: /Front/.test(node.name), spin: join(w.spin), still: join(w.still) })),
  }
}

/** Water thrown up by the tyres. Positions are worked out on the GPU from a birth time. */
export class Spray {
  readonly points: THREE.Points
  private n: number
  private next = 0
  private at: THREE.BufferAttribute
  private vel: THREE.BufferAttribute

  constructor(n: number) {
    this.n = n
    const g = new THREE.BufferGeometry()
    this.at = new THREE.BufferAttribute(new Float32Array(n * 4).fill(-99), 4).setUsage(THREE.DynamicDrawUsage)
    this.vel = new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3))
    g.setAttribute('aAt', this.at)
    g.setAttribute('aVel', this.vel)
    const m = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime, uPx: { value: 1 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aAt; attribute vec3 aVel; uniform float uTime, uPx; varying float vA;
        void main() {
          float t = uTime - aAt.w; float k = clamp(t / 0.75, 0.0, 1.0);
          vec3 p = aAt.xyz + aVel * t * (1.0 - 0.35 * k); p.y = max(0.02, p.y - 3.4 * t * t);
          vec4 v = viewMatrix * vec4(p, 1.0);
          vA = (t < 0.75 ? 1.0 : 0.0) * (1.0 - k) * smoothstep(0.0, 0.08, t);
          gl_Position = projectionMatrix * v;
          gl_PointSize = vA > 0.0 ? uPx * (70.0 + 420.0 * k) / max(1.0, -v.z) : 0.0;
        }`,
      fragmentShader: /* glsl */ `
        varying float vA;
        void main() { float d = length(gl_PointCoord - 0.5) * 2.0; gl_FragColor = vec4(vec3(0.42, 0.46, 0.56), smoothstep(1.0, 0.0, d) * vA * 0.13); }`,
    })
    this.points = new THREE.Points(g, m)
    this.points.frustumCulled = false
  }

  emit(x: number, y: number, z: number, vx: number, vy: number, vz: number) {
    const i = this.next
    this.next = (i + 1) % this.n
    this.at.setXYZW(i, x, y, z, U.uTime.value)
    this.vel.setXYZ(i, vx, vy, vz)
    this.at.needsUpdate = this.vel.needsUpdate = true
  }
}

/** The car in three surfaces, wheels and all, and again as one for its shadow. */
function silhouettes(kit: Kit) {
  const bins: Record<'paint' | 'trim' | 'lamps', THREE.BufferGeometry[]> = { paint: [], trim: [], lamps: [] }
  const every: THREE.BufferGeometry[] = []
  const put = (p: Part, at?: THREE.Vector3) => {
    if (/brakelight/i.test(p.mat.name)) return
    const g = new THREE.BufferGeometry()
    for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, p.geo.attributes[k].clone())
    g.setIndex(p.geo.index!.clone())
    if (at) g.translate(at.x, at.y, at.z)
    const painted = p.geo.attributes.color
    // The model's rims glow a little, which from across the street would turn into four white discs.
    const lit = 'isMeshBasicMaterial' in p.mat || (!at && p.mat.emissive.r + p.mat.emissive.g + p.mat.emissive.b > 1)
    if (painted && p.mat.vertexColors) g.setAttribute('color', painted.clone())
    else {
      const c = lit ? p.mat.emissive : p.mat.color.clone().multiplyScalar(p.mat.map ? 0.5 : 1)
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).map((_, i) => [c.r, c.g, c.b][i % 3]), 3))
    }
    bins[lit ? 'lamps' : /paint 1/i.test(p.mat.name) ? 'paint' : 'trim'].push(g)
    // A drawn car is lined on the inside. The lining would only shade the paint just outside it.
    if (!p.mat.transparent && (at || p.mat.name !== 'Soft')) every.push(g)
  }
  kit.body.forEach((p) => put(p))
  kit.wheels.forEach((w) => [...w.spin, ...w.still].forEach((p) => put(p, w.at)))
  const join = (l: THREE.BufferGeometry[], keep: number, error: number) => {
    const g = l.length ? mergeGeometries(l) : null
    return g && (kit.simple ? g : simplify(g, keep, error))
  }
  return { paint: join(bins.paint, 0.14, 0.02), trim: join(bins.trim, 0.12, 0.03), lamps: join(bins.lamps, 0.3, 0.02), all: join(every, 0.1, 0.02)! }
}

type Hub = { turn: THREE.Object3D; spin: THREE.Object3D }
type Row = { body: THREE.Object3D; hubs: Hub[] }
/** Where a part gets its matrix from: the body, or a hub's spinning or steering half. */
type Slot = { mesh: THREE.InstancedMesh; from: (r: Row) => THREE.Matrix4; paint: THREE.Color[] | null }

/**
 * Draws every car at once: one instanced mesh per part and material, whatever
 * the number of cars, in two levels of detail and only for cars in view. Tail
 * lights are the exception, since each car brakes for itself.
 *
 * Up close a car is thirty-odd materials. From across the street it is three
 * (paint, trim, lamps), and to the sun it is one.
 */
export class Fleet {
  readonly group = new THREE.Group()
  private levels: Slot[][]
  private rows: Row[] = []
  private level: number[] = []
  private shade: THREE.InstancedMesh
  readonly tails: THREE.Mesh[] = []

  constructor(
    kit: Kit,
    paints: (string | undefined)[],
    /** Metres at which the plain version takes over. */
    private reach = 21,
  ) {
    const n = paints.length
    const slot = (p: Part, from: Slot['from'], paint: Slot['paint'] = null, far = false): Slot => {
        const m = new THREE.InstancedMesh(p.geo, p.mat, n)
        m.receiveShadow = true
        m.frustumCulled = false
        m.visible = !far
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        if (paint) paint.forEach((c, i) => m.setColorAt(i, c))
        this.group.add(m)
        return { mesh: m, from, paint }
    }
    const whole: Slot['from'] = (r) => r.body.matrixWorld
    const near = () => [
        ...kit.body.filter((p) => !/brakelight/i.test(p.mat.name)).map((p) => slot(p, (r) => r.body.matrixWorld, /paint 1/i.test(p.mat.name) ? colors : null)),
        ...kit.wheels.flatMap((w, k) => [...w.spin.map((p) => slot(p, (r) => r.hubs[k].spin.matrixWorld)), ...w.still.map((p) => slot(p, (r) => r.hubs[k].turn.matrixWorld))]),
    ]
    // The colour moves from the material to the instance.
    const lacquer = kit.body.find((p) => /paint 1/i.test(p.mat.name))?.mat
    const base = lacquer?.color.clone() ?? new THREE.Color('#ffffff')
    lacquer?.color.set('#ffffff')
    const colors = paints.map((c) => (c ? new THREE.Color(c) : base))
    const { paint, trim, lamps, all } = silhouettes(kit)
    const plain = patchPBR(new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.32 }), 'std')
    this.levels = [
      near(),
      [...(lacquer && paint ? [slot({ geo: paint, mat: lacquer }, whole, colors, true)] : []), ...(trim ? [slot({ geo: trim, mat: plain as THREE.MeshPhysicalMaterial }, whole, null, true)] : []), ...(lamps ? [slot({ geo: lamps, mat: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }) as unknown as THREE.MeshPhysicalMaterial }, whole, null, true)] : [])],
    ]
    // A reflection never shows more than the plain version, however close the car is.
    this.levels.forEach((l) => l.forEach((s) => s.mesh.layers.set(SEEN)))
    this.levels.push(this.levels[1].map((s) => slot({ geo: s.mesh.geometry, mat: s.mesh.material as Part['mat'] }, whole, s.paint)))
    this.levels[2].forEach((s) => s.mesh.layers.set(MIRRORED))
    this.shade = shadowOnly(new THREE.InstancedMesh(all, unseen(), n))
    this.shade.frustumCulled = false
    this.group.add(this.shade)
    const tail = kit.body.find((p) => /brakelight/i.test(p.mat.name))
    if (tail)
      for (let i = 0; i < n; i++) {
        const mat = tail.mat.clone()
        patchPBR(mat, 'std')
        const m = new THREE.Mesh(tail.geo, mat)
        m.matrixAutoUpdate = false
        this.tails.push(m)
        this.group.add(m)
      }
  }

  write(i: number, root: THREE.Object3D, body: THREE.Object3D, hubs: Hub[]) {
    root.updateMatrixWorld(true)
    this.rows[i] ??= { body, hubs }
    if (this.tails[i]) {
      this.tails[i].matrix.copy(body.matrixWorld)
      this.tails[i].matrixWorldNeedsUpdate = true
    }
  }

  /** Pack the cars worth drawing. With no view, that is all of them. */
  commit(view: View | null) {
    this.rows.forEach((r, i) => {
      const e = r.body.matrixWorld.elements
      const d = view ? Math.hypot(e[12] - view.at.x, e[14] - view.at.z) : 0
      this.level[i] = view && !view.sees(e[12], e[13] + 0.7, e[14], 4.2) ? -1 : d > (this.level[i] === 1 ? this.reach - 2 : this.reach) ? 1 : 0
      if (this.tails[i]) this.tails[i].visible = this.level[i] >= 0
    })
    let k = 0
    this.rows.forEach((r, i) => {
      if (this.level[i] >= 0) this.shade.setMatrixAt(k++, r.body.matrixWorld)
    })
    this.shade.count = k
    this.shade.visible = k > 0
    this.shade.instanceMatrix.needsUpdate = k > 0
    this.levels.forEach((slots, l) => {
      for (const { mesh, from, paint } of slots) {
        let k = 0
        this.rows.forEach((r, i) => {
          if (l === 2 ? this.level[i] < 0 : this.level[i] !== l) return
          if (paint) mesh.setColorAt(k, paint[i])
          mesh.setMatrixAt(k++, from(r))
        })
        mesh.count = k
        mesh.visible = k > 0
        if (!k) continue
        mesh.instanceMatrix.needsUpdate = true
        if (paint) mesh.instanceColor!.needsUpdate = true
      }
    })
  }

  /** What the reflection and the main view can both do without. */
  get noMirror(): THREE.Object3D[] {
    return [this.shade]
  }

  get drawn() {
    return this.level.slice()
  }
}

/** Across, along, radius. */
const BODY = [[0, 1.45, 1], [0, 0.2, 1], [0, -1.05, 1], [0.7, 1.95, 0.4], [-0.7, 1.95, 0.4], [0.7, -1.5, 0.4], [-0.7, -1.5, 0.4]]

export type Drive = { x: number; y: number; brake: boolean; /** In the air: up is 1, down is -1. */ climb?: number }

export class Car {
  private home: { x: number; z: number; yaw: number }
  readonly group = new THREE.Group()
  /** Rolls and dives on its springs; the driver sits in here. */
  readonly body = new THREE.Group()
  readonly pos = new THREE.Vector3()
  readonly vel = new THREE.Vector3()
  yaw: number
  /** Forward speed, metres a second. Negative in reverse. */
  speed = 0
  steer = 0
  slip = 0
  readonly zone: Zone
  readonly collider: Extract<Collider, { t: 'box' }>
  readonly seat: number
  readonly tall: number
  private hubs: { turn: THREE.Group; spin: THREE.Group; front: boolean; at: THREE.Vector3 }[] = []
  private roll = 0
  private pitch = 0
  private tilt = 0
  private angle = 0
  private wet = 0
  private tail: THREE.MeshPhysicalMaterial | null = null
  /** On the road, rising to flying height, flying, or coming down to a clear bit of road. */
  mode: 'road' | 'up' | 'air' | 'down' = 'road'
  /** 0 with the wheels on the road, 1 with them folded flat for flying. */
  lift = 0
  private climb = 0
  private spin = 0
  private t = 0
  private pad: { x: number; z: number } | null = null
  private tries = 0
  /** Set when a takeoff was called off because something stood in the way. */
  balked = false
  /** Hardest knock this frame, for the camera and the sound, and where it landed. */
  bump = 0
  readonly hit = new THREE.Vector3()

  constructor(
    kit: Kit,
    private fleet: Fleet,
    readonly id: number,
    /** Its place in the fleet, which holds only cars of the same make. */
    private row: number,
    x: number,
    z: number,
    yaw: number,
    private colliders: Collider[],
    private floor: (x: number, z: number) => number,
  ) {
    this.home = { x, z, yaw }
    this.pos.set(x, 0, z)
    this.yaw = yaw
    this.tail = (fleet.tails[row]?.material as THREE.MeshPhysicalMaterial) ?? null
    this.group.add(this.body)
    for (const w of kit.wheels) {
      const turn = new THREE.Group()
      const spin = new THREE.Group()
      turn.add(spin)
      turn.position.copy(w.at)
      this.group.add(turn)
      this.hubs.push({ turn, spin, front: w.front, at: w.at })
    }
    this.zone = { id: `car-${id}`, x, z, r: 2.9, label: kit.label ?? 'Drive', kind: 'car', target: String(id) }
    this.collider = { t: 'box', x, z, hw: 1.08, hd: 2.15, rot: yaw, h: kit.tall ?? 1.3 }
    this.tall = this.collider.h
    this.seat = kit.seat ?? 0
    this.sync()
  }

  /** Back to where the city keeps it. */
  park() {
    this.pos.set(this.home.x, 0, this.home.z)
    this.yaw = this.home.yaw
    this.settle()
    this.sync()
  }

  private settle() {
    this.mode = 'road'
    this.vel.set(0, 0, 0)
    this.speed = this.slip = this.lift = this.climb = this.spin = this.roll = this.pitch = 0
  }

  /** Up, sliding across first to the nearest gap between the lamps and lanterns. Says whether there is one. */
  takeOff() {
    if (this.mode !== 'road') return true
    // Where it will have stopped by, not where it is now.
    this.pad = nearestOpen(this.pos.x + this.vel.x / 5, this.pos.z + this.vel.z / 5, this.colliders, this.collider, 13)
    if (!this.pad) return false
    this.mode = 'up'
    this.tries = 0
    return true
  }

  /** Straight up from the nearest place that has room. */
  launch() {
    const p = nearestOpen(this.pos.x, this.pos.z, this.colliders, this.collider)
    this.pos.set(p.x, 0, p.z)
    this.sync()
    this.pad = p
    this.mode = 'up'
    this.tries = 0
  }

  /** Down to the nearest piece of ground with room for a car. */
  land() {
    if (this.mode !== 'up' && this.mode !== 'air') return
    this.pad = nearestOpen(this.pos.x + this.vel.x * 0.5, this.pos.z + this.vel.z * 0.5, this.colliders, this.collider)
    this.mode = 'down'
  }

  /** On the ground at once, for when you leave by some other way than landing. */
  drop() {
    if (this.mode === 'road') return
    const p = nearestOpen(this.pos.x, this.pos.z, this.colliders, this.collider)
    this.pos.set(p.x, 0, p.z)
    this.settle()
    this.sync()
  }

  /** The tour's hands on the wheel. */
  guide(dt: number, p: THREE.Vector3, yaw: number, v: number) {
    const turn = wrapAngle(yaw - this.yaw) * (1 - Math.exp(-5 * dt))
    this.yaw = wrapAngle(this.yaw + turn)
    this.spin = damp(this.spin, turn / Math.max(dt, 1e-3), 4, dt)
    this.climb = THREE.MathUtils.clamp((p.y - this.pos.y) / Math.max(dt, 1e-3), -12, 12)
    this.pos.copy(p)
    this.mode = 'air'
    this.vel.set(Math.sin(this.yaw) * v, 0, Math.cos(this.yaw) * v)
    this.attitude(dt, 0)
  }

  private fly(dt: number, input: Drive | null) {
    const v = this.vel
    const p = this.pos
    let turn = 0
    let rise = 0
    let wx = 0
    let wz = 0
    let hold = 1.5
    let low = -1e3
    if (this.mode === 'air') {
      const y = input?.y ?? 0
      const go = y > 0 ? y * 27 : y * 9
      wx = Math.sin(this.yaw) * go
      wz = Math.cos(this.yaw) * go
      turn = -(input?.x ?? 0) * 1.45
      rise = (input?.climb ?? 0) * 10
      if (p.y > CEILING) rise = Math.min(rise, 0)
      low = skyFloor(p.x, p.z)
    } else if (this.mode === 'up') {
      hold = 5
      rise = 9
      const dx = (this.pad?.x ?? p.x) - p.x
      const dz = (this.pad?.z ?? p.z) - p.z
      const d = Math.hypot(dx, dz)
      if (d > 0.35 && p.y < 2) {
        // Just off the ground, sideways, until the sky above is clear.
        const go = Math.min(6.5, 0.6 + d * 2)
        wx = (dx / d) * go
        wz = (dz / d) * go
        rise = (this.floor(p.x, p.z) + 0.75 - p.y) * 4
        this.tries += dt
        // Something is in the way. Set it back down where it is.
        if (this.tries > 5) {
          this.balked = true
          this.settle()
          this.sync()
          return
        }
      }
      if (p.y >= skyFloor(p.x, p.z) - 0.2) this.mode = 'air'
    } else if (this.pad) {
      const dx = this.pad.x - p.x
      const dz = this.pad.z - p.z
      const d = Math.hypot(dx, dz)
      hold = 4
      if (d > 0.5) {
        const go = Math.min(18, d * 1.5)
        wx = (dx / d) * go
        wz = (dz / d) * go
        if (d > 5) turn = THREE.MathUtils.clamp(wrapAngle(Math.atan2(dx, dz) - this.yaw) * 2, -1.6, 1.6)
        // Not below the rooftops until it is over the spot.
        if (d > 1.2) low = skyFloor(p.x, p.z)
        else rise = -2
      } else {
        p.x = damp(p.x, this.pad.x, 5, dt)
        p.z = damp(p.z, this.pad.z, 5, dt)
        rise = -Math.min(10, Math.max(1.3, (p.y - this.floor(p.x, p.z)) * 1.1))
      }
    }
    const before = v.x * Math.sin(this.yaw) + v.z * Math.cos(this.yaw)
    this.spin = damp(this.spin, turn, 4.5, dt)
    this.yaw = wrapAngle(this.yaw + this.spin * dt)
    v.x = damp(v.x, wx, hold, dt)
    v.z = damp(v.z, wz, hold, dt)
    p.x += v.x * dt
    p.z += v.z * dt
    if (this.mode === 'up' && p.y < 7) this.collide()
    fence(p, v)
    if (low > 0) {
      // Look a moment ahead, so it starts to climb before it has to.
      const ahead = Math.max(low, skyFloor(p.x + v.x * 0.45, p.z + v.z * 0.45))
      if (p.y < ahead) rise = Math.max(rise, (ahead - p.y) * 5)
    }
    this.climb = damp(this.climb, rise, 6, dt)
    p.y += this.climb * dt
    if (low > 0) {
      // The skirt leaves room to spare; this is the edge of it.
      const hard = skyFloor(p.x, p.z) - 1.3
      if (p.y < hard) {
        p.y = hard
        this.climb = Math.max(0, this.climb)
      }
    }
    if (this.mode === 'down' && p.y <= this.floor(p.x, p.z) + 0.02) {
      this.bump = 1.6
      this.hit.copy(p)
      this.settle()
      this.sync()
      return
    }
    this.attitude(dt, (v.x * Math.sin(this.yaw) + v.z * Math.cos(this.yaw) - before) / Math.max(dt, 1e-3))
  }

  /** Lean into the turn, nose down to go, and fold or unfold the wheels. */
  private attitude(dt: number, g: number) {
    this.t += dt
    this.speed = this.vel.x * Math.sin(this.yaw) + this.vel.z * Math.cos(this.yaw)
    this.slip = 0
    this.roll = damp(this.roll, THREE.MathUtils.clamp(-this.spin * (0.12 + Math.abs(this.speed) * 0.012), -0.6, 0.6), 4, dt)
    this.pitch = damp(this.pitch, THREE.MathUtils.clamp(g * 0.011 - this.climb * 0.022, -0.3, 0.3), 3.5, dt)
    this.lift = damp(this.lift, this.mode === 'down' && this.pos.y < 5 ? 0 : 1, 4.5, dt)
    this.steer = damp(this.steer, 0, 6, dt)
    if (this.tail) this.tail.emissiveIntensity = damp(this.tail.emissiveIntensity, 1.6, 6, dt)
    this.sync(dt)
  }

  /** Where the driver steps out: the left if it is clear, then the right, then either end. Never inside a wall, or beyond one. */
  door(): { x: number; z: number } {
    const c = Math.cos(this.yaw)
    const s = Math.sin(this.yaw)
    const at = (lx: number, lz: number) => ({ x: this.pos.x + c * lx + s * lz, z: this.pos.z - s * lx + c * lz })
    const blocked = (p: { x: number; z: number }) => {
      if (Math.hypot(p.x, p.z) > BOUND - 1) return true
      return this.colliders.some((c) => {
        if (c === this.collider) return false
        const dx = p.x - c.x
        const dz = p.z - c.z
        if (c.t === 'circle') return Math.hypot(dx, dz) < c.r + 0.4
        const cs = Math.cos(c.rot)
        const sn = Math.sin(c.rot)
        return Math.abs(dx * cs - dz * sn) < c.hw + 0.4 && Math.abs(dx * sn + dz * cs) < c.hd + 0.4
      })
    }
    const tries = [[1.75, 0], [-1.75, 0], [1.75, -1.4], [-1.75, -1.4], [1.75, 1.6], [-1.75, 1.6], [0, -2.7], [0, 3.2]].map(([x, z]) => at(x, z))
    return tries.find((p) => !blocked(p)) ?? tries[6]
  }

  update(dt: number, input: Drive | null, spray: Spray) {
    this.bump = 0
    if (this.mode !== 'road') return this.fly(dt, input)
    const moving = Math.abs(this.speed) > 0.02 || Math.abs(this.slip) > 0.02
    if (!input && !moving) {
      if (this.tail) this.tail.emissiveIntensity = damp(this.tail.emissiveIntensity, 0.25, 4, dt)
      return
    }
    const y = input?.y ?? 0
    const hand = input ? input.brake : true
    const before = this.speed
    let f = this.speed
    let braking = hand
    if (y > 0.05) f += f < -0.3 ? 17 * dt : 9.5 * y * Math.max(0, 1 - f / TOP) * dt
    else if (y < -0.05) {
      if (f > 0.4) {
        f = Math.max(0, f + 19 * y * dt)
        braking = true
      } else f = Math.max(-REVERSE, f + 6.5 * y * dt)
    } else f -= Math.sign(f) * Math.min(Math.abs(f), (1.6 + Math.abs(f) * 0.16) * dt)
    if (hand) f -= Math.sign(f) * Math.min(Math.abs(f), (input ? 6 : 14) * dt)

    // Less lock the faster you go, as your hands would do on their own.
    const lock = 0.58 / (1 + Math.pow(Math.abs(f) / 10.5, 1.7))
    this.steer = damp(this.steer, -(input?.x ?? 0) * lock, 7, dt)
    const most = (hand ? 21 : 13.5) / Math.max(2.5, Math.abs(f))
    const rate = THREE.MathUtils.clamp((f * Math.tan(this.steer)) / BASE, -most, most) * (hand && f > 5 ? 1.35 : 1)
    this.yaw = wrapAngle(this.yaw + rate * dt)

    // Turning the car leaves its momentum pointing the old way; the tyres catch up.
    const a = rate * dt
    const along = f * Math.cos(a) - this.slip * Math.sin(a)
    const across = f * Math.sin(-a) + this.slip * Math.cos(a)
    f = along
    this.slip = across * Math.exp(-(hand ? 1.9 : 7.5) * dt)
    this.speed = Math.abs(f) < 0.02 && Math.abs(y) < 0.05 ? 0 : f
    if (Math.abs(this.slip) < 0.02) this.slip = 0

    const fx = Math.sin(this.yaw)
    const fz = Math.cos(this.yaw)
    this.vel.set(fx * this.speed + fz * this.slip, 0, fz * this.speed - fx * this.slip)
    const steps = Math.max(1, Math.ceil((this.vel.length() * dt) / 0.25))
    for (let i = 0; i < steps; i++) {
      this.pos.x += (this.vel.x * dt) / steps
      this.pos.z += (this.vel.z * dt) / steps
      this.collide()
    }

    // Springs: lean out of the corner, dive under braking, squat on the throttle.
    const g = (this.speed - before) / Math.max(dt, 1e-3)
    this.roll = damp(this.roll, THREE.MathUtils.clamp(rate * this.speed * 0.0042, -0.055, 0.055), 6, dt)
    this.pitch = damp(this.pitch, THREE.MathUtils.clamp(-g * 0.0022, -0.028, 0.04), 6, dt)
    this.angle += (this.speed / RADIUS) * dt
    if (this.tail) this.tail.emissiveIntensity = damp(this.tail.emissiveIntensity, braking ? 2.6 : 1, 20, dt)
    this.throwWater(dt, spray)
    this.sync(dt)
  }

  private throwWater(dt: number, spray: Spray) {
    const v = this.vel.length()
    this.wet += dt * Math.max(0, v - 3) * (5 + Math.min(6, Math.abs(this.slip)) * 2)
    while (this.wet > 1) {
      this.wet--
      const h = this.hubs[Math.floor(Math.random() * this.hubs.length)]
      const c = Math.cos(this.yaw)
      const s = Math.sin(this.yaw)
      const lz = h.at.z - 0.36
      const out = Math.sign(h.at.x)
      const k = 0.25 + Math.random() * 0.35
      spray.emit(
        this.pos.x + h.at.x * c + lz * s,
        this.pos.y + 0.06,
        this.pos.z - h.at.x * s + lz * c,
        this.vel.x * k + c * out * (0.5 + Math.random()) + (Math.random() - 0.5) * 0.6,
        0.8 + Math.random() * 0.11 * v,
        this.vel.z * k - s * out * (0.5 + Math.random()) + (Math.random() - 0.5) * 0.6,
      )
    }
  }

  /** The car as a set of discs, three down the middle and one in each corner, against everything solid. */
  private collide() {
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    // Hovering, its roof is at a height where things lean out past their own feet.
    const spare = this.mode === 'up' ? 0.25 : 0
    for (const [lx, lz, r] of BODY) {
      const R = r + spare
      const x = this.pos.x + c * lx + s * lz
      const z = this.pos.z - s * lx + c * lz
      const d0 = Math.hypot(x, z)
      if (d0 > BOUND - R) this.push(-x / d0, -z / d0, d0 - (BOUND - R), lz)
      for (const k of this.colliders) {
        if (k === this.collider || k.h < 0) continue
        const dx = x - k.x
        const dz = z - k.z
        if (k.t === 'circle') {
          const d = Math.hypot(dx, dz)
          if (d < k.r + R && d > 1e-4) this.push(dx / d, dz / d, k.r + R - d, lz)
        } else {
          const cs = Math.cos(k.rot)
          const sn = Math.sin(k.rot)
          const lu = dx * cs - dz * sn
          const lw = dx * sn + dz * cs
          // Nearest point on the box, so corners push outwards rather than snagging.
          const qx = THREE.MathUtils.clamp(lu, -k.hw, k.hw)
          const qz = THREE.MathUtils.clamp(lw, -k.hd, k.hd)
          let nx = lu - qx
          let nz = lw - qz
          let depth: number
          const d = Math.hypot(nx, nz)
          if (d > R) continue
          if (d > 1e-4) {
            nx /= d
            nz /= d
            depth = R - d
          } else {
            const ox = k.hw - Math.abs(lu)
            const oz = k.hd - Math.abs(lw)
            nx = ox < oz ? Math.sign(lu) || 1 : 0
            nz = ox < oz ? 0 : Math.sign(lw) || 1
            depth = Math.min(ox, oz) + R
          }
          this.push(nx * cs + nz * sn, -nx * sn + nz * cs, depth, lz)
        }
      }
    }
  }

  private push(nx: number, nz: number, depth: number, lz: number) {
    this.pos.x += nx * depth
    this.pos.z += nz * depth
    const into = this.vel.x * nx + this.vel.z * nz
    if (into >= 0) return
    if (-into > this.bump) {
      this.bump = -into
      this.hit.set(this.pos.x + Math.sin(this.yaw) * lz - nx, this.pos.y + 0.45, this.pos.z + Math.cos(this.yaw) * lz - nz)
    }
    this.vel.x -= nx * into * 1.25
    this.vel.z -= nz * into * 1.25
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    this.speed = (this.vel.x * s + this.vel.z * c) * 0.985
    this.slip = this.vel.x * c - this.vel.z * s
    // A glancing hit on the nose turns the car along the wall.
    this.yaw = wrapAngle(this.yaw + (nx * c - nz * s) * Math.sign(lz) * Math.min(0.05, -into * 0.006))
  }

  private sync(dt = 0) {
    const s = Math.sin(this.yaw)
    const c = Math.cos(this.yaw)
    if (this.mode === 'road') {
      const front = this.floor(this.pos.x + s * 1.5, this.pos.z + c * 1.5)
      const back = this.floor(this.pos.x - s * 1.3, this.pos.z - c * 1.3)
      const y = (front + back) / 2
      const tilt = -Math.atan2(front - back, BASE)
      this.pos.y = dt ? damp(this.pos.y, y, 13, dt) : y
      this.tilt = dt ? damp(this.tilt, tilt, 13, dt) : tilt
    } else this.tilt = damp(this.tilt, 0, 6, dt)
    this.group.position.copy(this.pos)
    if (this.mode === 'air') this.group.position.y += Math.sin(this.t * 1.9) * 0.07
    this.group.rotation.set(this.tilt, this.yaw, 0, 'YXZ')
    this.body.rotation.set(this.pitch, 0, this.roll)
    for (const h of this.hubs) {
      const side = Math.sign(h.at.x)
      h.turn.position.set(h.at.x + side * 0.06 * this.lift, h.at.y - 0.12 * this.lift, h.at.z)
      h.turn.rotation.set(0, h.front ? this.steer : 0, side * -1.45 * this.lift)
      h.spin.rotation.x = this.angle
    }
    this.collider.x = this.pos.x + s * 0.24
    this.collider.z = this.pos.z + c * 0.24
    this.collider.rot = this.yaw
    this.zone.x = this.pos.x
    this.zone.z = this.pos.z
    this.fleet.write(this.row, this.group, this.body, this.hubs)
  }
}
