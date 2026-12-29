import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { VRMLoaderPlugin, VRMUtils, type MToonMaterial, type VRM } from '@pixiv/three-vrm'
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  RenderPass,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
} from 'postprocessing'
import { N8AOPostPass } from 'n8ao'
import { BOUND, PLACES, SPAWN, placeById } from './places'
import { city } from './store'
import { FACTS } from './facts'
import { Rig } from './gl/camera'
import { Crisp, Flags, movers } from './gl/crisp'
import { Boids } from './gl/boids'
import { Car, Fleet, readCar, Spray, type Kit } from './gl/car'
import { Companion } from './gl/companion'
import { Courier } from './gl/courier'
import { cityFile } from './files'
import { Dust, Sparks } from './gl/dust'
import { makeLift } from './gl/flight'
import { buildKit, type Design } from './gl/garage'
import { installFog } from './gl/fog'
import { makeGround, type Ground } from './gl/ground'
import { loadSignFont } from './gl/holo'
import { facing, nameTag, toWorld, type Built, type Zone } from './gl/kit'
import { bakeLights } from './gl/lightmap'
import { buildLandmark, BUILDERS } from './gl/landmarks'
import { makeMats, type Mats, type SurfaceMaps } from './gl/pbr'
import { makeMotes, makeRain } from './gl/particles'
import { Physics } from './gl/physics'
import { Player, type Pad } from './gl/player'
import { damp, glow, SEEN, SUN_DIR, U } from './gl/shared'
import { makeSky } from './gl/sky'
import { Scatter, simplifierReady, View } from './gl/scatter'
import { settle } from './gl/still'
import { beacons, buildExpressway, Trails } from './gl/expressway'
import { dressTowers, Neon } from './gl/neon'
import { buildStreet } from './gl/street'
import { STOPS, Tour } from './gl/tour'
import { makeTowers } from './gl/towers'
import { buildMaglev, buildTraffic } from './gl/traffic'

/**
 * The city: loads it, builds it, and runs the frame.
 *
 * Plain three.js on purpose. React owns the interface over the top and talks to
 * this through store.ts; nothing here re-renders a component per frame.
 */

export type Tier = 'high' | 'medium' | 'low'

type Settings = { /** Megapixels shown at most, and pixels per CSS pixel. */ mp: number; dpr: number; mirror: number; ao: boolean; shadow: number; rain: number; motes: number; detail: number; traffic: number; lamps: number; dust: number; boids: number }

const TIERS: Record<Tier, Settings> = {
  high: { mp: 4.2, dpr: 2, mirror: 0.5, ao: true, shadow: 2048, rain: 5200, motes: 700, detail: 1, traffic: 70, lamps: 2, dust: 80, boids: 56 },
  medium: { mp: 2.1, dpr: 1.5, mirror: 0.3, ao: false, shadow: 1024, rain: 2600, motes: 400, detail: 0.6, traffic: 40, lamps: 1, dust: 52, boids: 26 },
  low: { mp: 1.3, dpr: 2, mirror: 0, ao: false, shadow: 1024, rain: 1400, motes: 200, detail: 0.35, traffic: 26, lamps: 1, dust: 36, boids: 16 },
}

type Rung = { scale: number; half: boolean; ao: boolean; mirror: boolean; limit: number }

/**
 * What to give up when frames run long, least missed first. `limit` is how slow it must be to go there.
 * `scale` is how finely the city is drawn. It is always shown at the full resolution of the screen: see crisp.ts.
 */
const LADDER: Record<Tier, Rung[]> = {
  high: [
    { scale: 1, half: false, ao: true, mirror: true, limit: 0 },
    { scale: 1, half: true, ao: true, mirror: true, limit: 21 },
    { scale: 0.84, half: true, ao: true, mirror: true, limit: 23 },
    { scale: 0.84, half: true, ao: false, mirror: true, limit: 24 },
    { scale: 0.7, half: true, ao: false, mirror: true, limit: 26 },
    { scale: 0.62, half: true, ao: false, mirror: false, limit: 38 },
  ],
  medium: [
    { scale: 1, half: true, ao: false, mirror: true, limit: 0 },
    { scale: 0.84, half: true, ao: false, mirror: true, limit: 19 },
    { scale: 0.74, half: true, ao: false, mirror: true, limit: 21 },
    { scale: 0.66, half: true, ao: false, mirror: true, limit: 25 },
    { scale: 0.6, half: true, ao: false, mirror: false, limit: 38 },
  ],
  low: [
    { scale: 0.8, half: true, ao: false, mirror: false, limit: 0 },
    { scale: 0.66, half: true, ao: false, mirror: false, limit: 21 },
    { scale: 0.54, half: true, ao: false, mirror: false, limit: 27 },
  ],
}
/** Where each starts, so a slow machine does not begin with its worst seconds. */
const START: Record<Tier, number> = { high: 0, medium: 2, low: 1 }

/** Mostly dry. A shower comes over now and then, and the street takes a while to dry. */
const SHOWER = { first: 170, every: 290, lasts: 42 }
export type Weather = 'clear' | 'showers' | 'rain'

const EXPOSURE = 1.38
const PALE = new THREE.Color('#cfd8f2')

/** Where the cars are parked: x, z, heading, paint, and which car. The first is the one the tour takes. */
const LOT: [number, number, number, string?, Design?][] = [
  [13.2, 41, -0.45],
  [-29, -14.4, 2.02, '#8c1f2b'],
  [30.5, 33.5, -2.3, '#1f3d5c'],
  // These two stand either side of the avenue, where you see them as you step off the train.
  [6.9, 43.4, -0.35, '#dd6410', 'cab'],
  [-8.9, 42.2, 0.55, '#d5dae2', 'blade'],
]

const EXIT: Zone = { id: 'car-exit', x: 0, z: 0, r: 0, label: 'Get out', kind: 'car', target: '' }
const LAND: Zone = { ...EXIT, id: 'car-land', label: 'Land' }
const QUALITY = 'city-quality'
const WEATHER = 'city-weather'

/** What this machine can carry: your own choice first, then the GPU's name. */
export function pickTier(phone: boolean): Tier {
  const saved = localStorage.getItem(QUALITY)
  if (saved === 'high' || saved === 'medium' || saved === 'low') return saved
  if (phone) return 'low'
  const gl = document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' })
  if (!gl) return 'low'
  const ext = gl.getExtension('WEBGL_debug_renderer_info')
  const name = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER))
  gl.getExtension('WEBGL_lose_context')?.loseContext()
  if (/swiftshader|llvmpipe|basic render|software/i.test(name)) return 'low'
  if (/intel|iris|uhd graphics|radeon\(tm\) graphics|vega \d|mali|adreno|powervr/i.test(name) && !/arc/i.test(name)) return 'medium'
  return 'high'
}

export type Frame = { x: number; z: number; yaw: number; camYaw: number; speed: number; clock: number; cars: [number, number][]; /** Height of the car, and whether it is flying. */ alt: number; air: boolean; /** How hard it is raining. */ rain: number; hit: number; pulse: boolean; target: [number, number] | null }

/** The space round you that moves as you do, for the smoothing pass: half sizes and centres, in metres. */
const WALK_HALF = new THREE.Vector3(0.55, 1, 0.55)
const BIKE_HALF = new THREE.Vector3(0.62, 1, 1.35)
const WALK_MID = new THREE.Vector3(0, 1.04, 0)
const CAR_HALF = new THREE.Vector3(1.25, 1.1, 2.7)
const CAR_MID = new THREE.Vector3(0, 1.14, 0)

