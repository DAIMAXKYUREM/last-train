import * as THREE from 'three'
import { BOUND } from '../places'
import { Batch } from './batch'
import { FOG_GLSL } from './fog'
import type { Built } from './kit'
import type { Mats } from './pbr'
import { glow, rng, U } from './shared'
import type { Tower } from './towers'

/**
 * The view a long lens gets of a city at night: an elevated expressway smeared
 * into red and white by a slow shutter, teal floodlight climbing the piers that
 * hold it up, and beacons on far rooftops going soft in the haze.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** Radius and height of the deck, outside the edge you can walk to. */
const R = BOUND + 10
const DECK = 8.2
const HALF = 5.6
const PIERS = 34
export const TEAL = '#1fbfd0'

/** A concrete pier: a column that opens into a crosshead, floodlit from its foot. */
export function pier(b: Batch, m: THREE.Matrix4, height: number, column: number, reach: number, deep: number) {
  const k = Math.min(2.4, height * 0.36)
  const s = new THREE.Shape()
  s.moveTo(-column * 1.12, 0)
  s.lineTo(column * 1.12, 0)
  s.lineTo(column, height - k)
  s.quadraticCurveTo(column + 0.1, height - k * 0.45, reach, height - k * 0.36)
  s.lineTo(reach, height)
  s.lineTo(-reach, height)
  s.lineTo(-reach, height - k * 0.36)
  s.quadraticCurveTo(-column - 0.1, height - k * 0.45, -column, height - k)
  const g = new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 1, curveSegments: 7 }).translate(0, 0, -deep / 2)
  b.add('flood', g, { matrix: m, color: glow(TEAL, 1) })
  // The fittings themselves, front and back, tipped up at the concrete.
  for (const z of [-1, 1]) {
    const at = m.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.16, z * (deep / 2 + 0.75)))
    b.add('hull', new THREE.BoxGeometry(column * 1.5, 0.3, 0.32), { matrix: at })
    b.add('neon', new THREE.BoxGeometry(column * 1.3, 0.03, 0.18), { matrix: at.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.17, 0)), color: glow('#7ff2ff', 6) })
  }
}

/** Deck, parapets and piers. Everything here is still, so it merges into the city. */
export function buildExpressway(mats: Mats): Built {
  const b = new Batch()
  const lights: Built['lights'] = []
  const ring = (inner: number, outer: number, y0: number, y1: number) => {
    const s = new THREE.LatheGeometry([new THREE.Vector2(inner, y0), new THREE.Vector2(outer, y0), new THREE.Vector2(outer, y1), new THREE.Vector2(inner, y1), new THREE.Vector2(inner, y0)], PIERS * 6).toNonIndexed()
    s.computeVertexNormals()
    return s
  }
  // A box girder, narrower underneath, with the road laid on top.
  b.add('flood', ring(R - HALF * 0.62, R + HALF * 0.62, DECK - 1.15, DECK - 0.4), { color: glow(TEAL, 0.8) })
  b.add('flood', ring(R - HALF, R + HALF, DECK - 0.42, DECK), { color: glow(TEAL, 0.55) })
  b.add('stone', ring(R - HALF + 0.3, R + HALF - 0.3, DECK, DECK + 0.03))
  for (const r of [R - HALF + 0.12, R, R + HALF - 0.12]) b.add('hull', ring(r - 0.1, r + 0.1, DECK, DECK + 0.62))
  for (const r of [R - HALF + 0.02, R + HALF - 0.02]) b.add('neon', ring(r - 0.03, r + 0.03, DECK - 0.1, DECK - 0.05), { color: glow('#8fe9f5', 1.3) })
  for (let i = 0; i < PIERS; i++) {
    const a = ((i + 0.5) / PIERS) * Math.PI * 2
    const x = Math.cos(a) * R
    const z = Math.sin(a) * R
    pier(b, new THREE.Matrix4().makeRotationY(-a).setPosition(x, 0, z), DECK - 1.1, 0.95, HALF * 0.86, 1.5)
    lights.push({ x: Math.cos(a) * (R - 3.4), z: Math.sin(a) * (R - 3.4), h: 3, color: new THREE.Color(TEAL), power: 7 })
  }
  const group = b.build(mats, { cast: false })
  // The floodlights stand at the piers, so the underside goes dark between them.
  const lit = (group.children as THREE.Mesh[]).find((m) => m.material === mats.flood)!.geometry
  const p = lit.attributes.position
  const c = lit.attributes.color
  for (let i = 0; i < p.count; i++) {
    if (p.getY(i) < DECK - 1.2 || Math.hypot(p.getX(i), p.getZ(i)) < R - HALF - 0.1) continue
    const f = (((Math.atan2(p.getZ(i), p.getX(i)) / (Math.PI * 2)) * PIERS) % 1 + 1) % 1
    const k = 0.08 + 0.92 * Math.pow(1 - Math.min(1, Math.abs(f - 0.5) * 2), 2.2)
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k)
  }
  return { group, colliders: [], zones: [], lights }
}

