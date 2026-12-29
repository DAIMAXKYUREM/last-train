import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { HONOURS, PAPERS, PROJECTS, SKILLS } from '@/lib/resume'
import { placeById } from '../places'
import { Batch, shell, sweep } from './batch'
import { canvasTex, holoMat, screenMat, textCanvas } from './holo'
import { facing, terminal, toWorld, type Built, type Collider, type Ctx, type Zone } from './kit'
import { makeBeam, makeDiffusion } from './particles'
import { FOG_GLSL } from './fog'
import { patchPBR } from './pbr'
import { glow, rng, U } from './shared'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const TAU = Math.PI * 2

/** Build in local space (front = +z), then turn the whole thing to the plaza. */
function frame(ctx: Ctx, fn: (b: Batch, group: THREE.Group, zone: (lx: number, lz: number, z: Omit<Zone, 'x' | 'z' | 'r'>, icon: 'read' | 'play' | 'go', r?: number) => void, solid: (c: Collider) => void) => Partial<Built> | void): Built {
  const { place, mats } = ctx
  const rot = facing(place)
  const group = new THREE.Group()
  const b = new Batch()
  const zones: Zone[] = []
  const colliders: Collider[] = []
  const world = new Batch()
  const icons: THREE.Mesh[] = []
  const extra = fn(
    b,
    group,
    (lx, lz, z, icon, r = 2.7) => {
      const w = toWorld(place, lx, lz)
      zones.push({ ...z, x: w.x, z: w.z, r })
      icons.push(terminal(world, w, rot, place.accent, icon))
      colliders.push({ t: 'circle', x: w.x, z: w.z, r: 0.42, h: 1.4 })
    },
    (c) => {
      const w = toWorld(place, c.x, c.z)
      colliders.push(c.t === 'circle' ? { ...c, x: w.x, z: w.z } : { ...c, x: w.x, z: w.z, rot: c.rot + rot })
    },
  )
  group.add(b.build(mats))
  group.position.set(place.x, 0, place.z)
  group.rotation.y = rot
  const root = new THREE.Group()
  root.add(group, world.build(mats), ...icons)
  const upd = extra?.update
  return {
    group: root,
    colliders,
    zones,
    lights: extra?.lights ?? [],
    noMirror: [...(extra?.noMirror ?? []), ...icons],
    update(t, dt, near) {
      for (const i of icons) {
        i.rotation.y = rot + Math.sin(t * 0.7) * 0.35
        i.position.y = 1.95 + Math.sin(t * 1.4) * 0.04
      }
      upd?.(t, dt, near)
    },
  }
}

const L = (ctx: Ctx, lx: number, lz: number, h: number, hex: string, power: number) => {
  const w = toWorld(ctx.place, lx, lz)
  return { x: w.x, z: w.z, h, color: new THREE.Color(hex), power }
}

/** Skills: a core with one gyroscope ring per category, skill names riding on them. */
export function reactor(ctx: Ctx): Built {
  const { place } = ctx
  return frame(ctx, (b, group, zone, solid) => {
    b.cyl('concrete', 6.1, 6.4, 0.5, [0, 0.25, 0], { seg: 96 })
    b.cyl('hull', 5.2, 5.7, 0.55, [0, 0.75, 0], { seg: 96 })
    b.torus('neon', 5.45, 0.03, [0, 0.52, 0], { seg: 160, color: glow(place.accent, 4) })
    b.torus('neon', 4.2, 0.02, [0, 1.035, 0], { seg: 160, color: glow(place.accent, 3) })
    b.cyl('stone', 4.15, 4.15, 0.05, [0, 1.02, 0], { seg: 96 })
    // Six arms cradle the core without touching it.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU
      const c = Math.cos(a)
      const s = Math.sin(a)
      const curve = new THREE.CatmullRomCurve3([V(c * 4.9, 0.9, s * 4.9), V(c * 5.3, 2.6, s * 5.3), V(c * 4.4, 4.3, s * 4.4), V(c * 2.7, 5.1, s * 2.7)])
      b.add('hull', sweep(curve, 0.34, 0.62, 48))
      const inner = new THREE.CatmullRomCurve3([V(c * 4.66, 1.1, s * 4.66), V(c * 5.02, 2.6, s * 5.02), V(c * 4.18, 4.14, s * 4.18), V(c * 2.62, 4.88, s * 2.62)])
      b.add('neon', new THREE.TubeGeometry(inner, 48, 0.024, 6), { color: glow(place.accent, 4.2) })
      b.cyl('metal', 0.16, 0.24, 0.55, [c * 2.6, 5.12, s * 2.6], { rot: [0, -a, Math.PI / 2 - 0.4] })
      b.box('metal', [0.7, 0.16, 0.5], [c * 5.25, 1.04, s * 5.25], { rot: [0, -a, 0] })
    }
    const core = new THREE.Mesh(
      new THREE.SphereGeometry(1.55, 128, 96),
      new THREE.ShaderMaterial({
        uniforms: { uTime: U.uTime, uCol: { value: new THREE.Color(place.accent) } },
        vertexShader: `varying vec3 vN, vV, vP; void main() { vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; gl_Position = projectionMatrix * mv; }`,
        fragmentShader: `varying vec3 vN, vV, vP; uniform float uTime; uniform vec3 uCol;
          float f(vec3 p) { return sin(p.x * 3.1 + sin(p.y * 2.7 + uTime * 0.9) * 1.7) * sin(p.y * 3.7 - uTime * 1.3 + sin(p.z * 2.9)) * sin(p.z * 3.3 + uTime * 0.7); }
          void main() { float fr = 1.0 - max(dot(normalize(vN), normalize(vV)), 0.0); float n = f(vP * 1.4) + 0.5 * f(vP * 3.1 + 2.0); float veins = smoothstep(0.13, 0.0, abs(n));
            gl_FragColor = vec4(uCol * (0.35 + veins * 3.6 + pow(max(fr, 0.0), 2.4) * 4.2) + vec3(1.0) * veins * veins * 1.2, 1.0); }`,
      }),
    )
    core.position.y = 6.6
    group.add(core)

    const rings: { g: THREE.Group; axis: THREE.Vector3; speed: number; tags: THREE.Object3D[] }[] = []
    SKILLS.forEach((cat, i) => {
      const R = 2.65 + i * 0.62
      const rb = new Batch()
      rb.torus('metal', R, 0.055, [0, 0, 0], { seg: 200, tube: 14 })
      rb.torus('neon', R, 0.014, [0, 0.062, 0], { seg: 200, tube: 6, color: glow(place.accent, 3) })
      const g = rb.build(ctx.mats)
      g.position.y = 6.6
      g.rotation.set(0.35 + i * 0.52, i * 1.1, 0)
      const holder = new THREE.Group()
      holder.position.y = 6.6
      group.add(g)
      const tags = cat.items.map((name, k) => {
        const c = textCanvas([{ text: name, size: 46, weight: 600 }], { w: 640, pad: 8 })
        const m = new THREE.Mesh(new THREE.PlaneGeometry(2.7, (2.7 * c.height) / c.width), holoMat(canvasTex(c), 1.9, { far: 40 }))
        m.userData.k = (k / cat.items.length) * TAU
        m.userData.r = R + 0.32
        group.add(m)
        return m
      })
      rings.push({ g, axis: V(Math.sin(i * 2.1), 0.35, Math.cos(i * 1.3)).normalize(), speed: (0.13 + i * 0.022) * (i % 2 ? -1 : 1), tags })
    })
    const beam = makeBeam(new THREE.Color(place.accent), 1.1, 0.5, 90, 0.32)
    beam.position.y = 8
    group.add(beam)
    solid({ t: 'circle', x: 0, z: 0, r: 6.35, h: 9 })
    zone(0, 8.6, { id: 'reactor', label: 'Skills', kind: 'place', target: 'reactor' }, 'read')

    const p = V(0, 0, 0)
    const qz = new THREE.Quaternion()
    return {
      lights: [L(ctx, 0, 0, 7, place.accent, 26), ...[0, 1, 2, 3, 4, 5].map((i) => L(ctx, Math.cos((i / 6) * TAU) * 9, Math.sin((i / 6) * TAU) * 9, 2.4, place.accent, 5))],
      noMirror: [beam, ...rings.flatMap((r) => r.tags)],
      update(t, dt) {
        core.scale.setScalar(1 + Math.sin(t * 1.7) * 0.018)
        for (const r of rings) {
          r.g.rotateOnWorldAxis(r.axis, r.speed * dt)
          r.g.getWorldQuaternion(qz)
          for (const tag of r.tags) {
            const a = tag.userData.k + t * r.speed * 0.6
            p.set(Math.cos(a) * tag.userData.r, 0, Math.sin(a) * tag.userData.r).applyQuaternion(r.g.quaternion)
            tag.position.set(p.x, 6.6 + p.y, p.z)
          }
        }
      },
    }
  })
}