export class City {
  private bodyAt = new THREE.Matrix4()
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(52, 1, 0.12, 900)
  private composer!: EffectComposer
  private crisp!: Crisp
  private ao: N8AOPostPass | null = null
  private mats!: Mats
  private ground!: Ground
  private parts: { b: Built; x: number; z: number }[] = []
  private tags: THREE.Mesh[] = []
  private zones: Zone[] = []
  private player!: Player
  private drone!: Companion
  private rig!: Rig
  private courier!: Courier
  private cars: Car[] = []
  private car: Car | null = null
  private tour: Tour | null = null
  /** The tour is over and the car is coming down; it ends on how to get in touch. */
  private finale = false
  private told = false
  private lift: ReturnType<typeof makeLift> | null = null
  private rise = 0
  /** Counts down from 1 after a cut, while the picture comes back up. */
  private dark = 0
  private spray!: Spray
  private sparks!: Sparks
  private dust: Dust | null = null
  private physics: Physics | null = null
  private boids!: Boids
  private fleets: Fleet[] = []
  private scatter: Scatter[] = []
  private view = new View()
  private wave!: THREE.Mesh
  private waveT = 9
  private hit = 0
  private pulsed = false
  private traffic!: ReturnType<typeof buildTraffic>
  private maglev!: ReturnType<typeof buildMaglev>
  private trails!: Trails
  private key!: THREE.DirectionalLight
  /** Drawn on top of the finished picture. See `Built.over`. */
  private over = new THREE.Scene()
  private pool: { l: THREE.PointLight; at: { p: THREE.Vector3; c: THREE.Color; w: number } | null }[] = []
  /** Headlights of whichever car you are in. */
  private beam = new THREE.SpotLight('#e4ecff', 0, 42, 0.52, 0.85, 1.25)
  private stale = false
  private poolSpots: { p: THREE.Vector3; c: THREE.Color; w: number }[] = []
  private rain!: THREE.Mesh
  private motes!: THREE.Points
  private keys = new Set<string>()
  private stick = { x: 0, y: 0 }
  private jump = false
  private handbrake = false
  private clock = new THREE.Clock()
  private raf = 0
  private dead = false
  private built = false
  private s: Settings
  private dprScale = 1
  /** Smoothed frame time, and how the quality is being held to it. See govern(). */
  private ms = 16
  private rungs: Rung[] = []
  private rung = 0
  private wait = 3000
  private calm = 0
  private patience = 12000
  private before = 0
  private pixelsHelp = true
  /** Reflection and shadows take turns, a frame each, instead of both every frame. */
  private half = false
  private turn = 0
  private detach: (() => void)[] = []
  private intro = 0
  /** The interface subscribes here for things too fast for React. */
  readonly frame = new Set<(f: Frame) => void>()
  private inset = 0
  private insetWant = 0
  /** Freeze the world (tests and screenshots). */
  frozen = false

  constructor(
    private host: HTMLElement,
    private tier: Tier,
  ) {
    this.s = TIERS[tier]
    this.cam.layers.enable(SEEN)
    installFog()
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', stencil: false, depth: false })
    this.renderer.toneMapping = THREE.NoToneMapping
    this.renderer.toneMappingExposure = 1
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    this.renderer.info.autoReset = false
    this.renderer.domElement.setAttribute('aria-hidden', 'true')
    host.appendChild(this.renderer.domElement)
    const lost = (e: Event) => {
      e.preventDefault()
      city.set({ failed: true })
    }
    this.renderer.domElement.addEventListener('webglcontextlost', lost)
    this.detach.push(() => this.renderer.domElement.removeEventListener('webglcontextlost', lost))
    const sky = localStorage.getItem(WEATHER)
    city.set({ quality: tier, weather: sky === 'clear' || sky === 'rain' ? sky : 'showers' })
  }

  /** Milliseconds since construction at each stage, for tuning load time. */
  readonly times: Record<string, number> = {}
  private born = performance.now()

  private mark(k: string) {
    this.times[k] = Math.round(performance.now() - this.born)
  }

  private report(progress: number, step: string) {
    if (!this.dead) city.set({ progress, step })
  }

  async load() {
    const manager = new THREE.LoadingManager()
    manager.onProgress = (_u, done, total) => this.report(0.6 * (done / Math.max(total, 24)), 'Lighting the streets')
    const tl = new THREE.TextureLoader(manager)
    const gl = new GLTFLoader(manager).setMeshoptDecoder(MeshoptDecoder)
    gl.register((p) => new VRMLoaderPlugin(p))
    const max = this.renderer.capabilities.getMaxAnisotropy()
    const tex = async (name: string, color: boolean) => {
      const t = await tl.loadAsync(cityFile(`${name}.webp`))
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
      t.anisotropy = Math.min(max, this.tier === 'low' ? 2 : 8)
      return t
    }
    const surface = async (n: string): Promise<SurfaceMaps> => {
      const [d, nn, arm] = await Promise.all([tex(`${n}_d`, true), tex(`${n}_n`, false), tex(`${n}_arm`, false)])
      return { d, n: nn, arm }
    }
    const model = (n: string) => gl.loadAsync(cityFile(n)).catch(() => null as GLTF | null)
    // Fetched alongside the art; without it you simply cannot knock things over.
    // The window test is for the bundler: it keeps the WebAssembly out of the server build.
    const solver = typeof window === 'undefined' ? null : import('@dimforge/rapier3d').then((m) => m.default).catch(() => null)
    const [asphalt, paving, panel, concrete, sky, signs, tree, fern, car, avatar] = await Promise.all([
      surface('asphalt'),
      surface('paving'),
      surface('panel'),
      surface('concrete'),
      tex('sky', true),
      tex('signs', true),
      model('tree.glb'),
      model('fern.glb'),
      model('car.glb'),
      model('avatar.vrm'),
      loadSignFont(),
    ])
    this.mark('assets')
    if (this.dead) return
    sky.wrapT = THREE.ClampToEdgeWrapping
    sky.generateMipmaps = false
    sky.minFilter = THREE.LinearFilter

    let vrm: VRM | null = null
    if (avatar?.userData.vrm) {
      vrm = avatar.userData.vrm as VRM
      VRMUtils.removeUnnecessaryVertices(avatar.scene)
      VRMUtils.combineSkeletons(avatar.scene)
      // Dark clothes on a dark street: let the neon catch the outline.
      avatar.scene.traverse((o) => {
        const m = (o as THREE.Mesh).material
        for (const k of (Array.isArray(m) ? m : m ? [m] : []) as MToonMaterial[]) {
          if (!k.isMToonMaterial || k.isOutline) continue
          k.parametricRimColorFactor.set('#46597f')
          k.parametricRimFresnelPowerFactor = 4.2
          k.parametricRimLiftFactor = 0.02
          k.rimLightingMixFactor = 0.25
        }
      })
    }
    this.report(0.64, 'Raising the skyline')
    await this.breathe()
    if (this.dead) return
    const rapier = await solver
    await simplifierReady()
    if (this.dead) return
    this.build({ asphalt, paving, panel, concrete }, sky, signs, { tree, fern, car }, vrm, rapier)
    this.mark('build')
    this.report(0.76, 'Hanging the signs')
    await this.breathe()
    if (this.dead) return
    this.setupPost()
    this.resize()
    this.placeholderEnvironment()
    await this.warm()
    this.mark('compile')
    if (this.dead) return
    this.captureEnvironment()
    this.mark('environment')
    if (this.dead) return
    this.report(1, 'Doors opening')
    this.scene.matrixWorldAutoUpdate = false
    this.built = true
    this.listen()
    this.rig.snap()
    this.clock.start()
    this.loop()
    city.set({ phase: 'intro' })
  }

  /** Let the browser paint the progress bar between heavy steps. */
  private breathe() {
    return new Promise<void>((r) => requestAnimationFrame(() => setTimeout(r, 0)))
  }

