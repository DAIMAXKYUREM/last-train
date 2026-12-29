import * as THREE from 'three'
import { Batch, loft, shell } from './batch'
import type { Mats } from './pbr'
import { glow, U } from './shared'

/** Where the rider goes, in the bike's own space. Hips, then the right-hand side of each pair. */
export const RIDE = {
  hips: new THREE.Vector3(0, 0.86, -0.36),
  grip: new THREE.Vector3(0.29, 0.9, 0.36),
  peg: new THREE.Vector3(0.21, 0.33, -0.4),
}

/** Reach of the bike ahead of and behind the rider, and how wide each end is. */
export const NOSE = 0.8
export const TAIL = -0.74
export const GIRTH = 0.36

const red = new THREE.Color('#d3141c')
const dark = new THREE.Color('#5a6170')

/** Low, long and red: two hubless rings with a shell slung between them. */
export function makeBike(mats: Mats) {
  const b = new Batch()
  const Y: [number, number, number] = [0, Math.PI / 2, 0]
  for (const [z, r, fat] of [[0.8, 0.31, 0.085], [-0.74, 0.29, 0.11]] as const) {
    const y = 0.4
    b.torus('stone', r, fat, [0, y, z], { rot: Y, seg: 72, tube: 20 })
    b.torus('metal', r - fat - 0.012, 0.024, [0, y, z], { rot: Y, seg: 72, tube: 10 })
    for (const s of [-1, 1]) {
      b.torus('neon', r - fat + 0.012, 0.008, [s * fat * 0.72, y, z], { rot: Y, seg: 72, tube: 6, color: glow(z > 0 ? '#c9d8f0' : '#ff1c10', 2.2) })
      b.torus('metal', r + 0.01, 0.012, [s * (fat + 0.004), y, z], { rot: Y, seg: 64, tube: 6, arc: Math.PI * 0.9 })
    }
  }
  // Shell: cowl over the front ring, a dip to sit in, a tail that lifts.
  b.add('ceramic', loft([[-1.16, 0.03, 0.012, 0.86, 2.4], [-1.02, 0.1, 0.045, 0.85, 2.8], [-0.78, 0.15, 0.07, 0.81, 3], [-0.4, 0.165, 0.085, 0.71, 3], [-0.1, 0.15, 0.1, 0.66, 3], [0.2, 0.17, 0.15, 0.68, 3], [0.5, 0.185, 0.14, 0.77, 3], [0.82, 0.16, 0.08, 0.82, 3], [1.08, 0.09, 0.035, 0.78, 2.6], [1.2, 0.02, 0.01, 0.74, 2.2]], 72, 40), { color: red })
  for (const s of [-1, 1]) {
    // Side blades running back from the cowl, black where the shell is red.
    b.add('ceramic', loft([[-0.62, 0.012, 0.03, 0, 3], [-0.3, 0.03, 0.1, 0, 3], [0.15, 0.035, 0.14, 0, 3], [0.5, 0.02, 0.06, 0, 3], [0.66, 0.006, 0.015, 0, 3]], 36, 20), { at: [s * 0.18, 0.55, 0.03], rot: [-0.16, 0, s * 0.12], color: red })
    b.box('neon', [0.006, 0.012, 0.62], [s * 0.219, 0.53, 0.04], { rot: [-0.16, 0, 0], color: glow('#ffdcc0', 1.6) })
    // Arms holding each ring by its rim.
    b.bar('metal', new THREE.Vector3(s * 0.12, 0.68, 0.42), new THREE.Vector3(s * 0.125, 0.42, 0.62), 0.028)
    b.bar('metal', new THREE.Vector3(s * 0.12, 0.66, 0.55), new THREE.Vector3(s * 0.12, 0.62, 0.86), 0.022)
    b.bar('metal', new THREE.Vector3(s * 0.12, 0.42, -0.1), new THREE.Vector3(s * 0.15, 0.42, -0.56), 0.034)
    b.bar('metal', new THREE.Vector3(s * 0.12, 0.62, -0.25), new THREE.Vector3(s * 0.15, 0.5, -0.56), 0.022)
    // Clip-on bars, grips and pegs.
    b.bar('metal', new THREE.Vector3(s * 0.09, 0.88, 0.45), new THREE.Vector3(s * 0.2, 0.9, 0.4), 0.016)
    b.bar('stone', new THREE.Vector3(s * 0.2, 0.9, 0.4), new THREE.Vector3(s * 0.36, 0.895, 0.33), 0.02)
    b.bar('metal', new THREE.Vector3(s * 0.1, RIDE.peg.y - 0.01, RIDE.peg.z + 0.05), new THREE.Vector3(s * 0.29, RIDE.peg.y - 0.01, RIDE.peg.z + 0.05), 0.014)
    b.box('neon', [0.17, 0.016, 0.02], [s * 0.075, 0.79, 1.125], { rot: [0, s * 0.62, s * 0.3], color: glow('#eaf2ff', 7) })
    b.box('neon', [0.012, 0.012, 0.3], [s * 0.115, 0.855, -0.95], { rot: [0.08, s * -0.2, 0], color: glow('#ff2414', 5) })
  }
  b.box('neon', [0.17, 0.022, 0.02], [0, 0.856, -1.07], { color: glow('#ff2414', 6) })
  // The works, in black, and a saddle.
  b.add('stone', loft([[-0.5, 0.06, 0.08, 0.44, 3], [-0.34, 0.12, 0.16, 0.44, 3.4], [0.05, 0.14, 0.2, 0.43, 3.6], [0.34, 0.12, 0.17, 0.45, 3.4], [0.46, 0.05, 0.08, 0.5, 3]], 30, 28))
  for (let i = 0; i < 6; i++) b.box('metal', [0.3, 0.012, 0.3], [0, 0.32 + i * 0.045, 0.02], { r: 0.005, color: dark })
  b.add('stone', loft([[-0.78, 0.07, 0.02, 0.885, 3], [-0.6, 0.13, 0.035, 0.845, 3], [-0.34, 0.14, 0.035, 0.79, 3], [-0.1, 0.09, 0.03, 0.765, 3], [0, 0.03, 0.012, 0.765, 3]], 24, 22))
  // A low screen and the instruments behind it.
  b.add('glass', shell((u, v, o) => {
    const a = (u - 0.5) * 2.1
    const w = 0.17 - v * 0.05
    o.set(Math.sin(a) * w, 0.88 + v * 0.17, 0.62 - v * 0.2 + (Math.cos(a) - 1) * 0.16)
  }, 18, 8, 0.004))
  b.box('stone', [0.15, 0.02, 0.09], [0, 0.915, 0.44], { rot: [-0.6, 0, 0], r: 0.008 })
  b.box('neon', [0.12, 0.003, 0.055], [0, 0.927, 0.436], { rot: [-0.6, 0, 0], color: glow('#ffb35c', 0.8) })
  return b.build(mats)
}