/** HANA: a flower whose stamen is a voice, one metal disc per moment of speech. */
export function hana(ctx: Ctx): Built {
  const { place } = ctx
  return frame(ctx, (b, group, zone, solid) => {
    b.cyl('concrete', 9.6, 10, 0.35, [0, 0.175, 0], { seg: 128 })
    b.cyl('stone', 9.1, 9.1, 0.06, [0, 0.37, 0], { seg: 128 })
    b.torus('neon', 9.72, 0.025, [0, 0.36, 0], { seg: 200, color: glow(place.accent, 4) })

    // Two whorls of petals: thin, veined, lit through from the voice inside.
    const petalMat = patchPBR(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.42, metalness: 0, clearcoat: 0.55, clearcoatRoughness: 0.18, vertexColors: true }), 'petal', (shader) => {
      shader.vertexShader = shader.vertexShader.replace('varying vec3 vWP;', 'varying vec3 vWP;\nvarying vec2 vPet;').replace('#include <fog_vertex>', '#include <fog_vertex>\nvPet = uv;')
      shader.fragmentShader = shader.fragmentShader
        .replace('varying vec3 vWP;', 'varying vec3 vWP;\nvarying vec2 vPet;\nfloat petalVein;')
        .replace(
          '#include <map_fragment>',
          /* glsl */ `
          float across = abs(vPet.x - 0.5) * 2.0;
          // Veins leave the midrib at an angle and thin out towards the edge.
          float run = (vPet.y - across * 0.16) * 30.0;
          float aw = fwidth(run) + 0.02;
          petalVein = (1.0 - smoothstep(0.05, 0.05 + aw, abs(fract(run) - 0.5))) * smoothstep(1.0, 0.25, across) * smoothstep(0.55, 0.12, aw);
          vec3 deep = vec3(0.20, 0.018, 0.055), mid = vec3(0.62, 0.13, 0.22), tip = vec3(0.86, 0.60, 0.62);
          diffuseColor.rgb *= mix(mix(deep, mid, smoothstep(0.0, 0.5, vPet.y)), tip, smoothstep(0.45, 1.0, vPet.y));
          diffuseColor.rgb *= 1.0 - 0.45 * petalVein;`,
        )
        .replace(
          '#include <emissivemap_fragment>',
          /* glsl */ `
          vec3 eyeW = normalize(cameraPosition - vWP);
          vec3 nW = inverseTransformDirection(normal, viewMatrix);
          float thin = pow(max(1.0 - abs(dot(nW, eyeW)), 0.0), 2.0);
          float edge = smoothstep(0.90, 0.985, across);
          float voice = pow(0.5 + 0.5 * sin(vPet.y * 6.0 - uTime * 2.2), 6.0);
          totalEmissiveRadiance += vec3(1.0, 0.22, 0.34) * (0.012 + 0.16 * thin * vPet.y + petalVein * (0.05 + 0.5 * voice) + edge * (0.25 + 1.6 * voice));`,
        )
    })
    const petals: THREE.BufferGeometry[] = []
    for (const [count, r0, height, spread, off] of [[7, 3.4, 9.6, 8.4, 0], [7, 2.6, 13.5, 4.9, 0.5]] as const)
      for (let i = 0; i < count; i++) {
        const a = ((i + off) / count) * TAU + Math.PI / 2 + Math.PI / count
        const petal = (u: number, v: number, o: THREE.Vector3) => {
          const across = (u - 0.5) * 2
          const width = Math.sin(Math.pow(v, 0.72) * Math.PI * 0.93 + 0.17) * 2.7
          const out = r0 + spread * (Math.pow(v, 1.9) * 0.9 + v * 0.1)
          const y = 0.3 + height * Math.sin(v * Math.PI * 0.56) - Math.pow(v, 6) * 1.6
          const cup = across * across * width * 0.34
          const ang = a + (across * width) / Math.max(out, 2.2)
          const rad = out - cup
          o.set(Math.cos(ang) * rad, y + across * across * 0.5 * v, Math.sin(ang) * rad)
        }
        const g = shell(petal, 28, 56, 0.05)
        const uv = new Float32Array(g.attributes.position.count * 2)
        // Front and back faces are the same grid twice.
        for (let k = 0; k < uv.length / 2; k++) uv.set([(k % 29) / 28, (Math.floor(k / 29) % 57) / 56], k * 2)
        g.setAttribute('uv', new THREE.BufferAttribute(uv, 2))
        petals.push(g)
        const rib: THREE.Vector3[] = []
        for (let k = 0; k <= 40; k++) {
          const o = V(0, 0, 0)
          petal(0.5, 0.04 + (k / 40) * 0.93, o)
          o.multiply(V(0.985, 1, 0.985)).add(V(0, 0.06, 0))
          rib.push(o)
        }
        b.add('neon', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rib), 80, 0.022, 6), { color: glow(place.accent, 3.4) })
      }

    const bloom = mergeGeometries(petals)!
    if (!bloom.attributes.color) bloom.setAttribute('color', new THREE.BufferAttribute(new Float32Array(bloom.attributes.position.count * 3).fill(1), 3))
    const flower = new THREE.Mesh(bloom, petalMat)
    flower.castShadow = flower.receiveShadow = true
    group.add(flower)

    // The voice. Disc radius is a speech envelope: syllables, words, pauses.
    const N = 150
    const env = (i: number) => {
      const x = i * 0.105
      const word = Math.max(0, Math.sin(x * 0.92 + 0.4)) ** 0.6
      const syl = 0.55 + 0.45 * Math.sin(x * 4.1 + Math.sin(x * 1.7))
      return 0.32 + 1.95 * word * syl * (0.75 + 0.25 * Math.sin(x * 11.0)) * (1 - i / N) ** 0.35
    }
    const profile = [
      [0.0, -0.09], [0.9, -0.09], [0.985, -0.06], [1.0, 0], [0.985, 0.06], [0.9, 0.09], [0.0, 0.09],
    ].map(([x, y]) => new THREE.Vector2(x, y))
    const discs = new THREE.InstancedMesh(new THREE.LatheGeometry(profile, 72), ctx.mats.metal, N)
    const rims = new THREE.InstancedMesh(
      new THREE.TorusGeometry(1.005, 0.018, 6, 96).rotateX(Math.PI / 2),
      new THREE.ShaderMaterial({
        uniforms: { uTime: U.uTime, uCol: { value: new THREE.Color(place.accent) } },
        vertexShader: `varying float vY; varying vec3 vW; void main() { vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vW = w.xyz; vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `varying float vY; varying vec3 vW; uniform float uTime; uniform vec3 uCol; ${FOG_GLSL}
          void main() { float w = pow(0.5 + 0.5 * sin(vY * 0.42 - uTime * 2.6), 5.0) + 0.6 * pow(0.5 + 0.5 * sin(vY * 0.17 - uTime * 1.1 + 2.0), 9.0);
            vec4 f = cityFog(vW, cameraPosition); gl_FragColor = vec4(mix(mix(uCol, vec3(1.0, 0.86, 0.8), w * 0.5) * (0.7 + 6.5 * w), f.rgb, f.a * 0.7), 1.0); }`,
      }),
      N,
    )
    const m = new THREE.Matrix4()
    const white = new THREE.Color(1, 1, 1)
    for (let i = 0; i < N; i++) {
      const r = env(i)
      m.makeScale(r, 1.25, r).setPosition(0, 3 + i * 0.36, 0)
      discs.setMatrixAt(i, m)
      discs.setColorAt(i, white)
      rims.setMatrixAt(i, m)
    }
    const colAttr = new Float32Array(discs.geometry.attributes.position.count * 3).fill(0.62)
    discs.geometry.setAttribute('color', new THREE.BufferAttribute(colAttr, 3))
    discs.castShadow = true
    discs.computeBoundingSphere()
    rims.computeBoundingSphere()
    group.add(discs, rims)
    b.cyl('neon', 0.1, 0.1, 54, [0, 29, 0], { seg: 12, color: glow(place.accent, 5) })
    b.cyl('hull', 1.5, 2.1, 2.6, [0, 1.6, 0], { seg: 64 })
    b.cyl('metal', 0.03, 0.12, 9, [0, 61, 0])
    const beam = makeBeam(new THREE.Color(place.accent), 4, 1.4, 60, 0.13)
    beam.position.y = 4
    group.add(beam)

    solid({ t: 'circle', x: 0, z: 0, r: 5.2, h: 60 })
    zone(-2.6, 12.2, { id: 'hana', label: 'HANA Health', kind: 'place', target: 'hana' }, 'read')
    zone(2.6, 12.2, { id: 'hana-game', label: 'Play Trust or Flag', kind: 'game', target: 'trust' }, 'play')
    return {
      lights: [L(ctx, 0, 0, 9, place.accent, 26), ...[0, 1, 2, 3, 4, 5, 6].map((i) => L(ctx, Math.cos((i / 7) * TAU) * 10, Math.sin((i / 7) * TAU) * 10, 2.6, place.accent, 5))],
      noMirror: [beam],
    }
  })
}

function tissueTargets(n: number) {
  const r = rng(404)
  const A = new Float32Array(n * 3)
  const B = new Float32Array(n * 3)
  const C = new Float32Array(n * 3)
  // A: colon crypts, ring upon ring of cells seen end-on.
  const crypts: [number, number, number][] = []
  for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) crypts.push([(i + (j & 1) * 0.5) * 0.42, j * 0.37, 0.15 + r() * 0.04])
  // B: a packed cluster of cells, each with its nucleus.
  const cells: [number, number, number, number][] = []
  while (cells.length < 46) {
    const p: [number, number, number, number] = [r() * 1.6 - 0.8, r() * 1.6 - 0.8, r() * 1.6 - 0.8, 0.15 + r() * 0.08]
    if (Math.hypot(p[0], p[1], p[2]) < 0.8 && cells.every((c) => Math.hypot(c[0] - p[0], c[1] - p[1], c[2] - p[2]) > (c[3] + p[3]) * 0.86)) cells.push(p)
    else if (r() < 0.002) break
  }
  for (let i = 0; i < n; i++) {
    const [cx, cy, cr] = crypts[Math.floor(r() * crypts.length)]
    const a = r() * TAU
    const wall = r() < 0.72
    const rr = wall ? cr * (0.92 + 0.12 * r() + 0.09 * Math.sin(a * 11)) : cr * Math.sqrt(r()) * 0.5
    A.set([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr, (r() - 0.5) * 1.5 * (wall ? 1 : 0.5)], i * 3)

    const c = cells[Math.floor(r() * cells.length)]
    const u = r() * 2 - 1
    const th = r() * TAU
    const s = Math.sqrt(1 - u * u)
    const rad = c[3] * (r() < 0.62 ? 1 : 0.34 * Math.cbrt(r()))
    B.set([c[0] + s * Math.cos(th) * rad, c[1] + s * Math.sin(th) * rad, c[2] + u * rad], i * 3)

    // C: smooth muscle, wavy bundles of fibre.
    const f = Math.floor(r() * 130)
    const fx = ((f * 0.618) % 1) * 1.8 - 0.9
    const fy = ((f * 0.381) % 1) * 1.8 - 0.9
    const z = r() * 1.9 - 0.95
    C.set([fx + Math.sin(z * 4 + fy * 2) * 0.13 + (r() - 0.5) * 0.024, fy + Math.cos(z * 3.1 + fx * 3) * 0.09 + (r() - 0.5) * 0.024, z], i * 3)
  }
  return [A, B, C]
}

/** C1X: a glass cube where static keeps resolving into tissue. */
export function c1x(ctx: Ctx): Built {
  const { place } = ctx
  return frame(ctx, (b, group, zone, solid) => {
    const S = 5.4
    const Y = 8.6
    b.box('concrete', [15.5, 0.4, 15.5], [0, 0.2, 0], { r: 0.12 })
    b.box('hull', [13, 0.5, 13], [0, 0.62, 0], { r: 0.1 })
    for (const s of [-1, 1]) {
      b.box('neon', [13.02, 0.03, 0.03], [0, 0.42, s * 6.55], { color: glow(place.accent, 5) })
      b.box('neon', [0.03, 0.03, 13.02], [s * 6.55, 0.42, 0], { color: glow(place.accent, 5) })
    }
    // Four splayed legs, a frame of twelve beams, corner knuckles, cross-ties.
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        b.add('hull', sweep(new THREE.CatmullRomCurve3([V(sx * 6, 0.8, sz * 6), V(sx * 5.9, 1.9, sz * 5.9), V(sx * S, Y - S, sz * S)]), 0.6, 0.6, 24))
        b.box('metal', [1.3, 0.3, 1.3], [sx * 6, 0.98, sz * 6], { r: 0.08 })
      }
    const corners: THREE.Vector3[] = []
    for (const x of [-S, S]) for (const y of [-S, S]) for (const z of [-S, S]) corners.push(V(x, Y + y, z))
    for (const c of corners) {
      b.box('metal', [0.86, 0.86, 0.86], [c.x, c.y, c.z], { r: 0.14 })
      b.box('neon', [0.3, 0.02, 0.3], [c.x, c.y + (c.y > Y ? 0.44 : -0.44), c.z], { color: glow(place.accent, 6) })
    }
    for (let i = 0; i < 8; i++)
      for (let j = i + 1; j < 8; j++) {
        const d = corners[i].clone().sub(corners[j])
        if ((Math.abs(d.x) > 0.1 ? 1 : 0) + (Math.abs(d.y) > 0.1 ? 1 : 0) + (Math.abs(d.z) > 0.1 ? 1 : 0) !== 1) continue
        const mid = corners[i].clone().add(corners[j]).multiplyScalar(0.5)
        const size: [number, number, number] = [Math.max(Math.abs(d.x), 0.42), Math.max(Math.abs(d.y), 0.42), Math.max(Math.abs(d.z), 0.42)]
        b.box('hull', size, [mid.x, mid.y, mid.z], { r: 0.07 })
        const inward = V(-Math.sign(mid.x) * (Math.abs(d.x) > 0.1 ? 0 : 1), -Math.sign(mid.y - Y) * (Math.abs(d.y) > 0.1 ? 0 : 1), -Math.sign(mid.z) * (Math.abs(d.z) > 0.1 ? 0 : 1)).multiplyScalar(0.23)
        const strip = size.map((v) => (v > 1 ? v * 0.93 : 0.03)) as [number, number, number]
        b.box('neon', strip, [mid.x + inward.x, mid.y + inward.y, mid.z + inward.z], { color: glow(place.accent, 4) })
      }
    // Glass, in a three by three grid of panes with thin mullions.
    for (const s of [-1, 1])
      for (let i = -1; i <= 1; i++) {
        for (const k of [-0.5, 0.5]) {
          b.box('metal', [0.05, S * 2, 0.05], [k * 3.5, Y, s * S], { r: 0.01 })
          b.box('metal', [0.05, S * 2, 0.05], [s * S, Y, k * 3.5], { r: 0.01 })
          b.box('metal', [S * 2, 0.05, 0.05], [0, Y + k * 3.5, s * S], { r: 0.01 })
          b.box('metal', [0.05, 0.05, S * 2], [s * S, Y + k * 3.5, 0], { r: 0.01 })
        }
      }
    const glass = new THREE.Mesh(new THREE.BoxGeometry(S * 2, S * 2, S * 2), ctx.mats.glass)
    glass.position.y = Y
    group.add(glass)
    const cloud = makeDiffusion(Math.round(60000 * ctx.detail), tissueTargets(Math.round(60000 * ctx.detail)), new THREE.Color(place.accent), S - 0.5)
    cloud.position.y = Y
    group.add(cloud)
    solid({ t: 'box', x: 0, z: 0, hw: 7.75, hd: 7.75, rot: 0, h: 15 })
    zone(-2.4, 10.6, { id: 'c1x', label: 'C1X', kind: 'place', target: 'c1x' }, 'read')
    zone(2.4, 10.6, { id: 'c1x-game', label: 'Play Denoise', kind: 'game', target: 'denoise' }, 'play')
    let sigma = 1
    return {
      lights: [L(ctx, 0, 0, 8, place.accent, 30), L(ctx, 0, 9, 3, place.accent, 8), L(ctx, 9, 0, 3, place.accent, 8), L(ctx, -9, 0, 3, place.accent, 8)],
      update(t) {
        // Fourteen seconds a shape: long denoise, hold, quick re-noise.
        const cyc = t / 14
        const k = cyc % 1
        const target = k < 0.55 ? 1 - k / 0.55 : k < 0.88 ? 0 : (k - 0.88) / 0.12
        sigma = target * target * (3 - 2 * target)
        cloud.material.uniforms.uSigma.value = sigma
        cloud.material.uniforms.uMix.value = Math.floor(cyc) % 3
        cloud.rotation.y = t * 0.11
      },
    }
  })
}

/** NIT: a geodesic dome holding an embedding space you can walk into. */
export function nit(ctx: Ctx): Built {
  const { place } = ctx
  return frame(ctx, (b, group, zone, solid) => {
    const R = 11
    b.cyl('concrete', R + 1.1, R + 1.4, 0.24, [0, 0.12, 0], { seg: 128 })
    b.cyl('stone', R - 0.3, R - 0.3, 0.04, [0, 0.25, 0], { seg: 128 })
    const ico = new THREE.IcosahedronGeometry(R, 5).toNonIndexed()
    const pos = ico.attributes.position
    const edges = new Map<string, [THREE.Vector3, THREE.Vector3]>()
    const nodes = new Map<string, THREE.Vector3>()
    const panes: number[] = []
    const lit = rng(31)
    const key = (v: THREE.Vector3) => `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`
    // The doorway faces the plaza.
    const open = (v: THREE.Vector3) => v.z > R * 0.72 && Math.abs(v.x) < 3.3 && v.y < 4.6
    for (let i = 0; i < pos.count; i += 3) {
      const t = [0, 1, 2].map((k) => V(pos.getX(i + k), pos.getY(i + k), pos.getZ(i + k)))
      if (t.some((v) => v.y < -0.2) || t.some(open)) continue
      for (let k = 0; k < 3; k++) {
        const a = t[k]
        const c = t[(k + 1) % 3]
        const ka = key(a)
        const kc = key(c)
        nodes.set(ka, a)
        edges.set(ka < kc ? `${ka}|${kc}` : `${kc}|${ka}`, [a, c])
      }
      if (lit() < 0.12) {
        const g = new THREE.BufferGeometry().setFromPoints(t.map((v) => v.clone().multiplyScalar(0.985)))
        g.computeVertexNormals()
        b.add('neon', g, { color: glow(place.accent, 0.14 + lit() * 0.35) })
      } else t.forEach((v) => panes.push(v.x, v.y, v.z))
    }
    for (const [a, c] of edges.values()) b.bar('metal', a, c, 0.055, undefined, 8)
    for (const n of nodes.values()) b.add('hull', new THREE.SphereGeometry(0.15, 14, 10), { at: [n.x, n.y, n.z] })
    const pg = new THREE.BufferGeometry()
    pg.setAttribute('position', new THREE.Float32BufferAttribute(panes, 3))
    pg.computeVertexNormals()
    group.add(new THREE.Mesh(pg, ctx.mats.glass))
    // Portal
    const arch = new THREE.CatmullRomCurve3([V(-3.5, 0, R * 0.93), V(-3.45, 3.3, R * 0.92), V(-2, 5.05, R * 0.86), V(2, 5.05, R * 0.86), V(3.45, 3.3, R * 0.92), V(3.5, 0, R * 0.93)])
    b.add('hull', sweep(arch, 0.7, 0.5, 80))
    b.add('neon', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(arch.points.map((p) => p.clone().multiply(V(0.92, 0.97, 1)))), 80, 0.03, 6), { color: glow(place.accent, 5) })

    // Classes as clusters in embedding space. One was never seen in training;
    // it is found by drawing lines to the classes it shares attributes with.
    const r = rng(8)
    const pts: number[] = []
    const cols: number[] = []
    const centres: THREE.Vector3[] = []
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * TAU * 1.62
      centres.push(V(Math.cos(a) * (2.4 + (k % 3) * 1.5), 3 + ((k * 37) % 50) / 10, Math.sin(a) * (2.4 + (k % 3) * 1.5)))
    }
    const seen = new THREE.Color('#8fb7c9')
    const unseen = glow(place.accent, 1.5)
    centres.forEach((c, k) => {
      for (let i = 0; i < 420; i++) {
        const g = () => (r() + r() + r() + r() - 2) * 0.55
        pts.push(c.x + g(), c.y + g(), c.z + g())
        const col = k === 0 ? unseen : seen
        cols.push(col.r, col.g, col.b)
      }
    })
    const emb = new THREE.BufferGeometry()
    emb.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    emb.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3))
    const cloud = new THREE.Group()
    cloud.add(new THREE.Points(emb, new THREE.PointsMaterial({ size: 0.075, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })))
    const lines: number[] = []
    for (const k of [2, 4, 5, 7]) lines.push(...centres[0].toArray(), ...centres[k].toArray())
    const lg = new THREE.BufferGeometry()
    lg.setAttribute('position', new THREE.Float32BufferAttribute(lines, 3))
    cloud.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: glow(place.accent, 1.6), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending })))
    group.add(cloud)
    b.cyl('hull', 1.6, 2, 0.7, [0, 0.55, 0], { seg: 64 })
    b.torus('neon', 1.62, 0.03, [0, 0.92, 0], { seg: 96, color: glow(place.accent, 5) })
    solid({ t: 'circle', x: 0, z: 0, r: 2.05, h: 1 })
    for (let i = 0; i < 40; i++) {
      const a = (i / 40) * TAU
      const x = Math.cos(a) * R
      const z = Math.sin(a) * R
      if (z > R * 0.72 && Math.abs(x) < 3.3) continue
      solid({ t: 'circle', x, z, r: 0.95, h: 8 })
    }
    zone(0, 3.9, { id: 'nit', label: 'NIT Durgapur', kind: 'place', target: 'nit' }, 'read')
    zone(4.6, 13.2, { id: 'nit-game', label: 'Play Zero-Shot', kind: 'game', target: 'zeroshot' }, 'play')
    return {
      lights: [L(ctx, 0, 0, 5, place.accent, 24), L(ctx, 0, 12, 3, place.accent, 8), L(ctx, 8, 0, 3, '#bfe6ff', 6), L(ctx, -8, 0, 3, '#bfe6ff', 6)],
      update(t) {
        cloud.rotation.y = t * 0.07
      },
    }
  })
}

/** The Archive: one slab per paper, standing in water, pages rising off them. */
export function archive(ctx: Ctx): Built {
  const { place } = ctx
  return frame(ctx, (b, group, zone, solid) => {
    const n = PAPERS.length
    PAPERS.forEach((paper, i) => {
      const a = Math.PI + ((i - (n - 1) / 2) / n) * 2.5
      const R = 9
      const x = Math.sin(a) * R
      const z = Math.cos(a) * R + 2.5
      const rot = a + Math.PI
      const H = 7.4 + (i % 2) * 1.5
      const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, 0, z)
      const place3 = (lx: number, ly: number, lz: number) => m.clone().multiply(new THREE.Matrix4().makeTranslation(lx, ly, lz))
      b.add('stone', new THREE.BoxGeometry(3, H, 0.62), { matrix: place3(0, H / 2, 0) })
      b.add('hull', new THREE.BoxGeometry(3.5, 0.34, 1.2), { matrix: place3(0, 0.17, 0) })
      for (const s of [-1, 1]) {
        b.add('metal', new THREE.BoxGeometry(0.09, H + 0.1, 0.72), { matrix: place3(s * 1.54, H / 2, 0) })
        b.add('neon', new THREE.BoxGeometry(0.022, H - 0.5, 0.022), { matrix: place3(s * 1.46, H / 2, 0.325), color: glow(place.accent, 3) })
      }
      b.add('metal', new THREE.BoxGeometry(3.17, 0.09, 0.72), { matrix: place3(0, H + 0.04, 0) })
      const c = textCanvas(
        [
          { text: paper.status, size: 30, weight: 600, color: '#ffcf87' },
          { text: paper.title, size: 50, weight: 600, color: '#fff3da', gap: 18 },
          { text: paper.venue, size: 33, weight: 400, color: '#e3d2b4', gap: 34 },
          { text: paper.date, size: 33, weight: 400, color: '#e3d2b4' },
        ],
        { w: 640, h: Math.round((640 * (H - 0.8)) / 2.7), align: 'left', pad: 34, valign: 'middle' },
      )
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.7, H - 0.8), holoMat(canvasTex(c), 1.15))
      face.position.set(x, 0, z).add(V(Math.sin(rot) * 0.33, H / 2 + 0.1, Math.cos(rot) * 0.33))
      face.rotation.y = rot
      group.add(face)
      solid({ t: 'box', x, z, hw: 1.75, hd: 0.6, rot, h: H })
      const fx = x + Math.sin(rot) * 2.3
      const fz = z + Math.cos(rot) * 2.3
      zone(fx, fz, { id: `paper-${paper.id}`, label: paper.status === 'Patent application' ? 'Read the patent' : 'Read the paper', kind: 'place', target: 'archive', focus: paper.id }, 'read', 2)
    })
    // Pages, spiralling up out of the pool.
    const count = Math.round(420 * ctx.detail)
    const pg = new THREE.InstancedBufferGeometry()
    const plane = new THREE.PlaneGeometry(0.3, 0.42, 4, 1)
    pg.index = plane.index
    pg.setAttribute('position', plane.attributes.position)
    pg.setAttribute('uv', plane.attributes.uv)
    const sd = new Float32Array(count * 3)
    const r = rng(6)
    for (let i = 0; i < sd.length; i++) sd[i] = r()
    pg.setAttribute('aS', new THREE.InstancedBufferAttribute(sd, 3))
    pg.instanceCount = count
    const pages = new THREE.Mesh(
      pg,
      new THREE.ShaderMaterial({
        side: THREE.DoubleSide,
        uniforms: { uTime: U.uTime, uCol: { value: new THREE.Color(place.accent) } },
        vertexShader: `attribute vec3 aS; uniform float uTime; varying float vL; varying vec2 vUv; varying vec3 vW;
          mat3 ry(float a) { float c = cos(a), s = sin(a); return mat3(c, 0, -s, 0, 1, 0, s, 0, c); }
          mat3 rx(float a) { float c = cos(a), s = sin(a); return mat3(1, 0, 0, 0, c, s, 0, -s, c); }
          void main() {
            float k = fract(aS.x + uTime * (0.012 + 0.012 * aS.y)); vUv = uv;
            float a = aS.z * 6.283 + k * 13.0; float R = mix(2.4, 5.4, pow(k, 1.4)) + (aS.y - 0.5) * 1.5;
            vec3 p = position; p.z += 0.06 * sin(p.x * 14.0 + uTime * 5.0 + aS.x * 40.0);
            mat3 m = ry(a * 1.3 + uTime * 0.4) * rx(uTime * (0.5 + aS.y) + aS.z * 9.0); p = m * p * smoothstep(0.0, 0.06, k) * smoothstep(1.0, 0.82, k);
            vec3 n = m * vec3(0, 0, 1);
            p += vec3(cos(a) * R, 0.6 + k * 26.0, sin(a) * R + 2.5);
            vL = 0.35 + 0.65 * abs(n.y); vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
        fragmentShader: `varying float vL; varying vec2 vUv; varying vec3 vW; uniform vec3 uCol; ${FOG_GLSL}
          void main() { float ln = step(0.45, fract(vUv.y * 9.0)) * step(0.12, vUv.x) * step(vUv.x, 0.88) * step(0.1, vUv.y) * step(vUv.y, 0.9);
            vec4 f = cityFog(vW, cameraPosition); gl_FragColor = vec4(mix(uCol * vL * (0.72 - 0.45 * ln), f.rgb, f.a), 1.0); }`,
      }),
    )
    pages.frustumCulled = false
    group.add(pages)
    const beam = makeBeam(new THREE.Color(place.accent), 4.4, 2.4, 40, 0.22)
    beam.position.set(0, 0, 2.5)
    group.add(beam)
    return {
      lights: [L(ctx, 0, 2.5, 6, place.accent, 26), L(ctx, 0, 12, 3, place.accent, 7), L(ctx, -8, -4, 3, place.accent, 7), L(ctx, 8, -4, 3, place.accent, 7)],
      noMirror: [beam],
    }
  })
}