type Trail = { at: (t: number) => THREE.Vector3; seg: number; closed: boolean; red: boolean; dir: 1 | -1; runs: number; w: number; power: number; street: boolean }

const VERT = /* glsl */ `
  attribute vec3 aDir; attribute vec4 aRun; attribute vec4 aLook;
  uniform float uRes;
  varying vec4 vRun; varying vec4 vLook; varying vec3 vW; varying float vThin; varying float vAcross;
  void main() {
    vec3 eye = cameraPosition - position;
    float d = length(eye);
    vec3 side = cross(aDir, eye / max(d, 1e-3));
    side /= max(length(side), 1e-3);
    // Never thinner than a pixel, only fainter: otherwise far trails crawl.
    float px = 2.0 * d / (projectionMatrix[1][1] * uRes);
    float w = max(aLook.y, px * 0.85);
    vThin = clamp(aLook.y / w, 0.3, 1.0);
    vRun = aRun; vLook = aLook; vAcross = uv.y;
    vW = position + side * (uv.y - 0.5) * 2.0 * w;
    gl_Position = projectionMatrix * viewMatrix * vec4(vW, 1.0);
  }`

const FRAG = /* glsl */ `
  uniform float uTime, uStreet;
  varying vec4 vRun; varying vec4 vLook; varying vec3 vW; varying float vThin; varying float vAcross;
  ${FOG_GLSL}
  float hs(float n) { return fract(sin(n * 91.345) * 47453.5453); }
  void main() {
    // One car per run of road: bright where it is now, fading back along where it has been.
    float x = vRun.x * vRun.y - vRun.z * uTime * vRun.w;
    float id = mod(floor(x), vRun.y);
    float f = fract(x);
    f = vRun.z > 0.0 ? f : 1.0 - f;
    float here = hs(id + vLook.x * 57.0);
    float streak = pow(clamp(f, 0.0, 1.0), 2.4) * (1.0 - smoothstep(0.985, 1.0, f)) * step(0.22, here) * (0.55 + 0.75 * here);
    float edge = clamp(1.0 - abs(vAcross * 2.0 - 1.0), 0.0, 1.0);
    // Up close a trail is just a bar of paint, so it lets go before it reaches the lens.
    float near = mix(1.0, smoothstep(3.0, 16.0, distance(vW, cameraPosition)), vLook.w);
    float on = near * (0.10 + streak) * edge * vThin * vLook.z * mix(mix(0.36, 1.0, uStreet), uStreet, vLook.w);
    vec3 c = vRun.z * 0.0 + (vLook.x > 0.5 ? vec3(1.0, 0.055, 0.03) : vec3(0.78, 0.89, 1.0));
    vec4 fog = cityFog(vW, cameraPosition);
    gl_FragColor = vec4(c * on * (1.0 - fog.a * 0.72), 1.0);
  }`

/** Every trail in the city in one draw. */
export class Trails {
  readonly mesh: THREE.Mesh
  /** 0 to 1: the ones at street level, which only the opening shot sees. */
  readonly street = { value: 1 }