  private build(tx: Record<'asphalt' | 'paving' | 'panel' | 'concrete', SurfaceMaps>, sky: THREE.Texture, signs: THREE.Texture, models: { tree: GLTF | null; fern: GLTF | null; car: GLTF | null }, vrm: VRM | null, rapier: ConstructorParameters<typeof Physics>[0] | null) {
    const { scene, s } = this
    scene.fog = new THREE.FogExp2('#1a1830', 0.002)
    this.mats = makeMats({ panel: tx.panel, concrete: tx.concrete })
    scene.add(makeSky(sky))
    this.ground = makeGround(this.renderer, { asphalt: tx.asphalt, paving: tx.paving })
    this.ground.setQuality(s.mirror)
    scene.add(this.ground.mesh)
    const towers = makeTowers(this.tier === 'low' ? 0.5 : 1)
    scene.add(towers.mesh)
    const neon = new Neon(signs)

    this.mark('towers')
    for (const id of Object.keys(BUILDERS) as (keyof typeof BUILDERS)[]) {
      const p = placeById(id)!
      const b = buildLandmark(id, { mats: this.mats, detail: s.detail })
      this.parts.push({ b, x: p.x, z: p.z })
      this.mark(id)
    }
    const street = buildStreet(this.mats, models, s.detail, neon, [...LOT.map(([x, z]): [number, number, number] => [x, z, 5]), ...Physics.WALLS.map(([x, z]): [number, number, number] => [x, z, 4.5])])
    this.parts.push({ b: street, x: 0, z: 0 }, { b: dressTowers(neon, this.mats, towers.list, BOUND), x: 0, z: 0 })
    street.lights.push(...neon.lights)
    this.parts.push({ b: buildExpressway(this.mats), x: 0, z: 0 })
    this.maglev = buildMaglev(this.mats)
    street.lights.push(...this.maglev.lights)
    this.trails = new Trails(s.detail)
    scene.add(this.trails.mesh, beacons(towers.list))
    scene.add(neon.mesh())
    this.mark('street')
    this.courier = new Courier(this.mats)
    this.parts.push({ b: this.courier.built, x: 9.5, z: 21.5 })
    for (const { b } of this.parts) {
      scene.add(b.group)
      this.zones.push(...b.zones)
      if (b.noMirror) this.ground.hideInMirror.push(...b.noMirror)
      b.group.updateMatrixWorld(true)
      b.over?.forEach((o) => this.over.attach(o))
      if (b.scatter) this.scatter.push(...b.scatter)
    }
    // One mesh per surface for the whole city; glass stays apart so it can be sorted.
    const surfaces = new Set<THREE.Material>(Object.values(this.mats).filter((m) => !m.transparent))
    const { city: still, shades } = settle(this.parts.map(({ b }) => b), surfaces, new Set(this.ground.hideInMirror))
    scene.add(still)
    this.ground.hideInMirror.push(...shades)
    this.mark('settle')
    bakeLights(this.parts.flatMap(({ b }) => b.lights))

    for (const p of PLACES) {
      const t = nameTag(p)
      this.tags.push(t)
      scene.add(t)
      this.ground.hideInMirror.push(t)
    }

    this.traffic = buildTraffic(this.mats, s.traffic)
    scene.add(this.traffic.group, this.maglev.group)
    this.ground.hideInMirror.push(this.traffic.group)

    this.rain = makeRain(s.rain)
    const accents = PLACES.map((p) => new THREE.Color(p.accent))
    this.motes = makeMotes(s.motes, accents)
    scene.add(this.rain, this.motes)
    this.ground.hideInMirror.push(this.rain, this.motes)
    if (Dust.supported(this.renderer)) {
      this.dust = new Dust(this.renderer, s.dust, accents)
      scene.add(this.dust.mesh)
      this.motes.visible = false
      this.ground.hideInMirror.push(this.dust.mesh)
    }
    this.sparks = new Sparks(this.tier === 'low' ? 120 : 360)
    this.wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 160).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: glow('#9be9ff', 7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.wave.visible = false
    scene.add(this.sparks.mesh, this.wave)

    // One soft shadow-casting key, a warm rim from the last of the sun, and sky fill.
    this.key = new THREE.DirectionalLight('#c3cdff', 1.9)
    this.key.castShadow = true
    this.key.shadow.mapSize.setScalar(s.shadow)
    const c = this.key.shadow.camera
    c.left = c.bottom = -34
    c.right = c.top = 34
    c.near = 1
    c.far = 190
    this.key.shadow.bias = -0.0006
    this.key.shadow.normalBias = 0.05
    this.key.shadow.radius = 5
    const rim = new THREE.DirectionalLight('#ff5fae', 0.34)
    rim.position.copy(SUN_DIR).multiplyScalar(100).setY(16)
    scene.add(this.key, this.key.target, rim, new THREE.HemisphereLight('#7f8cc8', '#3a3346', 0.95), this.beam, this.beam.target)
    for (let i = 0; i < s.lamps; i++) {
      const l = new THREE.PointLight('#fff', 0, 20, 1.7)
      this.pool.push({ l, at: null })
      scene.add(l)
    }
    // Only lamps overhead. One down among the leaves of a planter would scorch whatever it is standing in; the light map has those.
    for (const { b } of this.parts) for (const l of b.lights) if (l.h > 3.5) this.poolSpots.push({ p: new THREE.Vector3(l.x, Math.min(l.h, 5.6), l.z), c: l.color, w: l.power })

    const colliders = [...this.parts.flatMap(({ b }) => b.colliders), ...this.maglev.colliders]
    const pads: Pad[] = []
    const pad = (id: string, lx: number, lz: number, rest: Omit<Pad, 'x' | 'z'>) => {
      const p = placeById(id)!
      pads.push({ ...toWorld(p, lx, lz), rot: facing(p), ...rest })
    }
    pad('campus', 0, 0, { r: 13.6, h: 0.2 })
    pad('nit', 0, 0, { r: 12.2, h: 0.27 })
    pad('terminus', 0, -2, { hw: 16, hd: 7.5, h: 0.18 })
    pad('workshop', 0, -3.4, { hw: 12.75, hd: 4.5, h: 0.16 })
    this.player = new Player(vrm, this.mats, colliders, pads)
    this.player.place(SPAWN.x, SPAWN.z, SPAWN.yaw)
    scene.add(this.player.root, this.player.wake.mesh)
    this.spray = new Spray(this.tier === 'low' ? 120 : 320)
    scene.add(this.spray.points)
    this.ground.hideInMirror.push(this.spray.points, this.player.halo)
    const fixed = [...colliders]
    if (models.car) {
      const model = readCar(models.car)
      const kits = new Map<Design | undefined, { kit: Kit; fleet: Fleet; rows: number }>()
      for (const d of new Set(LOT.map((l) => l[4]))) {
        const kit = d ? buildKit(d, model) : model
        const fleet = new Fleet(kit, LOT.filter((l) => l[4] === d).map((l) => l[3]), this.tier === 'high' ? 21 : 12)
        scene.add(fleet.group)
        this.fleets.push(fleet)
        kits.set(d, { kit, fleet, rows: 0 })
      }
      this.cars = LOT.map(([x, z, yaw, , d], i) => {
        const k = kits.get(d)!
        return new Car(k.kit, k.fleet, i, k.rows++, x, z, yaw, colliders, (a, b) => this.player.floor(a, b))
      })
      for (const c of this.cars) {
        colliders.push(c.collider)
        this.zones.push(c.zone)
      }
      for (const f of this.fleets) {
        f.commit(null)
        this.ground.hideInMirror.push(...f.noMirror)
      }
      this.mark('cars')
      this.lift = makeLift(model.wheels.map((w) => w.at))
      scene.add(this.lift)
      this.ground.hideInMirror.push(this.lift)
    }
    if (rapier) {
      this.physics = new Physics(rapier, fixed, pads, this.cars.map((c) => ({ x: c.pos.x, z: c.pos.z, yaw: c.yaw })), this.mats, s.detail)
      scene.add(this.physics.group)
    }
    this.boids = new Boids(this.mats, s.boids, this.tier === 'high' ? 0.8 : 0.36)
    scene.add(this.boids.group)
    this.ground.hideInMirror.push(this.boids.group)
    this.drone = new Companion(this.mats)
    this.drone.reset(this.player)
    scene.add(this.drone.group)
    this.sortMaterials(() => makeMats({ panel: tx.panel, concrete: tx.concrete }))
    for (const o of [this.boids.group, this.traffic.group, this.drone.group, ...this.maglev.cars]) movers(o)
    this.rig = new Rig(this.cam, colliders)
    this.rig.yaw = 0
    this.courier.onStart = () => {
      this.endTour()
      this.leaveCar()
      // Whatever has been left lying on the course goes back where it lives.
      this.physics?.tidy()
      for (const c of this.cars) if (this.courier.blocks(c.pos.x, c.pos.z, 4)) c.park()
      this.player.place(5.2, 21.5, Math.atan2(-5.2, 4.5))
      this.rig.yaw = this.player.yaw + Math.PI
      this.rig.snap()
      city.set({ board: true })
    }
  }