/** Campus: nested parabolic arches over a colonnade, honours on plinths beneath. */
export function campus(ctx: Ctx): Built {
  const { place } = ctx
  return frame(ctx, (b, group, zone, solid) => {
    b.cyl('concrete', 13.4, 13.8, 0.2, [0, 0.1, 0], { seg: 128 })
    b.torus('neon', 13.45, 0.025, [0, 0.21, 0], { seg: 220, color: glow(place.accent, 4) })
    for (let k = 0; k < 5; k++) {
      const w = 11.4 - k * 1.15
      const h = 24 - k * 2.6
      const twist = (k - 2) * 0.21
      const pts: THREE.Vector3[] = []
      for (let i = 0; i <= 28; i++) {
        const u = (i / 28) * 2 - 1
        const x = u * w
        const y = h * (1 - u * u)
        pts.push(V(x * Math.cos(twist), y, x * Math.sin(twist) - 1.5))
      }
      const curve = new THREE.CatmullRomCurve3(pts)
      b.add(k % 2 ? 'metal' : 'ceramic', sweep(curve, 0.55, 0.95, 200, false, V(Math.sin(twist), 0, Math.cos(twist)).negate()))
      b.add('neon', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => p.clone().multiply(V(0.955, 0.972, 1)))), 200, 0.03, 6), { color: glow(place.accent, 3.6) })
      // The feet lean inwards, so the solid part starts a little inside where they land.
      for (const s of [-1, 1]) solid({ t: 'box', x: s * (w - 0.2) * Math.cos(twist), z: s * (w - 0.2) * Math.sin(twist) - 1.5, hw: 0.62, hd: 0.52, rot: -twist, h: 6 })
    }
    for (let i = 0; i < 17; i++) {
      const a = Math.PI + ((i - 8) / 17) * 3.3
      const x = Math.sin(a) * 12.4
      const z = Math.cos(a) * 12.4
      const h = 5 + 2.4 * Math.sin((i / 16) * Math.PI)
      const m = new THREE.Matrix4().makeRotationY(a).setPosition(x, 0, z)
      b.add('hull', new THREE.BoxGeometry(0.34, h, 1.3), { matrix: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, h / 2, 0)) })
      b.add('neon', new THREE.BoxGeometry(0.03, h - 0.7, 0.03), { matrix: m.clone().multiply(new THREE.Matrix4().makeTranslation(0, h / 2, -0.67)), color: glow('#ffe2b8', 2.6) })
      solid({ t: 'box', x, z, hw: 0.2, hd: 0.68, rot: a, h })
    }
    // Honours: gold for prizes, a lit obelisk for each office held.
    HONOURS.forEach((h, i) => {
      const x = (i - (HONOURS.length - 1) / 2) * 3
      const z = -5.4 - Math.abs(i - 2) * -0.5
      b.cyl('stone', 0.62, 0.72, 1.15, [x, 0.75, z], { seg: 8 })
      b.torus('neon', 0.64, 0.014, [x, 1.33, z], { seg: 64, color: glow(place.accent, 4) })
      if (h.kind === 'award') {
        const cup = [[0, 0], [0.3, 0], [0.31, 0.06], [0.1, 0.12], [0.055, 0.2], [0.06, 0.36], [0.12, 0.42], [0.3, 0.6], [0.37, 0.82], [0.385, 1.02], [0.36, 1.02], [0.34, 0.84], [0.26, 0.64], [0, 0.5]].map(([px, py]) => new THREE.Vector2(px, py))
        b.add('gold', new THREE.LatheGeometry(new THREE.SplineCurve(cup).getPoints(64), 72), { at: [x, 1.33, z] })
        for (const s of [-1, 1]) b.torus('gold', 0.17, 0.028, [x + s * 0.42, 2.12, z], { rot: [0, 0, 0], seg: 48 })
      } else {
        b.add('gold', new THREE.CylinderGeometry(0.02, 0.26, 1.25, 4, 1), { at: [x, 1.96, z], rot: [0, Math.PI / 4, 0] })
      }
      const c = textCanvas([{ text: h.title, size: 44, weight: 600 }, { text: h.detail, size: 30, weight: 400, color: place.accent, gap: 6 }], { w: 640, pad: 10 })
      const tag = new THREE.Mesh(new THREE.PlaneGeometry(2.6, (2.6 * c.height) / c.width), holoMat(canvasTex(c), 1.5, { far: 34 }))
      tag.position.set(x, 3.2, z)
      group.add(tag)
      solid({ t: 'circle', x, z, r: 0.85, h: 2 })
    })
    zone(-1.8, 5.2, { id: 'campus', label: 'Education and leadership', kind: 'place', target: 'campus' }, 'read')
    return {
      lights: [L(ctx, 0, -3, 7, place.accent, 24), L(ctx, 0, 8, 4, '#ffe2b8', 9), ...[-1, 1].map((s) => L(ctx, s * 10, -4, 3, '#ffe2b8', 7))],
    }
  })
}

