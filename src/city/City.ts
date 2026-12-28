import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { VRMLoaderPlugin, VRMUtils, type MToonMaterial, type VRM } from '@pixiv/three-vrm'
import {
  BloomEffect,
  EffectComposer,
  EffectPass,
  NoiseEffect,
  RenderPass,
  SMAAEffect,
  ToneMappingEffect,
  ToneMappingMode,
  VignetteEffect,
  BlendFunction,
} from 'postprocessing'
import { N8AOPostPass } from 'n8ao'
import { PLACES, SPAWN, placeById } from './places'
import { city } from './store'
import { Rig } from './gl/camera'
import { Boids } from './gl/boids'
import { Car, Fleet, readCar, Spray } from './gl/car'
import { Companion } from './gl/companion'
import { Courier } from './gl/courier'
import { Dust, Sparks } from './gl/dust'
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
import { damp, glow, SUN_DIR, U } from './gl/shared'
import { makeSky } from './gl/sky'
import { Scatter, simplifierReady, View } from './gl/scatter'
import { settle } from './gl/still'
import { buildStreet } from './gl/street'
import { makeTowers } from './gl/towers'
import { buildMaglev, buildTraffic } from './gl/traffic'

/**
 * The city: loads it, builds it, and runs the frame.
 *
 * Plain three.js on purpose. React owns the interface over the top and talks to
 * this through store.ts; nothing here re-renders a component per frame.
 */

export type Tier = 'high' | 'medium' | 'low'

type Settings = { dpr: number; mirror: number; ao: boolean; shadow: number; rain: number; motes: number; detail: number; traffic: number; lamps: number; dust: number; boids: number }

const TIERS: Record<Tier, Settings> = {
  high: { dpr: 1.5, mirror: 0.55, ao: true, shadow: 2048, rain: 9000, motes: 1400, detail: 1, traffic: 90, lamps: 3, dust: 128, boids: 96 },
  medium: { dpr: 1, mirror: 0.4, ao: false, shadow: 1536, rain: 5000, motes: 800, detail: 0.6, traffic: 60, lamps: 2, dust: 96, boids: 60 },
  low: { dpr: 1, mirror: 0, ao: false, shadow: 1024, rain: 1800, motes: 300, detail: 0.35, traffic: 30, lamps: 1, dust: 48, boids: 24 },
}

const BASE = '/city/'
const EXIT: Zone = { id: 'car-exit', x: 0, z: 0, r: 0, label: 'Get out', kind: 'car', target: '' }
const QUALITY = 'city-quality'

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

export type Frame = { x: number; z: number; yaw: number; camYaw: number; speed: number; clock: number; cars: [number, number][]; hit: number; pulse: boolean; target: [number, number] | null }