  /**
   * three works a material's program out again each time it passes from an
   * ordinary mesh to an instanced one and back, which with shared surfaces is
   * dozens of times a frame. So each way of being drawn gets its own copy.
   */
  private sortMaterials(copy: () => Mats) {
    const key = new Map<THREE.Material, keyof Mats>()
    for (const k of Object.keys(this.mats) as (keyof Mats)[]) key.set(this.mats[k], k)
    const copies: { instanced?: Mats; tinted?: Mats } = {}
    const depth = { instanced: new THREE.MeshDepthMaterial(), skinned: new THREE.MeshDepthMaterial() }
    this.scene.traverse((o) => {
      const m = o as THREE.InstancedMesh & THREE.SkinnedMesh
      if (!m.isMesh || Array.isArray(m.material)) return
      if (m.isInstancedMesh) {
        const k = key.get(m.material)
        if (k) m.material = (copies[m.instanceColor ? 'tinted' : 'instanced'] ??= copy())[k]
      }
      // Leaves need their holes; three already keeps a depth material apiece for those.
      if (m.castShadow && !m.material.alphaTest && (m.isInstancedMesh || m.isSkinnedMesh)) m.customDepthMaterial = m.isInstancedMesh ? depth.instanced : depth.skinned
    })
  }

  /** Resolves when the GPU has caught up, without blocking the page. */
  private drained() {
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    gl.flush()
    return new Promise<void>((done) => {
      const poll = () => {
        if (this.dead || !sync || gl.clientWaitSync(sync, 0, 0) !== gl.TIMEOUT_EXPIRED) {
          if (sync) gl.deleteSync(sync)
          done()
        } else setTimeout(poll, 8)
      }
      setTimeout(poll, 0)
    })
  }