function projectArt(i: number) {
  const p = PROJECTS[i]
  const hue = ['#ff9a4d', '#ffd08a', '#ff7a5a'][i]
  return textCanvas(
    [
      { text: p.name, size: 92, weight: 600 },
      { text: p.kind, size: 42, weight: 400, color: hue, gap: 8 },
    ],
    {
      w: 1024,
      h: 640,
      align: 'left',
      pad: 56,
      valign: 'bottom',
      bg: '#0b0705',
      draw(c, w, h) {
        const r = rng(i + 3)
        c.strokeStyle = hue
        c.fillStyle = hue
        if (i === 0) {
          // LoreBot: a cyclic graph with state passing round it.
          const nodes = Array.from({ length: 7 }, (_, k) => [w * 0.68 + Math.cos((k / 7) * TAU) * 190, h * 0.36 + Math.sin((k / 7) * TAU) * 150])
          c.lineWidth = 5
          nodes.forEach((n, k) => {
            const m = nodes[(k + 1) % 7]
            c.globalAlpha = 0.75
            c.beginPath()
            c.moveTo(n[0], n[1])
            c.quadraticCurveTo(w * 0.68, h * 0.36, m[0], m[1])
            c.stroke()
            const o = nodes[(k + 3) % 7]
            c.globalAlpha = 0.16
            c.beginPath()
            c.moveTo(n[0], n[1])
            c.lineTo(o[0], o[1])
            c.stroke()
            c.globalAlpha = 1
            c.beginPath()
            c.arc(n[0], n[1], k === 0 ? 24 : 13, 0, TAU)
            c.fill()
          })
        } else if (i === 1) {
          // Telegram: a face found, and the crop drawn round it.
          const cx = w * 0.68
          const cy = h * 0.34
          for (let k = 0; k < 1500; k++) {
            const a = r() * TAU
            const rr = Math.sqrt(r())
            c.globalAlpha = 0.15 + 0.6 * r()
            c.fillRect(cx + Math.cos(a) * 100 * rr, cy + Math.sin(a) * 132 * rr, 4, 4)
          }
          c.globalAlpha = 1
          c.lineWidth = 7
          for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
            c.beginPath()
            c.moveTo(cx + sx * 150, cy + sy * 110)
            c.lineTo(cx + sx * 150, cy + sy * 165)
            c.lineTo(cx + sx * 95, cy + sy * 165)
            c.stroke()
          }
        } else {
          // The Last Train: windows going past.
          for (let k = 0; k < 6; k++) {
            c.globalAlpha = 0.95 - k * 0.13
            c.fillRect(w - 170 - k * 152, 96 + k * 8, 126, 150 - k * 14)
          }
          c.globalAlpha = 0.7
          c.fillRect(0, 306, w, 7)
          for (let k = 0; k < 40; k++) {
            c.globalAlpha = r() * 0.5
            c.fillRect(r() * w, 330 + r() * 60, 60 + r() * 200, 3)
          }
        }
        c.globalAlpha = 1
      },
    },
  )
}