export class City {
  private renderer: THREE.WebGLRenderer
  private scene = new THREE.Scene()
  private cam = new THREE.PerspectiveCamera(52, 1, 0.12, 900)
  private composer!: EffectComposer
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
  private spray!: Spray
  private sparks!: Sparks
  private dust: Dust | null = null
  private physics: Physics | null = null
  private boids!: Boids
  private fleet: Fleet | null = null
  private scatter: Scatter[] = []
  private view = new View()
  private wave!: THREE.Mesh
  private waveT = 9
  private hit = 0
  private pulsed = false
  private traffic!: ReturnType<typeof buildTraffic>
  private maglev!: ReturnType<typeof buildMaglev>
  private key!: THREE.DirectionalLight
  private pool: THREE.PointLight[] = []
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
  private slow = 0
  private fast = 0
  private ms = 16
  private frames = 0
  private dprScale = 1
  private trimmed = false
  private tried: { ms: number; scale: number } | null = null
  private pixelsHelp = true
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
    city.set({ quality: tier })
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
      const t = await tl.loadAsync(`${BASE}${name}.webp`)
      t.wrapS = t.wrapT = THREE.RepeatWrapping
      t.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace
      t.anisotropy = Math.min(max, this.tier === 'low' ? 2 : 8)
      return t
    }
    const surface = async (n: string): Promise<SurfaceMaps> => {
      const [d, nn, arm] = await Promise.all([tex(`${n}_d`, true), tex(`${n}_n`, false), tex(`${n}_arm`, false)])
      return { d, n: nn, arm }
    }
    const model = (n: string) => gl.loadAsync(`${BASE}${n}`).catch(() => null as GLTF | null)
    // Fetched alongside the art; without it you simply cannot knock things over.
    // The window test is for the bundler: it keeps the WebAssembly out of the server build.
    const solver = typeof window === 'undefined' ? null : import('@dimforge/rapier3d').then((m) => m.default).catch(() => null)
    const [asphalt, paving, panel, concrete, sky, tree, fern, car, avatar] = await Promise.all([
      surface('asphalt'),
      surface('paving'),
      surface('panel'),
      surface('concrete'),
      tex('sky', true),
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
    this.build({ asphalt, paving, panel, concrete }, sky, { tree, fern, car }, vrm, rapier)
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

  private build(tx: Record<'asphalt' | 'paving' | 'panel' | 'concrete', SurfaceMaps>, sky: THREE.Texture, models: { tree: GLTF | null; fern: GLTF | null; car: GLTF | null }, vrm: VRM | null, rapier: ConstructorParameters<typeof Physics>[0] | null) {
    const { scene, s } = this
    scene.fog = new THREE.FogExp2('#1a1830', 0.005)
    this.mats = makeMats({ panel: tx.panel, concrete: tx.concrete })
    scene.add(makeSky(sky))
    this.ground = makeGround({ asphalt: tx.asphalt, paving: tx.paving })
    this.ground.setQuality(s.mirror)
    scene.add(this.ground.mesh)
    scene.add(makeTowers(this.tier === 'low' ? 0.5 : 1).mesh)

    this.mark('towers')
    for (const id of Object.keys(BUILDERS) as (keyof typeof BUILDERS)[]) {
      const p = placeById(id)!
      const b = buildLandmark(id, { mats: this.mats, detail: s.detail })
      this.parts.push({ b, x: p.x, z: p.z })
      this.mark(id)
    }
    const street = buildStreet(this.mats, models, s.detail)
    this.parts.push({ b: street, x: 0, z: 0 })
    this.mark('street')
    this.courier = new Courier(this.mats)
    this.parts.push({ b: this.courier.built, x: 9.5, z: 21.5 })
    for (const { b } of this.parts) {
      scene.add(b.group)
      this.zones.push(...b.zones)
      if (b.noMirror) this.ground.hideInMirror.push(...b.noMirror)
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
    this.maglev = buildMaglev(this.mats)
    scene.add(this.traffic.group, this.maglev.group)

    this.rain = makeRain(s.rain)
    const accents = PLACES.map((p) => new THREE.Color(p.accent))
    this.motes = makeMotes(s.motes, accents)
    scene.add(this.rain, this.motes)
    this.ground.hideInMirror.push(this.rain, this.motes)
    if (Dust.supported(this.renderer)) {
      this.dust = new Dust(this.renderer, s.dust, accents)
      scene.add(this.dust.mesh)
      this.motes.visible = false
      if (this.tier !== 'high') this.ground.hideInMirror.push(this.dust.mesh)
    }
    this.sparks = new Sparks(this.tier === 'low' ? 120 : 360)
    this.wave = new THREE.Mesh(new THREE.TorusGeometry(1, 0.012, 6, 160).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: glow('#9be9ff', 7), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }))
    this.wave.visible = false
    scene.add(this.sparks.mesh, this.wave)

    // One soft shadow-casting key, a warm rim from the last of the sun, and sky fill.
    this.key = new THREE.DirectionalLight('#aebcff', 1.15)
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
    const rim = new THREE.DirectionalLight('#ff9b6b', 0.55)
    rim.position.copy(SUN_DIR).multiplyScalar(100).setY(16)
    scene.add(this.key, this.key.target, rim, new THREE.HemisphereLight('#5a68a0', '#2a2630', 0.55))
    for (let i = 0; i < s.lamps; i++) {
      const l = new THREE.PointLight('#fff', 0, 20, 1.7)
      this.pool.push(l)
      scene.add(l)
    }
    for (const { b } of this.parts) for (const l of b.lights) this.poolSpots.push({ p: new THREE.Vector3(l.x, Math.min(l.h, 5), l.z), c: l.color, w: l.power })

    const colliders = this.parts.flatMap(({ b }) => b.colliders)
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
    scene.add(this.player.root)
    this.spray = new Spray(this.tier === 'low' ? 120 : 320)
    scene.add(this.spray.points)
    this.ground.hideInMirror.push(this.spray.points)
    const fixed = [...colliders]
    if (models.car) {
      const kit = readCar(models.car)
      const lot: [number, number, number, string?][] = [[6.2, 41.2, -0.28], [-29, -14.4, 2.02, '#8c1f2b'], [30.5, 33.5, -2.3, '#1f3d5c']]
      const fleet = (this.fleet = new Fleet(kit, lot.map((l) => l[3])))
      scene.add(fleet.group)
      this.cars = lot.map(([x, z, yaw], i) => new Car(kit, fleet, i, x, z, yaw, colliders, (a, b) => this.player.floor(a, b)))
      for (const c of this.cars) {
        colliders.push(c.collider)
        this.zones.push(c.zone)
      }
      fleet.commit(null)
      this.mark('cars')
      this.ground.hideInMirror.push(...fleet.noMirror)
    }
    if (rapier) {
      this.physics = new Physics(rapier, fixed, pads, this.cars.map((c) => ({ x: c.pos.x, z: c.pos.z, yaw: c.yaw })), this.mats, s.detail)
      scene.add(this.physics.group)
    }
    this.boids = new Boids(this.mats, s.boids)
    scene.add(this.boids.group)
    this.drone = new Companion(this.mats)
    this.drone.reset(this.player)
    scene.add(this.drone.group)
    this.sortMaterials(() => makeMats({ panel: tx.panel, concrete: tx.concrete }))
    this.rig = new Rig(this.cam, colliders)
    this.rig.yaw = 0
    this.courier.onStart = () => {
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
    scene.add(cube)
    // Not the whole player: that carries a light, and one light fewer recompiles every material.
    const hidden = [this.rain, ...(this.dust ? [this.dust.mesh] : [this.motes]), this.sparks.mesh, this.spray.points, this.player.body, this.player.boardObj, this.drone.group, ...this.tags]
    const shown = hidden.map((o) => o.visible)
    hidden.forEach((o) => (o.visible = false))
    this.ground.setQuality(0)
    this.tick(0.016, true)
    cube.update(renderer, scene)
    const pm = new THREE.PMREMGenerator(renderer)
    scene.environment = pm.fromCubemap(rt.texture).texture
    scene.environmentIntensity = 1.15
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
    const bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1, luminanceSmoothing: 0.35, intensity: 0.85, radius: 0.78 })
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC })
    const grain = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false })
    grain.blendMode.opacity.value = 0.045
    this.composer.addPass(new EffectPass(cam, bloom, tone, new VignetteEffect({ offset: 0.28, darkness: 0.52 }), grain))
    if (this.tier !== 'low') this.composer.addPass(new EffectPass(cam, new SMAAEffect()))
    renderer.toneMappingExposure = 1.25
  }

  private resize = () => {
    const w = this.host.clientWidth || 1
    const h = this.host.clientHeight || 1
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.s.dpr) * this.dprScale)
    this.composer.setSize(w, h)
    this.cam.aspect = w / h
    this.cam.updateProjectionMatrix()
    const px = this.renderer.getPixelRatio() * (h / 900)
    for (const o of [this.motes, ...this.scenePoints()]) {
      const m = o.material as THREE.ShaderMaterial
      if (m.uniforms?.uPx) m.uniforms.uPx.value = px
    }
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
      if (st.phase !== 'play' || st.panel || st.game || st.map) return
      if (/^(arrow|[wasd ]$)/.test(k)) e.preventDefault()
      this.keys.add(k)
      if (k === ' ' && !e.repeat && !st.driving) this.jump = true
      if (k === 'shift' && !e.repeat && !st.driving) city.set({ board: !st.board })
      if (k === 'e' && !e.repeat) this.interact()
      if (k === 'f' && !e.repeat) this.pulse()
    })
    on(window, 'keyup', (e) => this.keys.delete(e.key.toLowerCase()))
    on(window, 'blur', () => this.keys.clear())
    let id = -1
    let lx = 0
    let ly = 0
    on(el, 'pointerdown', (e) => {
      if (id !== -1) return
      id = e.pointerId
      lx = e.clientX
      ly = e.clientY
      el.setPointerCapture(id)
      ;(document.activeElement as HTMLElement | null)?.blur?.()
    })
    on(el, 'pointermove', (e) => {
      if (e.pointerId !== id) return
      const k = e.pointerType === 'touch' ? 1.7 : 1
      this.rig.drag((e.clientX - lx) * k, (e.clientY - ly) * k)
      lx = e.clientX
      ly = e.clientY
    })
    const up = (e: PointerEvent) => {
      if (e.pointerId === id) id = -1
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

  pressJump() {
    this.jump = true
  }

  interact() {
    const z = city.get().zone
    if (z) this.open(z)
  }

  private open(z: Zone) {
    if (z.kind === 'car') {
      if (this.car) this.leaveCar()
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
  }

  /** Step out beside the car, wherever it was left. */
  leaveCar() {
    const c = this.car
    if (!c) return
    this.car = null
    c.collider.h = 1.3
    const d = c.door()
    this.player.place(d.x, d.z, c.yaw)
    this.rig.vehicle = false
    city.set({ driving: false, zone: null })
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

  setTier(t: Tier) {
    if (t === this.tier) return
    // Feature sets differ in geometry as well as passes, so rebuild from cache.
    localStorage.setItem(QUALITY, t)
    window.location.reload()
  }

  get debug() {
    return { player: this.player, rig: this.rig, scene: this.scene, renderer: this.renderer, zones: this.zones, courier: this.courier, cars: this.cars, physics: this.physics, boids: this.boids, scatter: this.scatter, fleet: this.fleet, dust: this.dust, ms: this.ms, dpr: this.dprScale, U, cam: this.cam, parts: this.parts, keys: this.keys, ground: this.ground, composer: this.composer }
  }

  /* ---- The frame ---- */

  private tick(dt: number, force = false) {
    U.uTime.value += dt
    const t = U.uTime.value
    const p = this.player.pos
    for (const { b, x, z } of this.parts) {
      const d = Math.hypot(p.x - x, p.z - z)
      b.update?.(t, dt, THREE.MathUtils.smoothstep(42 - d, 0, 24))
    }
    this.traffic.update(dt)
    this.maglev.update(dt)
    if (force) return
    const st = city.get()
    for (const tag of this.tags) {
      const d = tag.position.distanceTo(this.cam.position)
      tag.scale.setScalar(THREE.MathUtils.clamp(d * 0.17, 5, 15))
      tag.rotation.y = Math.atan2(this.cam.position.x - tag.position.x, this.cam.position.z - tag.position.z)
    }

    const busy = st.phase !== 'play' || !!st.panel || !!st.game || st.map || st.race.state === 'count'
    const k = this.keys
    const ax = (k.has('d') || k.has('arrowright') ? 1 : 0) - (k.has('a') || k.has('arrowleft') ? 1 : 0)
    const ay = (k.has('w') || k.has('arrowup') ? 1 : 0) - (k.has('s') || k.has('arrowdown') ? 1 : 0)
    const input = busy ? { x: 0, y: 0 } : { x: ax || this.stick.x, y: ay || this.stick.y }
    for (const c of this.cars) {
      const mine = c === this.car
      c.update(dt, mine ? { ...input, brake: !busy && (k.has(' ') || this.handbrake) } : null, this.spray)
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
      const still = Math.abs(this.car.speed) < 4 && !busy ? EXIT : null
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
    if (st.phase === 'intro' || this.intro > 0) {
      // A slow push up the boulevard until you say start.
      this.intro = st.phase === 'intro' ? 1 : Math.max(0, this.intro - dt * 0.6)
      const s = Math.sin(t * 0.06)
      this.rig.shot = st.phase === 'intro' ? { x: 0, y: 8.5, z: -20, from: new THREE.Vector3(2.4 + s * 3, 3.1 + Math.sin(t * 0.09) * 0.8, 60) } : null
    }
    this.rig.update(dt, this.player, aspect)
    if (this.inset !== this.insetWant) {
      this.inset = Math.abs(this.insetWant - this.inset) < 0.5 ? this.insetWant : this.inset + (this.insetWant - this.inset) * (1 - Math.exp(-7 * dt))
      const w = this.host.clientWidth
      const h = this.host.clientHeight
      if (this.inset) this.cam.setViewOffset(w, h, this.inset / 2, 0, w, h)
      else this.cam.clearViewOffset()
    }

    this.view.set(this.cam)
    for (const s of this.scatter) s.update(this.view)
    this.fleet?.commit(this.view)
    this.physics?.cull(this.view)
    this.boids.cull(this.view)

    // Shadows and the few real lights follow the walker.
    const snap = 2
    const kx = Math.round(p.x / snap) * snap
    const kz = Math.round(p.z / snap) * snap
    this.key.target.position.set(kx, 0, kz)
    this.key.position.set(kx - 46, 78, kz + 40)
    this.poolSpots.sort((a, b) => a.p.distanceToSquared(p) / a.w - b.p.distanceToSquared(p) / b.w)
    this.pool.forEach((l, i) => {
      if (i === 0 && this.car) {
        // The headlights: one real light, thrown ahead of the bonnet.
        const c = this.car
        l.position.set(c.pos.x + Math.sin(c.yaw) * 6.5, c.pos.y + 1.5, c.pos.z + Math.cos(c.yaw) * 6.5)
        l.color.set('#dfe8ff')
        l.intensity = damp(l.intensity, 26, 5, dt)
        return
      }
      const s = this.poolSpots[i]
      if (!s) return
      l.position.lerp(s.p, Math.min(1, dt * 5))
      l.color.lerp(s.c, Math.min(1, dt * 5))
      l.intensity += (s.w * 2.1 - l.intensity) * Math.min(1, dt * 4)
    })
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

    this.boids.update(dt)

    // Wet streets answer back: a few drops a step, a crown of them on landing.
    const drops = p.landed ? Math.min(34, Math.round(p.landed * 5)) : p.stepped ? 5 : board && p.speed > 6 && Math.random() < dt * p.speed * 4 ? 1 : 0
    for (let i = 0; i < drops; i++) {
      const a = Math.random() * 6.283
      const out = p.landed ? 1.1 + Math.random() * 1.6 : 0.35 + Math.random() * 0.5
      this.spray.emit(p.pos.x + Math.cos(a) * 0.14, p.pos.y + 0.04, p.pos.z + Math.sin(a) * 0.14, Math.cos(a) * out + p.vel.x * 0.3, 0.6 + Math.random() * (p.landed ? 1.7 : 0.7), Math.sin(a) * out + p.vel.z * 0.3)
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
    this.tick(dt)
    this.renderer.info.reset()
    // Transforms are settled once a frame here, not again in every pass.
    this.scene.updateMatrixWorld()
    this.ground.reflect(this.renderer, this.scene, this.cam)
    this.composer.render(dt)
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
      hit: this.hit,
      pulse: this.pulsed,
      target: this.courier.active ? this.courier.target() : null,
    }
    this.hit = 0
    this.pulsed = false
    this.frame.forEach((fn) => fn(f))
  }

  /** Trade resolution for smoothness, then give it back if there is room. */
  private govern(ms: number) {
    if (ms > 250) return
    this.ms += (ms - this.ms) * 0.06
    if (++this.frames < 90) return
    if (this.ms > 24) this.slow++
    else this.slow = 0
    if (this.ms < 13) this.fast++
    else this.fast = 0
    if (this.slow > 50) {
      this.slow = 0
      if (this.tried && this.ms > this.tried.ms * 0.94) {
        // Fewer pixels made no difference, so pixels are not the problem. Put them back.
        this.dprScale = this.tried.scale
        this.pixelsHelp = false
        this.resize()
      }
      this.tried = null
      if (this.pixelsHelp && this.dprScale > 0.55) {
        this.tried = { ms: this.ms, scale: this.dprScale }
        this.dprScale = Math.max(0.55, this.dprScale - 0.12)
        this.resize()
      } else if (!this.trimmed) {
        // The reflection draws the city a second time. It is the first thing to go.
        this.trimmed = true
        this.ground.setQuality(0)
      } else if (this.ao?.enabled) this.ao.enabled = false
    } else if (this.fast > 400 && this.dprScale < 1) {
      this.dprScale = Math.min(1, this.dprScale + 0.1)
      this.fast = 0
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