const N = 56

/** The light it leaves hanging behind it: a ribbon through where the tail has been, always turned to face you. */
export class Wake {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
  private at: THREE.BufferAttribute
  private to: THREE.BufferAttribute
  private born: THREE.BufferAttribute
  private path: { x: number; y: number; z: number; t: number; on: number }[] = []

  constructor() {
    const g = new THREE.BufferGeometry()
    const dyn = (n: number) => new THREE.BufferAttribute(new Float32Array(N * 2 * n), n).setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('position', (this.at = dyn(3)))
    g.setAttribute('aTo', (this.to = dyn(3)))
    g.setAttribute('aBorn', (this.born = dyn(3)))
    const idx: number[] = []
    for (let i = 0; i < N - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    g.setIndex(idx)
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: U.uTime },
        vertexShader: /* glsl */ `
          attribute vec3 aTo, aBorn; uniform float uTime; varying float vS, vA;
          void main() {
            float life = clamp((uTime - aBorn.x) / 0.95, 0.0, 1.0);
            vS = aBorn.y; vA = aBorn.z * (1.0 - life) * (1.0 - life) * smoothstep(1.5, 6.5, distance(cameraPosition, position));
            vec3 across = cross(aTo, cameraPosition - position);
            across /= max(length(across), 1e-4);
            gl_Position = projectionMatrix * viewMatrix * vec4(position + across * vS * mix(0.05, 0.015, life), 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying float vS, vA;
          void main() {
            float e = max(1.0 - abs(vS), 0.0);
            gl_FragColor = vec4((vec3(1.0, 0.05, 0.035) * e * 1.5 + vec3(1.0, 0.42, 0.3) * e * e * e * e * 0.8) * vA, 1.0);
          }`,
      }),
    )
    this.mesh.frustumCulled = false
    this.mesh.visible = false
  }

  /** Where the tail light is now, and how brightly it is burning. */
  update(x: number, y: number, z: number, on: number) {
    const t = U.uTime.value
    const p = this.path
    const last = p[0]
    // A jump across the map is a new trail, not a streak through the buildings.
    if (last && Math.hypot(x - last.x, z - last.z) > 4) p.length = 0
    while (p.length && t - p[p.length - 1].t > 0.95) p.pop()
    if (on > 0.02 || p.length) {
      if (p.length > 1 && Math.hypot(x - p[1].x, z - p[1].z) < 0.28 && t - p[1].t < 0.1) Object.assign(p[0], { x, y, z, t, on })
      else p.unshift({ x, y, z, t, on })
      p.length = Math.min(p.length, N)
    }
    this.mesh.visible = p.length > 2
    if (!this.mesh.visible) return
    for (let i = 0; i < N; i++) {
      const q = p[Math.min(i, p.length - 1)]
      const a = p[Math.max(0, Math.min(i, p.length - 1) - 1)]
      const b = p[Math.min(i + 1, p.length - 1)]
      for (const k of [0, 1]) {
        this.at.setXYZ(i * 2 + k, q.x, q.y, q.z)
        this.to.setXYZ(i * 2 + k, a.x - b.x, a.y - b.y, a.z - b.z)
        this.born.setXYZ(i * 2 + k, q.t, k * 2 - 1, q.on)
      }
    }
    this.at.needsUpdate = this.to.needsUpdate = this.born.needsUpdate = true
  }
}