/** The Workshop: three open bays, a wall-sized screen in each. */
export function workshop(ctx: Ctx): Built {
  const { place } = ctx
  return frame(ctx, (b, group, zone, solid) => {
    b.box('concrete', [25.5, 0.16, 9], [0, 0.08, -3.4], { r: 0.05 })
    PROJECTS.forEach((p, i) => {
      const x = (i - 1) * 8.2
      const z = -4.6 + (i === 1 ? -0.9 : 0)
      const yaw = (1 - i) * 0.2
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z)
      const at = (lx: number, ly: number, lz: number, rx = 0) => m.clone().multiply(new THREE.Matrix4().makeRotationX(rx).setPosition(lx, ly, lz))
      for (const s of [-1, 1]) {
        b.add('hull', new THREE.BoxGeometry(0.55, 6.6, 4.6), { matrix: at(s * 3.75, 3.3, 0) })
        b.add('neon', new THREE.BoxGeometry(0.03, 6.2, 0.03), { matrix: at(s * 3.46, 3.2, 2.2), color: glow(place.accent, 4) })
        for (let k = 0; k < 6; k++) b.add('metal', new THREE.BoxGeometry(0.62, 0.09, 4.66), { matrix: at(s * 3.75, 0.8 + k * 1.08, 0) })
      }
      b.add('hull', new THREE.BoxGeometry(8.1, 0.6, 5.4), { matrix: at(0, 6.8, 0.3) })
      b.add('hull', new THREE.BoxGeometry(7.6, 6.6, 0.3), { matrix: at(0, 3.3, -2.2) })
      b.add('neon', new THREE.BoxGeometry(7, 0.05, 0.3), { matrix: at(0, 6.48, 1.6), color: glow('#ffe0bd', 4) })
      b.add('neon', new THREE.BoxGeometry(8.12, 0.05, 0.03), { matrix: at(0, 6.55, 3.01), color: glow(place.accent, 5) })
      for (let k = 0; k < 7; k++) b.add('metal', new THREE.CylinderGeometry(0.05, 0.05, 4.6, 10).rotateX(Math.PI / 2), { matrix: at(-3 + k, 6.38, 0) })
      for (let k = 0; k < 4; k++) b.add('metal', new THREE.CylinderGeometry(0.34, 0.34, 0.5, 32), { matrix: at(-2.7 + k * 1.8, 7.3, 0.2) })
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 4), screenMat(canvasTex(projectArt(i)), 1.7))
      screen.applyMatrix4(at(0, 3.55, -2.02))
      group.add(screen)
      b.add('metal', new THREE.BoxGeometry(6.7, 0.12, 0.2), { matrix: at(0, 1.48, -2) })
      b.add('metal', new THREE.BoxGeometry(6.7, 0.12, 0.2), { matrix: at(0, 5.62, -2) })
      for (const s of [-1, 1]) solid({ t: 'box', x: x + Math.cos(yaw) * s * 3.75, z: z - Math.sin(yaw) * s * 3.75, hw: 0.35, hd: 2.35, rot: yaw, h: 7 })
      solid({ t: 'box', x: x - Math.sin(yaw) * 2.2, z: z - Math.cos(yaw) * 2.2, hw: 3.9, hd: 0.3, rot: yaw, h: 7 })
      const front = V(0, 0, 0.9).applyMatrix4(m)
      zone(front.x, front.z, p.id === 'last-train' ? { id: `project-${p.id}`, label: 'The Last Train', kind: 'place', target: 'workshop', focus: p.id } : { id: `project-${p.id}`, label: p.name, kind: 'place', target: 'workshop', focus: p.id }, 'read', 2.4)
    })
    return {
      lights: [-1, 0, 1].flatMap((i) => [L(ctx, i * 8.2, -3.5, 4, '#ffbd86', 14), L(ctx, i * 8.2, 2.5, 3, place.accent, 6)]),
    }
  })
}