  /**
   * Draw one of everything into a thumbnail, a few materials at a time.
   *
   * Some drivers (Direct3D under Chrome, above all) finish compiling a shader
   * only when it is first drawn. Left to the first real frame that is one long
   * freeze; done here it is a progress bar that moves. The target is linear
   * half-float like the real passes, since programs built for the canvas's own
   * colour space would be thrown away and compiled again.
   */
  private async warm() {
    const { renderer, scene, cam } = this
    const rt = new THREE.WebGLRenderTarget(32, 32, { type: THREE.HalfFloatType })
    const seen = cam.layers.mask
    cam.layers.enableAll()
    renderer.setRenderTarget(rt)
    const compiling = renderer.compileAsync(scene, cam)
    renderer.setRenderTarget(null)
    await compiling
    if (this.dead) return
    this.mark('link')
    this.tick(0.016, true)
    scene.updateMatrixWorld(true)
    const all: { o: THREE.Object3D; mask: number; cull: boolean }[] = []
    scene.traverse((o) => {
      if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Line).isLine) all.push({ o, mask: o.layers.mask, cull: o.frustumCulled })
    })
    const kinds = new Map<string, typeof all>()
    for (const e of all) {
      const m = (e.o as THREE.Mesh).material as THREE.Material
      const key = `${m.uuid}${(e.o as THREE.InstancedMesh).isInstancedMesh ? 'i' : ''}`
      if (!kinds.has(key)) kinds.set(key, [e])
      e.o.layers.mask = 0
    }
    const draw = () => {
      renderer.setRenderTarget(rt)
      renderer.render(scene, cam)
      renderer.setRenderTarget(null)
    }
    draw() // Nothing visible, but it creates the shadow map the others will read.
    renderer.shadowMap.autoUpdate = false
    const list = [...kinds.values()].flat()
    for (let i = 0; i < list.length && !this.dead; i += 3) {
      const batch = list.slice(i, i + 3)
      batch.forEach((e) => ((e.o.layers.mask = e.mask), (e.o.frustumCulled = false)))
      draw()
      batch.forEach((e) => ((e.o.layers.mask = 0), (e.o.frustumCulled = e.cull)))
      await this.drained()
      this.report(0.78 + 0.18 * (i / list.length), 'Warming up the neon')
    }
    all.forEach((e) => (e.o.layers.mask = e.mask))
    renderer.shadowMap.autoUpdate = true
    if (!this.dead) {
      draw()
      await this.drained()
    }
    cam.layers.mask = seen
    renderer.setRenderTarget(null)
    renderer.compile(this.over, cam)
    rt.dispose()
  }

  /** Same size and format as the real capture, so swapping it in costs nothing. */
  private placeholderEnvironment() {
    const pm = new THREE.PMREMGenerator(this.renderer)
    const s = new THREE.Scene()
    s.background = new THREE.Color('#2a2940')
    this.scene.environment = pm.fromScene(s, 0, 0.1, 10).texture
    pm.dispose()
  }

  /** Photograph the finished city from the plaza and light everything with it. */
  private captureEnvironment() {
    const { renderer, scene } = this
    const rt = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter })
    const cube = new THREE.CubeCamera(0.5, 800, rt)
    cube.position.set(0, 7, 24)
    cube.layers.enable(SEEN)
    scene.add(cube)
    const hidden = [this.rain, ...(this.dust ? [this.dust.mesh] : [this.motes]), this.sparks.mesh, this.spray.points, this.player.body, this.player.boardObj, this.player.halo, this.player.wake.mesh, this.drone.group, ...this.tags]
    const shown = hidden.map((o) => o.visible)
    hidden.forEach((o) => (o.visible = false))
    this.ground.setQuality(0)
    this.tick(0.016, true)
    cube.update(renderer, scene)
    const pm = new THREE.PMREMGenerator(renderer)
    scene.environment = pm.fromCubemap(rt.texture).texture
    scene.environmentIntensity = 1.5
    pm.dispose()
    rt.dispose()
    scene.remove(cube)
    this.ground.setQuality(this.s.mirror)
    hidden.forEach((o, i) => (o.visible = shown[i]))
  }

  private setupPost() {
    const { renderer, scene, cam, s } = this
    this.composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: 0 })
    this.composer.addPass(new RenderPass(scene, cam))
    if (s.ao) {
      this.ao = new N8AOPostPass(scene, cam, 8, 8)
      Object.assign(this.ao.configuration, { aoRadius: 1.6, distanceFalloff: 0.6, intensity: 2.4, halfRes: true, depthAwareUpsampling: true, gammaCorrection: false })
      // Otherwise it redraws the whole scene twice a frame to shade under glass.
      this.ao.configuration.transparencyAware = false
      this.ao.setQualityMode('Low')
      this.composer.addPass(this.ao)
    }
    const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.35, intensity: 0.42, radius: 0.62 })
    // One broken pixel fed to the blur becomes a black screen. Anything that is not a number stops here.
    const lum = bloom.luminanceMaterial
    lum.fragmentShader = lum.fragmentShader.replace(/(texel\s*=\s*texture2D\(inputBuffer,\s*vUv\);)/, '$1 texel.r = texel.r > 0.0 ? min(texel.r, 200.0) : 0.0; texel.g = texel.g > 0.0 ? min(texel.g, 200.0) : 0.0; texel.b = texel.b > 0.0 ? min(texel.b, 200.0) : 0.0;')
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
    this.composer.addPass(new EffectPass(cam, bloom, tone, new VignetteEffect({ offset: 0.22, darkness: 0.36 }), new Flags()))
    this.crisp = new Crisp(this.tier !== 'high')
    this.composer.addPass(this.crisp)
    renderer.toneMappingExposure = EXPOSURE
    this.rungs = LADDER[this.tier]
    this.rung = START[this.tier]
    this.half = this.rungs[this.rung].half
    this.dprScale = this.rungs[this.rung].scale
  }

  /** Resizing wipes the canvas, so it waits for the start of a frame that will redraw it. */
  private resize = () => {
    this.stale = true
    if (!this.built) this.fit()
  }

  private fit() {
    this.stale = false
    const w = this.host.clientWidth || 1
    const h = this.host.clientHeight || 1
    this.size(w, h, Math.min(window.devicePixelRatio || 1, this.s.dpr, Math.sqrt((this.s.mp * 1e6) / (w * h))), this.dprScale)
    this.cam.aspect = w / h
    this.cam.updateProjectionMatrix()
    const px = U.uRes.value / 900
    for (const o of [this.motes, ...this.scenePoints()]) {
      const m = o.material as THREE.ShaderMaterial
      if (m.uniforms?.uPx) m.uniforms.uPx.value = px
    }
  }

  /** Shown at `ratio` pixels to the CSS pixel, drawn at `scale` of that. */
  private size(w: number, h: number, ratio: number, scale: number) {
    const { renderer, composer } = this
    renderer.setPixelRatio(ratio)
    renderer.setSize(w, h)
    const { width, height } = renderer.domElement
    const iw = Math.max(1, Math.round(width * scale))
    const ih = Math.max(1, Math.round(height * scale))
    composer.inputBuffer.setSize(iw, ih)
    composer.outputBuffer.setSize(iw, ih)
    ;(composer as unknown as { depthRenderTarget: THREE.WebGLRenderTarget | null }).depthRenderTarget?.setSize(iw, ih)
    for (const p of composer.passes) p.setSize(iw, ih)
    this.crisp.setOutput(width, height)
    U.uRes.value = ih
  }

  private pointsCache: THREE.Points[] | null = null
  private scenePoints() {
    if (!this.pointsCache) {
      this.pointsCache = []
      this.scene.traverse((o) => {
        if ((o as THREE.Points).isPoints) this.pointsCache!.push(o as THREE.Points)
      })
    }
    return this.pointsCache
  }

  private listen() {
    const el = this.renderer.domElement
    const on = <K extends keyof WindowEventMap>(t: Window | HTMLElement, k: K, f: (e: WindowEventMap[K]) => void, o?: AddEventListenerOptions) => {
      t.addEventListener(k, f as EventListener, o)
      this.detach.push(() => t.removeEventListener(k, f as EventListener))
    }
    on(window, 'resize', this.resize)
    const typing = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName ?? '')
    on(window, 'keydown', (e) => {
      if (typing() || e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      const st = city.get()
      if (st.phase !== 'play' || st.panel || st.game || st.map || st.photo) return
      if (/^(arrow|[wasd ]$)/.test(k)) e.preventDefault()
      this.keys.add(k)
      if (k === ' ' && !e.repeat && !st.driving) this.jump = true
      if (k === 'shift' && !e.repeat && !st.driving) city.set({ board: !st.board })
      if (k === 'e' && !e.repeat) this.interact()
      if (k === 'f' && !e.repeat) this.pulse()
      if (k === 'r' && !e.repeat) this.toggleFly()
    })
    on(window, 'keyup', (e) => this.keys.delete(e.key.toLowerCase()))
    on(window, 'blur', () => this.keys.clear())
    let id = -1
    let lx = 0
    let ly = 0
    // A second finger pinches.
    let two = -1
    let tx = 0
    let ty = 0
    on(el, 'pointerdown', (e) => {
      if (id !== -1) {
        if (two === -1 && e.pointerType === 'touch') {
          two = e.pointerId
          tx = e.clientX
          ty = e.clientY
        }
        return
      }
      id = e.pointerId
      lx = e.clientX
      ly = e.clientY
      el.setPointerCapture(id)
      ;(document.activeElement as HTMLElement | null)?.blur?.()
    })
    on(el, 'pointermove', (e) => {
      if (two !== -1 && (e.pointerId === two || e.pointerId === id)) {
        const was = Math.hypot(tx - lx, ty - ly)
        if (e.pointerId === two) [tx, ty] = [e.clientX, e.clientY]
        else [lx, ly] = [e.clientX, e.clientY]
        this.rig.zoom((was - Math.hypot(tx - lx, ty - ly)) * 0.005)
        return
      }
      if (e.pointerId !== id) return
      const k = e.pointerType === 'touch' ? 1.7 : 1
      this.rig.drag((e.clientX - lx) * k, (e.clientY - ly) * k)
      lx = e.clientX
      ly = e.clientY
    })
    const up = (e: PointerEvent) => {
      // Lifting either finger ends the pinch, and does not leave the other one dragging.
      if (e.pointerId === two || (two !== -1 && e.pointerId === id)) id = two = -1
      else if (e.pointerId === id) id = -1
    }
    on(el, 'pointerup', up)
    on(el, 'pointercancel', up)
    on(el, 'wheel', (e) => {
      e.preventDefault()
      this.rig.zoom(Math.sign(e.deltaY) * 0.09)
    }, { passive: false })
    on(document as unknown as Window, 'visibilitychange' as keyof WindowEventMap, () => {
      if (!document.hidden) this.clock.getDelta()
    })
  }

  /* ---- Called by the interface ---- */

  setStick(x: number, y: number) {
    this.stick.x = x
    this.stick.y = y
  }

  setHandbrake(on: boolean) {
    this.handbrake = on
  }

  /** Up is 1, down is -1. */
  setClimb(d: number) {
    this.rise = d
  }

  /** Take off, or come down. */
  toggleFly() {
    const c = this.car
    if (!c || this.tour) return
    if (c.mode === 'road') {
      if (!c.takeOff()) city.set({ note: 'No room to take off here. Drive out into the open.' })
    } else if (c.mode === 'air') c.land()
  }

  /** The guided flight. The white car, from where it is parked, whatever you were doing before. */
  startTour() {
    const c = this.cars[0]
    if (!c || this.tour) return
    this.courier.stop()
    this.leaveCar()
    c.park()
    this.enterCar(c.id)
    city.set({ note: null })
    if (!c.takeOff()) c.launch()
    this.keys.clear()
    this.stick.x = this.stick.y = this.intro = 0
    this.rig.shot = null
    this.rig.yaw = c.yaw + Math.PI
    this.rig.pitch = 0.12
    this.rig.snap()
    this.dark = 1
    city.set({ tour: 0, map: false, panel: null, game: null, fact: null })
  }

  skipStop() {
    this.tour?.skip()
  }

  /** Autopilot off. The car stays in the air, and it is yours. */
  endTour() {
    if (city.get().tour === null) return
    this.tour = null
    this.rig.shot = null
    if (this.car) this.rig.yaw = this.car.yaw + Math.PI
    city.set({ tour: null })
  }

  setPhoto(on: boolean) {
    if (on && (this.courier.active || city.get().phase !== 'play')) return
    this.keys.clear()
    this.rig.free = on
    // The tour holds the camera; let go of it, and it is picked up again afterwards.
    if (on) this.rig.shot = null
    else this.rig.zoom(0)
    city.set({ photo: on, zone: null })
  }

  /** What is on screen, drawn again as sharp as this machine reasonably can. */
  async picture() {
    const { renderer, host } = this
    const w = host.clientWidth
    const h = host.clientHeight
    if (this.tier !== 'low') {
      this.stale = false
      this.size(w, h, Math.max(renderer.getPixelRatio(), Math.min(2, 2560 / Math.max(w, h))), 1)
    }
    // One for every place the camera is nudged to, so the edges come out as smooth as they get.
    for (let i = 0; i < 16; i++) this.step(0)
    const blob = await new Promise<Blob | null>((done) => {
      renderer.domElement.toBlob(done, 'image/jpeg', 0.93)
      this.stale = true
    })
    return blob
  }

  pressJump() {
    this.jump = true
  }

  interact() {
    const z = city.get().zone
    if (z) this.open(z)
  }

  private open(z: Zone) {
    if (z.kind === 'vend') {
      const n = city.get().facts
      city.set({ fact: n % FACTS.length, facts: n + 1, note: null })
      this.sparks.burst(z.x, 1, z.z, 26, 2.2)
      this.rig.shake(2)
      return
    }
    if (z.kind === 'car') {
      if (this.car && this.car.mode !== 'road') this.car.land()
      else if (this.car) this.leaveCar()
      else this.enterCar(Number(z.target))
      return
    }
    this.keys.clear()
    if (z.kind === 'link') {
      city.visit('terminus')
      // A full load, so the city's shader patches do not follow you aboard.
      window.location.assign(z.target)
      return
    }
    if (z.kind === 'game') {
      if (z.target === 'courier') this.courier.start()
      else city.set({ game: z.target as 'trust', board: false })
      return
    }
    city.visit(z.target)
    city.set({ panel: { place: z.target, focus: z.focus } })
  }

  /** The drone's party trick: a shockwave that moves dust, crates and cones alike. */
  pulse() {
    if (this.waveT < 1.1) return
    const p = this.player.pos
    this.waveT = 0
    this.pulsed = true
    this.wave.position.set(p.x, p.y + 0.25, p.z)
    this.dust?.shock(p.x, p.y + 0.6, p.z)
    this.physics?.shock(p.x, p.z)
    this.boids.shock(p.x, p.y, p.z)
    this.rig.shake(5)
  }

  /** Stand every crate and cone back up. */
  tidy() {
    this.physics?.tidy()
  }

  /** A side panel covers this many pixels on the right: recentre what is left. */
  setInset(px: number) {
    this.insetWant = px
  }

  /** The guide turns to face you while you talk. */
  setTalking(on: boolean) {
    if (this.drone) this.drone.talking = on
  }

  private enterCar(i: number) {
    const c = this.cars[i]
    if (!c) return
    this.car = c
    // The car's own footprint would otherwise block the camera and the driver.
    c.collider.h = -1
    this.rig.vehicle = true
    city.set({ driving: true, board: false, zone: EXIT })
    if (!this.told) {
      this.told = true
      city.set({ note: matchMedia('(pointer: coarse)').matches ? 'This car flies. Tap Fly to take off.' : 'This car flies. Press R to take off.' })
    }
  }

  /** Step out beside the car, wherever it was left. */
  leaveCar() {
    const c = this.car
    if (!c) return
    this.finale = false
    c.drop()
    this.car = null
    c.collider.h = c.tall
    const d = c.door()
    this.player.place(d.x, d.z, c.yaw)
    this.rig.vehicle = this.rig.flying = false
    city.set({ driving: false, flying: false, zone: null })
  }

  /** The nearest car, for the interface's shortcut. */
  takeCar() {
    if (this.car || !this.cars.length) return
    const p = this.player.pos
    const near = [...this.cars].sort((a, b) => a.pos.distanceTo(p) - b.pos.distanceTo(p))[0]
    this.enterCar(near.id)
    this.rig.yaw = near.yaw + Math.PI
    this.rig.snap()
  }

  startCourier() {
    this.courier.start()
  }

  stopCourier() {
    this.courier.stop()
  }

  /** Fast travel: stand at the first terminal of a place, facing it. */
  goTo(id: string) {
    const p = placeById(id)
    if (!p) return
    this.endTour()
    this.leaveCar()
    const z = this.zones.find((q) => q.target === id || q.id === id) ?? null
    const a = toWorld(p, 0, p.court + 3.5)
    const at = z ? { x: z.x, z: z.z } : a
    const d = Math.hypot(at.x, at.z) || 1
    const out = id === 'reactor' ? 1 : -1
    const x = at.x + (out * at.x * 1.7) / d
    const zz = at.z + (out * at.z * 1.7) / d
    this.player.place(x, zz, Math.atan2(p.x - x, p.z - zz))
    this.drone.reset(this.player)
    this.rig.yaw = this.player.yaw + Math.PI
    this.rig.pitch = 0.1
    this.rig.snap()
    city.set({ board: false })
  }

  begin() {
    city.set({ phase: 'play' })
    this.renderer.domElement.focus?.()
  }

  setWeather(w: Weather) {
    localStorage.setItem(WEATHER, w)
    city.set({ weather: w })
  }

  setTier(t: Tier) {
    if (t === this.tier) return
    // Feature sets differ in geometry as well as passes, so rebuild from cache.
    localStorage.setItem(QUALITY, t)
    window.location.reload()
  }

  get debug() {
    return { player: this.player, rig: this.rig, scene: this.scene, renderer: this.renderer, zones: this.zones, courier: this.courier, cars: this.cars, physics: this.physics, boids: this.boids, scatter: this.scatter, fleets: this.fleets, dust: this.dust, ms: this.ms, dpr: this.dprScale, U, cam: this.cam, parts: this.parts, keys: this.keys, ground: this.ground, composer: this.composer }
  }

  /* ---- The frame ---- */

  private tick(real: number, force = false) {
    // In photo mode time stops for everything but the camera.
    const photo = !force && city.get().photo
    const dt = photo ? 0 : real
    U.uTime.value += dt
    const t = U.uTime.value
    const p = this.player.pos
    for (const { b, x, z } of this.parts) {
      const d = Math.hypot(p.x - x, p.z - z)
      b.update?.(t, dt, THREE.MathUtils.smoothstep(42 - d, 0, 24))
    }
    this.traffic.update(dt)
    this.maglev.update(dt)
    this.trails.street.value = damp(this.trails.street.value, city.get().phase === 'intro' ? 1 : 0, 0.75, dt)
    if (force) return
    const st = city.get()
    this.weather(dt, st.weather)
    for (const tag of this.tags) {
      tag.visible = st.phase !== 'intro'
      const d = tag.position.distanceTo(this.cam.position)
      tag.scale.setScalar(THREE.MathUtils.clamp(d * 0.17, 5, 15))
      tag.rotation.y = Math.atan2(this.cam.position.x - tag.position.x, this.cam.position.z - tag.position.z)
    }

    if (photo) {
      this.rig.update(real, this.player, this.host.clientWidth / Math.max(1, this.host.clientHeight))
      this.cull()
      return
    }

    const busy = st.phase !== 'play' || !!st.panel || !!st.game || st.map || st.race.state === 'count'
    const k = this.keys
    const ax = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
    const ay = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
    const input = busy ? { x: 0, y: 0 } : { x: ax || this.stick.x, y: ay || this.stick.y }
    if (st.tour !== null) this.guide(dt, busy, Math.hypot(input.x, input.y) > 0.3)
    const climb = busy ? 0 : (k.has(' ') ? 1 : 0) - (k.has('shift') ? 1 : 0) || this.rise
    for (const c of this.cars) {
      const mine = c === this.car
      if (!mine || !this.tour) c.update(dt, mine ? { ...input, brake: !busy && (k.has(' ') || this.handbrake), climb } : null, this.spray)
      if (mine && c.bump > 1.5) {
        this.rig.shake(c.bump)
        this.sparks.burst(c.hit.x, c.hit.y, c.hit.z, Math.min(60, Math.round(c.bump * 6)), 1.5 + c.bump * 0.32, c.vel.x, c.vel.z)
        this.hit = Math.max(this.hit, c.bump)
      }
    }
    if (this.car) this.player.drive(dt, this.car)
    else this.player.update(dt, { ...input, board: st.board, jump: this.jump && !busy }, this.rig.yaw)
    this.jump = false
    this.simulate(dt, st.board)
    this.courier.update(t, dt, p.x, p.z)
    this.drone.update(t, dt, this.player, this.cam)
    this.drone.group.visible = !this.car

    if (this.car) {
      const { mode } = this.car
      const still = Math.abs(this.car.speed) < 4 && !busy && !this.tour ? (mode === 'road' ? EXIT : mode === 'air' ? LAND : null) : null
      this.rig.flying = mode === 'air'
      if (this.car.balked) {
        this.car.balked = false
        city.set({ note: 'Something is in the way. Drive out into the open and try again.' })
      }
      if (st.flying !== (mode !== 'road')) city.set({ flying: mode !== 'road' })
      if (this.finale && mode === 'road') {
        this.finale = false
        if (!busy) city.set({ panel: { place: 'uplink' } })
      }
      if (st.zone !== still) city.set({ zone: still })
    } else if (!busy && !this.courier.active) {
      let best: Zone | null = null
      let bd = 1e9
      for (const z of this.zones) {
        const d = Math.hypot(p.x - z.x, p.z - z.z)
        if (d < z.r && d < bd) {
          bd = d
          best = z
        }
      }
      if (best !== st.zone) city.set({ zone: best })
    } else if (st.zone && this.courier.active) city.set({ zone: null })

    const aspect = this.host.clientWidth / Math.max(1, this.host.clientHeight)
    if (st.phase === 'intro') this.intro = 1
    if (this.intro > 0) {
      // A long lens looking down on the expressway until you say start. Then a cut, as in a film:
      // the picture dips, and comes back up on you at street level.
      if (st.phase !== 'intro') this.intro = Math.max(0, this.intro - dt / 0.95)
      const up = this.intro > 0.7
      if (up) {
        const s = Math.sin(t * 0.05)
        this.rig.shot = { x: -94 + s * 1.5, y: 17, z: 9, fov: 29, from: new THREE.Vector3(-33.2 - s * 2, 20 + Math.sin(t * 0.08) * 0.5, -91.2) }
      } else if (this.rig.shot) {
        this.rig.shot = null
        this.rig.snap()
      }
      const dip = up ? (this.intro - 0.7) / 0.3 : 1 - this.intro / 0.7
      this.renderer.toneMappingExposure = EXPOSURE * THREE.MathUtils.smoothstep(dip, 0, 1)
    } else if (this.dark > 0) {
      this.dark = Math.max(0, this.dark - dt / 0.9)
      this.renderer.toneMappingExposure = EXPOSURE * THREE.MathUtils.smoothstep(1 - this.dark, 0, 1)
    }
    this.rig.update(dt, this.player, aspect)
    if (this.inset !== this.insetWant) {
      this.inset = Math.abs(this.insetWant - this.inset) < 0.5 ? this.insetWant : this.inset + (this.insetWant - this.inset) * (1 - Math.exp(-7 * dt))
      const w = this.host.clientWidth
      const h = this.host.clientHeight
      if (this.inset) this.cam.setViewOffset(w, h, this.inset / 2, 0, w, h)
      else this.cam.clearViewOffset()
    }

    this.cull()

    // Shadows and the few real lights follow the walker.
    const snap = 2
    const kx = Math.round(p.x / snap) * snap
    const kz = Math.round(p.z / snap) * snap
    this.key.target.position.set(kx, 0, kz)
    this.key.position.set(kx - 46, 78, kz + 40)
    this.poolSpots.sort((a, b) => a.p.distanceToSquared(p) / a.w - b.p.distanceToSquared(p) / b.w)
    // A light never slides from one lamp to the next, or it would pass through you on the way:
    // it goes out where it was and comes up where it is needed.
    const wanted = this.poolSpots.slice(0, this.pool.length)
    for (const e of this.pool) {
      if (e.at && wanted.includes(e.at)) e.l.intensity = damp(e.l.intensity, Math.min(e.at.w, 8) * 1.5, 4, dt)
      else if (e.at && e.l.intensity > 0.05) e.l.intensity = damp(e.l.intensity, 0, 9, dt)
      else {
        const next = wanted.find((w) => this.pool.every((o) => o.at !== w))
        if (!next) continue
        e.at = next
        e.l.position.copy(next.p)
        // Coloured signs tint the street; they should not paint it.
        e.l.color.copy(next.c).lerp(PALE, 0.45)
        e.l.intensity = 0
      }
    }
    // Headlights leave from the bumper and point away, so none of it lands on the car itself.
    const c = this.car
    if (c) {
      const sx = Math.sin(c.yaw)
      const sz = Math.cos(c.yaw)
      this.beam.position.set(c.pos.x + sx * 2.45, c.pos.y + 0.72, c.pos.z + sz * 2.45)
      this.beam.target.position.set(c.pos.x + sx * 15, c.pos.y - 0.3, c.pos.z + sz * 15)
    }
    const riding = !c && city.get().board
    if (riding) {
      const { pos, yaw } = this.player
      const sx = Math.sin(yaw)
      const sz = Math.cos(yaw)
      this.beam.position.set(pos.x + sx * 1.3, pos.y + 0.95, pos.z + sz * 1.3)
      this.beam.target.position.set(pos.x + sx * 12, pos.y - 0.2, pos.z + sz * 12)
    }
    this.beam.intensity = damp(this.beam.intensity, c ? 150 : riding ? 70 : 0, 6, dt)
  }

  /** Rain comes and goes; the street follows, quickly when it starts and slowly after. */
  private weather(dt: number, kind: Weather) {
    const t = U.uTime.value - SHOWER.first
    const falling = kind === 'rain' || (kind === 'showers' && t > 0 && t % SHOWER.every < SHOWER.lasts)
    this.pour = damp(this.pour, falling ? 1 : 0, 0.4, dt)
    U.uRain.value = this.pour < 0.004 ? 0 : this.pour
    U.uWet.value = damp(U.uWet.value, falling ? 1 : 0, falling ? 0.16 : 0.035, dt)
    this.rain.visible = U.uRain.value > 0
  }

  private pour = 0

  private cull() {
    this.view.set(this.cam)
    for (const s of this.scatter) s.update(this.view)
    for (const f of this.fleets) f.commit(this.view)
    this.physics?.cull(this.view)
    this.boids.cull(this.view)
    if (this.lift) {
      const on = this.car?.lift ?? 0
      this.lift.visible = on > 0.01
      if (this.lift.visible) {
        this.lift.matrix.copy(this.car!.body.matrixWorld)
        this.lift.matrixWorldNeedsUpdate = true
        this.lift.material.opacity = on * (0.85 + 0.15 * Math.sin(U.uTime.value * 31))
      }
    }
  }

  /** Fly the tour, once the car is up. A hand on the controls takes it back. */
  private guide(dt: number, paused: boolean, hands: boolean) {
    const c = this.car
    if (!c || hands) return this.endTour()
    if (!this.tour) {
      if (c.mode !== 'air') return
      this.tour = new Tour(c.pos.x, c.pos.y, c.pos.z)
    }
    const t = this.tour
    if (t.update(dt, c, paused, this.host.clientWidth < this.host.clientHeight) && t.i) {
      this.rig.snap()
      this.dark = 1
    }
    this.rig.shot = t.shot
    if (t.done) {
      this.endTour()
      this.finale = true
      c.land()
      return
    }
    if (city.get().tour !== t.i) {
      city.set({ tour: t.i })
    }
    city.visit(STOPS[t.i])
  }

  /** Everything that moves because something else did. */
  private simulate(dt: number, board: boolean) {
    const p = this.player
    if (this.physics) {
      this.physics.update(dt, { pos: p.pos, seated: Boolean(this.car) }, this.cars)
      for (const k of this.physics.knocks.splice(0)) {
        const heavy = k.kind === 'crate' ? 1 : 0.35
        if (this.car) this.car.speed *= 1 - 0.02 * heavy
        this.rig.shake(k.v * 0.45 * heavy)
        this.hit = Math.max(this.hit, k.v * heavy)
        if (k.kind === 'crate' && k.v > 5) this.sparks.burst(k.x, Math.max(0.2, k.y), k.z, 10, 1.2 + k.v * 0.16, (this.car?.vel.x ?? 0) * 0.7, (this.car?.vel.z ?? 0) * 0.7)
      }
    }
    if (this.dust) this.dust.update(this.renderer, dt, p.pos, this.car ? this.car.vel : p.vel, this.car ? 2.6 : board ? 1.5 : 0.95)

    this.boids.wary.length = 0
    if (this.car && this.car.mode !== 'road') {
      const a = this.car.pos.clone().setY(this.car.pos.y + 0.6)
      const eye = this.cam.position
      this.boids.wary.push({ p: a, r: 15, min: 4 }, { p: a.clone().lerp(eye, 0.55), r: 10, min: 4 }, { p: eye.clone(), r: 13, min: 5 })
    }
    this.boids.update(dt)

    // Wet streets answer back: a few drops a step, a crown of them on landing.
    const back = board ? 0.8 : 0
    const drops = p.landed ? Math.min(34, Math.round(p.landed * 5)) : p.stepped ? 5 : board && p.speed > 6 && Math.random() < dt * p.speed * 4 ? 1 : 0
    for (let i = 0; i < drops; i++) {
      const a = Math.random() * 6.283
      const out = p.landed ? 1.1 + Math.random() * 1.6 : 0.35 + Math.random() * 0.5
      this.spray.emit(p.pos.x + Math.cos(a) * 0.14 - Math.sin(p.yaw) * back, p.pos.y + 0.04, p.pos.z + Math.sin(a) * 0.14 - Math.cos(p.yaw) * back, Math.cos(a) * out + p.vel.x * 0.3, 0.6 + Math.random() * (p.landed ? 1.7 : 0.7), Math.sin(a) * out + p.vel.z * 0.3)
    }
    if (p.landed > 4) this.rig.shake(p.landed * 0.7)

    this.waveT += dt
    this.wave.visible = this.waveT < 0.75
    if (this.wave.visible) {
      const r = 0.4 + this.waveT * 24
      this.wave.scale.set(r, 1 + r * 0.2, r)
      ;(this.wave.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - this.waveT / 0.75, 1.6)
    }
  }

  private loop = () => {
    if (this.dead) return
    this.raf = requestAnimationFrame(this.loop)
    if (this.frozen) return
    const raw = this.clock.getDelta()
    this.step(Math.min(raw, 0.05))
    this.govern(raw * 1000)
  }

  step(dt: number) {
    if (this.stale) this.fit()
    this.tick(dt)
    this.renderer.info.reset()
    // Transforms are settled once a frame here, not again in every pass.
    this.scene.updateMatrixWorld()
    // Each keeps the view it was drawn from, so a frame-old one still lands in the right place.
    const turn = this.turn++
    const both = !this.half || turn < 2
    const shadow = this.renderer.shadowMap
    shadow.autoUpdate = shadow.needsUpdate = false
    // From the air both are small and far below, and the whole city is in view, so they can wait longer.
    if (both || turn % 4 === 1) this.ground.reflect(this.renderer, this.scene, this.cam)
    shadow.needsUpdate = both || turn % (this.rig.flying ? 4 : 2) === 0
    U.uFrame.value = turn % 64
    const c = this.car
    if (c) this.crisp.aim(this.cam, c.body.matrixWorld, CAR_HALF, CAR_MID)
    else {
      const { pos, yaw } = this.player
      this.crisp.aim(this.cam, this.bodyAt.makeRotationY(yaw).setPosition(pos.x, pos.y, pos.z), city.get().board ? BIKE_HALF : WALK_HALF, WALK_MID)
    }
    this.composer.render(dt)
    this.crisp.rest(this.cam)
    U.uLit.value = this.renderer.toneMappingExposure / EXPOSURE
    this.renderer.setRenderTarget(null)
    this.renderer.render(this.over, this.cam)
    if (this.frame.size) this.emit()
  }

  private emit() {
    const f: Frame = {
      x: this.player.pos.x,
      z: this.player.pos.z,
      yaw: this.player.yaw,
      camYaw: this.rig.yaw,
      speed: this.player.speed,
      clock: this.courier.clock,
      cars: this.cars.map((c) => [c.pos.x, c.pos.z]),
      alt: this.player.pos.y,
      air: Boolean(this.car && this.car.mode !== 'road'),
      rain: U.uRain.value,
      hit: this.hit,
      pulse: this.pulsed,
      target: this.courier.active ? this.courier.target() : null,
    }
    this.hit = 0
    this.pulsed = false
    this.frame.forEach((fn) => fn(f))
  }

  /** Hold the frame rate by walking down LADDER, and back up when there is room again. */
  private govern(ms: number) {
    // A gap that long is a hidden tab, not a slow frame. One hitch should not count for much either.
    if (ms > 250) return
    this.ms += (Math.min(ms, 80) - this.ms) * Math.min(0.2, ms / 700)
    this.calm += ms
    this.wait -= ms
    if (this.wait > 0) return
    if (this.before) {
      // Fewer pixels made no difference, so pixels are not the problem. Put them back.
      if (this.pixelsHelp && this.ms > this.before * 0.96 && this.rungs[this.rung].scale < this.rungs[this.rung - 1].scale) {
        this.pixelsHelp = false
        this.climb(this.rung)
      }
      this.before = 0
    }
    const next = this.rungs[this.rung + 1]
    if (next && this.ms > next.limit) {
      // Straight back down after trying to go up: leave it alone for longer next time.
      if (this.calm < 6000 && this.patience < 4e5) this.patience *= 3
      this.before = this.ms
      this.climb(this.rung + 1)
    } else if (this.rung > 0 && this.ms < 17.5 && this.calm > this.patience) this.climb(this.rung - 1)
  }

  private climb(to: number) {
    this.rung = to
    this.calm = 0
    this.wait = 1100
    const r = this.rungs[to]
    this.half = r.half
    if (this.ao) this.ao.enabled = r.ao
    this.ground.setQuality(r.mirror ? this.s.mirror : 0)
    const scale = this.pixelsHelp ? r.scale : Math.max(r.scale, 0.84)
    if (scale !== this.dprScale) {
      this.dprScale = scale
      this.resize()
    }
  }

  dispose() {
    this.dead = true
    cancelAnimationFrame(this.raf)
    this.detach.forEach((f) => f())
    if (this.built) {
      this.composer.dispose()
      this.ground.dispose()
      this.dust?.dispose()
      this.physics?.dispose()
    }
    // Same bin for both.
    this.scene.add(this.over)
    this.scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose?.()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else mat?.dispose?.()
    })
    this.scene.environment?.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }
}