  constructor(detail: number) {
    const r = rng(77)
    const list: Trail[] = []
    const seg = Math.round(200 + 160 * detail)
    const lanes = detail > 0.5 ? [1.0, 1.75, 2.7, 3.5, 4.4] : [1.4, 2.9, 4.3]
    for (const red of [false, true])
      for (const o of lanes) {
        const rr = R + (red ? 1 : -1) * o
        const y = DECK + 0.62 + r() * 0.35 + (r() < 0.3 ? 1.1 : 0)
        list.push({ at: (t) => V(Math.cos(t * 6.28318) * rr, y, Math.sin(t * 6.28318) * rr), seg, closed: true, red, dir: red ? 1 : -1, runs: 7 + Math.floor(r() * 5), w: 0.07 + r() * 0.05, power: red ? 5.5 : 5, street: false })
      }
    // Up the avenue, round the reactor and on to HANA: red leaving on the left, white arriving on the right.
    for (const side of [-1, 1])
      for (const o of [1.25, 1.85, 2.9, 3.5]) {
        const rr = 18.6 + (o - 2.4) * 0.9
        const c = new THREE.CatmullRomCurve3(
          [V(side * o, 0, 66), V(side * o, 0, 48), V(side * o, 0, 32), V(side * (o + 1.4), 0, 23.5), V(side * rr * 0.62, 0, rr * 0.8), V(side * rr, 0, 0), V(side * rr * 0.62, 0, -rr * 0.8), V(side * (o + 1.4), 0, -23.5), V(side * o, 0, -32), V(side * o, 0, -47)],
          false,
          'centripetal',
        )
        const y = 0.62 + r() * 0.2
        list.push({ at: (t) => c.getPointAt(Math.min(1, t)).setY(y), seg: 120, closed: false, red: side < 0, dir: side < 0 ? 1 : -1, runs: 3, w: 0.045, power: side < 0 ? 5 : 4.2, street: true })
      }
    // And across it, on the ring road.
    for (const red of [false, true])
      for (const o of [1.1, 1.8, 2.7]) {
        const rr = 38 + (red ? 1 : -1) * o
        const y = 0.62 + r() * 0.2
        list.push({ at: (t) => V(Math.cos(t * 6.28318) * rr, y, Math.sin(t * 6.28318) * rr), seg: 160, closed: true, red, dir: red ? 1 : -1, runs: 4, w: 0.045, power: 4, street: true })
      }

    const pos: number[] = []
    const dir: number[] = []
    const run: number[] = []
    const look: number[] = []
    const uv: number[] = []
    const idx: number[] = []
    for (const t of list) {
      const from = pos.length / 3
      const seed = r() * 0.49
      const speed = (0.055 + r() * 0.03) * (t.closed ? t.runs / 7 : 3.2)
      for (let i = 0; i <= t.seg; i++) {
        const u = i / t.seg
        const p = t.at(u)
        const q = t.at(Math.min(1, u + 1e-3)).sub(t.at(Math.min(1, u + 1e-3) - 1e-3)).normalize()
        for (const s of [0, 1]) {
          pos.push(p.x, p.y, p.z)
          dir.push(q.x, q.y, q.z)
          run.push(u, t.runs, t.dir, speed)
          look.push(seed + (t.red ? 0.505 : 0), t.w, t.power, t.street ? 1 : 0)
          uv.push(u, s)
        }
        if (i < t.seg) {
          const a = from + i * 2
          idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2)
        }
      }
    }
    const g = new THREE.BufferGeometry()
    const put = (k: string, v: number[], n: number) => g.setAttribute(k, new THREE.Float32BufferAttribute(v, n))
    put('position', pos, 3)
    put('aDir', dir, 3)
    put('aRun', run, 4)
    put('aLook', look, 4)
    put('uv', uv, 2)
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uTime: U.uTime, uRes: U.uRes, uStreet: this.street }, vertexShader: VERT, fragmentShader: FRAG }),
    )
    this.mesh.name = 'trails'
    this.mesh.frustumCulled = false
  }
}

/** Red obstruction lights on anything tall, spreading as the haze between you thickens. */
export function beacons(towers: Tower[]) {
  const pos: number[] = []
  const phase: number[] = []
  const r = rng(41)
  for (const t of towers) {
    const top = t.y + t.h
    if (top < 27) continue
    const mast = t.tint > 1.5
    // Only the piece that ends at the roofline: anything standing on this one hides it.
    if (!mast && towers.some((o) => o !== t && Math.abs(o.x - t.x) + Math.abs(o.z - t.z) < 2 && o.y >= top - 1)) continue
    const beat = r()
    const levels = top > 85 ? [top + 0.8, t.y + t.h * 0.52] : [top + 0.8]
    if (mast) {
      pos.push(t.x, top + 0.8, t.z)
      phase.push(beat)
      continue
    }
    const c = Math.cos(t.rot + t.twist)
    const s = Math.sin(t.rot + t.twist)
    const far = Math.hypot(t.x, t.z)
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const lx = a * t.w * 0.48 * t.taper
      const lz = b * t.d * 0.48 * t.taper
      const x = t.x + lx * c + lz * s
      const z = t.z - lx * s + lz * c
      if (Math.hypot(x, z) > far) continue
      for (const y of levels) {
        // Tapered and twisted towers have moved away from their corners by halfway up.
        if (y < top && (t.taper !== 1 || t.twist)) continue
        pos.push(x, y, z)
        phase.push(beat)
      }
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1))
  const m = new THREE.Points(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: { uTime: U.uTime, uRes: U.uRes },
      vertexShader: /* glsl */ `
        attribute float aPhase; uniform float uTime, uRes; varying float vOn; varying float vHaze;
        ${FOG_GLSL}
        void main() {
          vec4 v = viewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * v;
          float d = length(v.xyz);
          vHaze = cityFog(position, cameraPosition).a;
          // A slow swell, not a flash.
          float s = 0.5 + 0.5 * sin(uTime * 2.1 + aPhase * 6.283);
          vOn = 0.18 + 0.82 * s * s;
          gl_PointSize = clamp(uRes * projectionMatrix[1][1] * mix(3.2, 8.5, vHaze) / d, 3.0, 160.0);
        }`,
      fragmentShader: /* glsl */ `
        varying float vOn; varying float vHaze;
        void main() {
          float r = clamp(length(gl_PointCoord - 0.5) * 2.0, 0.0, 1.0);
          float halo = (1.0 - r) * (1.0 - r);
          float core = smoothstep(mix(0.20, 0.10, vHaze), 0.0, r);
          gl_FragColor = vec4(vec3(1.0, 0.07, 0.05) * vOn * (halo * halo * mix(0.7, 0.95, vHaze) + core * 5.0 * (1.0 - vHaze * 0.6)), 1.0);
        }`,
    }),
  )
  m.name = 'beacons'
  m.frustumCulled = false
  return m
}