/** Uplink: a dish that never stops looking for someone to talk to. */
export function uplink(ctx: Ctx): Built {
  const { place } = ctx
  return frame(ctx, (b, group, zone, solid) => {
    b.cyl('concrete', 5, 5.4, 0.5, [0, 0.25, -2], { seg: 8 })
    b.cyl('hull', 3.4, 4.3, 1.5, [0, 1.2, -2], { seg: 8 })
    b.torus('neon', 4.42, 0.03, [0, 0.55, -2], { seg: 8, tube: 6, color: glow(place.accent, 5) })
    const H = 21
    const leg = (k: number, y: number) => {
      const w = 2.5 - (y / H) * 1.7
      const a = (k / 4) * TAU + Math.PI / 4
      return V(Math.cos(a) * w, y + 1.9, Math.sin(a) * w - 2)
    }
    for (let k = 0; k < 4; k++)
      for (let i = 0; i < 9; i++) {
        const y0 = (i / 9) * H
        const y1 = ((i + 1) / 9) * H
        b.bar('metal', leg(k, y0), leg(k, y1), 0.12, undefined, 14)
        b.bar('metal', leg(k, y1), leg((k + 1) % 4, y1), 0.055)
        b.bar('metal', leg(k, y0), leg((k + 1) % 4, y1), 0.045)
        b.bar('metal', leg((k + 1) % 4, y0), leg(k, y1), 0.045)
        if (i % 3 === 2) b.add('neon', new THREE.SphereGeometry(0.1, 12, 8), { at: leg(k, y1).toArray() as [number, number, number], color: glow('#ff4a3d', 5) })
      }
    b.cyl('hull', 1.5, 1.2, 1.2, [0, H + 2.4, -2], { seg: 48 })
    const dish = new Batch()
    const prof: THREE.Vector2[] = []
    for (let i = 0; i <= 40; i++) prof.push(new THREE.Vector2((i / 40) * 5.2, Math.pow(i / 40, 2) * 1.75))
    for (let i = 40; i >= 0; i--) prof.push(new THREE.Vector2((i / 40) * 5.2, Math.pow(i / 40, 2) * 1.75 - 0.1))
    dish.add('ceramic', new THREE.LatheGeometry(prof, 128))
    dish.torus('metal', 5.2, 0.07, [0, 1.72, 0], { seg: 160 })
    dish.torus('neon', 5.29, 0.02, [0, 1.72, 0], { seg: 160, tube: 6, color: glow(place.accent, 5) })
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU
      const rib = new THREE.CatmullRomCurve3([0.1, 0.35, 0.65, 1].map((k) => V(Math.cos(a) * 5.2 * k, k * k * 1.75 - 0.2, Math.sin(a) * 5.2 * k)))
      dish.add('metal', new THREE.TubeGeometry(rib, 20, 0.05, 6))
    }
    for (let i = 0; i < 3; i++) dish.bar('metal', V(Math.cos((i / 3) * TAU) * 4.4, 1.25, Math.sin((i / 3) * TAU) * 4.4), V(0, 4.1, 0), 0.05)
    dish.cyl('hull', 0.42, 0.3, 0.7, [0, 4.1, 0])
    dish.add('neon', new THREE.SphereGeometry(0.2, 24, 16), { at: [0, 3.66, 0], color: glow(place.accent, 9) })
    dish.cyl('hull', 1.3, 0.8, 1.3, [0, -0.7, 0], { seg: 48 })
    const dg = dish.build(ctx.mats)
    const yoke = new THREE.Group()
    yoke.position.set(0, H + 4, -2)
    dg.rotation.x = 0.75
    yoke.add(dg)
    group.add(yoke)
    const beam = makeBeam(new THREE.Color(place.accent), 2.6, 0.3, 120, 0.55)
    dg.add(beam)
    beam.position.y = 3.8
    solid({ t: 'circle', x: 0, z: -2, r: 5.1, h: 20 })
    zone(0, 5.2, { id: 'uplink', label: 'Get in touch', kind: 'place', target: 'uplink' }, 'read')
    return {
      lights: [L(ctx, 0, 1, 5, place.accent, 20), L(ctx, 7, 0, 3, place.accent, 6), L(ctx, -7, 0, 3, place.accent, 6)],
      noMirror: [beam],
      update(t) {
        yoke.rotation.y = Math.sin(t * 0.09) * 1.2
      },
    }
  })
}

/** Terminus: a ribbed vault under the maglev line. You start with it behind you. */
export function terminus(ctx: Ctx): Built {
  const { place } = ctx
  return frame(ctx, (b, group, zone, solid) => {
    for (let i = 0; i < 15; i++) {
      const x = (i - 7) * 2.05
      const k = 1 - Math.pow(Math.abs(i - 7) / 9, 2)
      const pts = [V(x, 0, 5.2), V(x, 5.2 * k + 1.4, 5.7), V(x * 0.98, 9.4 * k + 2, 2.2), V(x * 0.96, 10.8 * k + 2, -3), V(x, 8.6 * k + 2, -8), V(x, 0, -9)]
      const c = new THREE.CatmullRomCurve3(pts)
      b.add(i % 2 ? 'metal' : 'ceramic', sweep(c, 0.26, 0.6, 90, false, V(1, 0, 0)))
      if (i % 2) b.add('neon', new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => V(p.x, p.y * 0.955, p.z * 0.955))), 90, 0.028, 6), { color: glow(place.accent, 3.6) })
      solid({ t: 'circle', x, z: 5.2, r: 0.42, h: 6 })
      solid({ t: 'circle', x, z: -9, r: 1.1, h: 6 })
    }
    b.box('concrete', [32, 0.18, 15], [0, 0.09, -2], { r: 0.06 })
    for (const s of [-1, 1]) b.box('neon', [31, 0.03, 0.05], [0, 0.19, -2 + s * 7.3], { color: glow(place.accent, 3) })
    // Departure board
    const board = textCanvas(
      [
        { text: 'The Last Train', size: 100, weight: 600, color: '#ffd9a0' },
        { text: 'Terminates here. Still boarding.', size: 48, weight: 400, color: '#ffb35c', gap: 8 },
      ],
      { w: 1280, h: 300, bg: '#0a0704', valign: 'middle' },
    )
    b.box('hull', [9.4, 2.4, 0.3], [0, 6.5, 5.1], { r: 0.08 })
    for (const s of [-1, 1]) b.bar('metal', V(s * 3.4, 7.6, 5.1), V(s * 3.4, 9.6, 4.2), 0.05)
    for (const f of [1, -1]) {
      const sc = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.1), screenMat(canvasTex(board), 1.6))
      sc.position.set(0, 6.5, 5.1 + f * 0.16)
      sc.rotation.y = f > 0 ? 0 : Math.PI
      group.add(sc)
    }
    zone(0, 0.6, { id: 'terminus', label: 'Board The Last Train', kind: 'link', target: '/train' }, 'go')
    return {
      lights: [-2, -1, 0, 1, 2].flatMap((i) => [L(ctx, i * 6, -3, 6, '#ffc684', 13), L(ctx, i * 6, 5, 4, place.accent, 5)]),
    }
  })
}

export const BUILDERS = { reactor, hana, c1x, nit, archive, campus, workshop, uplink, terminus }

export function buildLandmark(id: keyof typeof BUILDERS, base: Omit<Ctx, 'place'>) {
  return BUILDERS[id]({ ...base, place: placeById(id)! })
}

