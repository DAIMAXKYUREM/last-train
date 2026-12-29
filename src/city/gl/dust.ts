import * as THREE from 'three'
import { damp, rng, U } from './shared'

/**
 * Particle physics, on the GPU.
 *
 * Position and velocity live in two float textures and are integrated every
 * frame: a turbulent wind they are dragged along by, gravity, a floor they
 * bounce off, the wake of whatever you are riding, a shockwave, and a well at
 * the Skill Reactor that catches them into orbit. The field is a box that
 * wraps around you, so the same particles are always the ones nearby.
 */

const BOX = new THREE.Vector3(64, 15, 64)
const AT = [
  { at: [0, 6.6, 0], r: 15 },
] as const

const COMMON = /* glsl */ `
  uniform sampler2D tPos, tVel; uniform float uDt, uTime; uniform vec3 uBox, uCentre;
  uniform vec3 uBody, uBodyVel; uniform float uBodyR; uniform vec4 uPulse; varying vec2 vUv;`

const QUAD = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }'

const VEL = /* glsl */ `${COMMON}
  // Divergence-free swirl from a sum of travelling waves: cheap, and never clumps.
  vec3 wind(vec3 p, float t) {
    vec3 w = vec3(0.0);
    w += vec3(cos(p.y * 0.42 + t * 0.31) + sin(p.z * 0.19 - t * 0.23), 0.35 * sin(p.x * 0.27 + t * 0.37), cos(p.x * 0.21 - t * 0.29) - sin(p.y * 0.36 + t * 0.17)) * 0.34;
    w += vec3(sin(p.z * 0.73 + t * 0.8), 0.6 * sin(p.x * 0.61 - t * 0.7) , sin(p.y * 0.81 + t * 0.6)) * 0.16;
    return w + vec3(0.25, 0.05, 0.1);
  }
  void main() {
    vec4 P = texture2D(tPos, vUv), V = texture2D(tVel, vUv);
    vec3 p = P.xyz, v = V.xyz; float k = V.w;
    // Heavier grains follow the wind lazily and fall; light ones float.
    vec3 a = (wind(p, uTime) - v) * mix(1.9, 0.7, k);
    a.y -= 0.16 * k;

    // The wake: air dragged along by a moving body, curling in behind it.
    float go = length(uBodyVel);
    vec3 dir = go > 0.1 ? uBodyVel / go : vec3(0.0, 0.0, 1.0);
    vec3 rel = p - uBody; float behind = -dot(rel, dir);
    float reach = uBodyR * (1.0 + min(go, 20.0) * 0.16);
    vec3 off = rel + dir * clamp(behind, 0.0, reach * 1.6);
    float d = length(off); float in_ = smoothstep(reach, 0.0, d);
    a += in_ * (uBodyVel * 0.75 - v) * min(go, 6.0) * 0.9;
    vec3 side = cross(dir, vec3(0.0, 1.0, 0.0));
    float s = dot(off, side);
    // Two counter-rotating vortices, one off each shoulder.
    a += in_ * min(go, 16.0) * 2.4 * sign(s) * cross(dir, normalize(off + 1e-3)) * smoothstep(0.0, 0.6, abs(s));
    a += normalize(off + 1e-3) * smoothstep(uBodyR * 0.7, 0.0, d) * 22.0;

    // Shockwave: a thin shell that kicks whatever it passes, outward and up.
    vec3 q = p - uPulse.xyz; float shell = uPulse.w * 24.0; float r = length(q);
    float hit = uPulse.w < 1.1 ? exp(-pow((r - shell) * 0.9, 2.0)) * (1.0 - uPulse.w / 1.1) : 0.0;
    a += (q / max(r, 0.2) + vec3(0.0, 0.7, 0.0)) * hit * 420.0;

    ${AT.map(
      ({ at, r }) => `{
      vec3 c = vec3(${at.map((x) => x.toFixed(2)).join(',')}) - p; float dd = length(c); float w = smoothstep(${r.toFixed(1)}, ${(r * 0.45).toFixed(1)}, dd);
      // Held in rings: pull in from outside, push out from the core, and round we go.
      float ring = mix(3.4, 8.4, fract(k * 7.3)); vec3 axis = normalize(vec3(sin(k * 40.0) * 0.55, 1.0, cos(k * 40.0) * 0.55));
      vec3 n = c / max(dd, 0.1); vec3 tang = cross(axis, n);
      a += w * (n * (dd - ring) * 9.0 + (tang * mix(9.5, 5.0, fract(k * 7.3)) - v) * 3.2 + axis * dot(c, axis) * 7.0);
    }`,
    ).join('\n')}

    v += a * uDt;
    float sp = length(v); if (sp > 26.0) v *= 26.0 / sp;
    if (p.y < 0.05 && v.y < 0.0) { v.y *= -0.45; v.xz *= 0.82; }
    gl_FragColor = vec4(v, k);
  }`

const POS = /* glsl */ `${COMMON}
  void main() {
    vec4 P = texture2D(tPos, vUv); vec3 v = texture2D(tVel, vUv).xyz;
    vec3 p = P.xyz + v * uDt;
    vec3 lo = uCentre - vec3(uBox.x * 0.5, 0.0, uBox.z * 0.5);
    p.xz = lo.xz + mod(p.xz - lo.xz, uBox.xz);
    if (p.y > uBox.y) p.y -= uBox.y - 0.1;
    p.y = max(p.y, 0.03);
    gl_FragColor = vec4(p, P.w);
  }`

export class Dust {
  readonly mesh: THREE.Mesh
  private pos: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]
  private vel: [THREE.WebGLRenderTarget, THREE.WebGLRenderTarget]
  private scene = new THREE.Scene()
  private cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  private quad: THREE.Mesh
  private step: { pos: THREE.ShaderMaterial; vel: THREE.ShaderMaterial }
  private uniforms: Record<string, THREE.IUniform>
  private draw: Record<string, THREE.IUniform>
  private pulse = 9

  static supported(r: THREE.WebGLRenderer) {
    return r.extensions.has('EXT_color_buffer_float')
  }

  constructor(renderer: THREE.WebGLRenderer, side: number, colors: THREE.Color[]) {
    const n = side * side
    const rand = rng(77)
    const p = new Float32Array(n * 4)
    const v = new Float32Array(n * 4)
    for (let i = 0; i < n; i++) {
      p.set([(rand() - 0.5) * BOX.x, Math.pow(rand(), 1.4) * BOX.y, 50 + (rand() - 0.5) * BOX.z, rand()], i * 4)
      v.set([0, 0, 0, rand()], i * 4)
    }
    const rt = () => new THREE.WebGLRenderTarget(side, side, { type: THREE.FloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false })
    this.pos = [rt(), rt()]
    this.vel = [rt(), rt()]
    this.uniforms = {
      tPos: { value: null },
      tVel: { value: null },
      uDt: { value: 0.016 },
      uTime: U.uTime,
      uBox: { value: BOX },
      uCentre: { value: new THREE.Vector3() },
      uBody: { value: new THREE.Vector3() },
      uBodyVel: { value: new THREE.Vector3() },
      uBodyR: { value: 1 },
      uPulse: { value: new THREE.Vector4(0, 0, 0, 9) },
    }
    const pass = (fragmentShader: string) => new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: QUAD, fragmentShader, depthTest: false, depthWrite: false })
    this.step = { pos: pass(POS), vel: pass(VEL) }
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.step.vel)
    this.quad.frustumCulled = false
    this.scene.add(this.quad)

    // Seed both textures, then forget the arrays.
    const copy = new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, vertexShader: QUAD, fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main() { gl_FragColor = texture2D(t, vUv); }', depthTest: false, depthWrite: false })
    for (const [data, to] of [[p, this.pos[0]], [v, this.vel[0]]] as const) {
      const tex = new THREE.DataTexture(data, side, side, THREE.RGBAFormat, THREE.FloatType)
      tex.needsUpdate = true
      copy.uniforms.t.value = tex
      this.run(renderer, copy, to)
      tex.dispose()
    }
    copy.dispose()

    // Drawn as short streaks along their own motion, so speed is visible.
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    geo.setIndex([0, 1, 2, 0, 2, 3])
    geo.instanceCount = n
    const ref = new Float32Array(n * 2)
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      ref.set([((i % side) + 0.5) / side, (Math.floor(i / side) + 0.5) / side], i * 2)
      colors[Math.floor(rand() * colors.length)].toArray(col, i * 3)
    }
    geo.setAttribute('aRef', new THREE.InstancedBufferAttribute(ref, 2))
    geo.setAttribute('aCol', new THREE.InstancedBufferAttribute(col, 3))
    this.draw = { tPos: { value: this.pos[0].texture }, tVel: { value: this.vel[0].texture } }
    const mat = new THREE.ShaderMaterial({
      uniforms: this.draw,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec2 aRef; attribute vec3 aCol; uniform sampler2D tPos, tVel; varying vec3 vC; varying vec2 vQ;
        void main() {
          vec4 P = texture2D(tPos, aRef), V = texture2D(tVel, aRef);
          vec4 m = viewMatrix * vec4(P.xyz, 1.0); vec3 mv = (viewMatrix * vec4(V.xyz, 0.0)).xyz;
          float d = -m.z, sp = length(V.xyz);
          vec2 along = length(mv.xy) > 0.02 ? normalize(mv.xy) : vec2(1.0, 0.0);
          float size = mix(0.008, 0.022, P.w * P.w) * (1.0 + 0.02 * d);
          float len = size + min(0.55, length(mv.xy) * 0.022);
          m.xy += along * position.x * len + vec2(-along.y, along.x) * position.y * size;
          float fast = smoothstep(1.2, 11.0, sp);
          float edge = 1.0 - smoothstep(24.0, 32.0, d);
          // Same light spread over a longer streak.
          vC = mix(aCol * 0.22, mix(aCol, vec3(1.0, 0.92, 0.82), 0.35) * 2.4, fast) * edge * smoothstep(0.35, 1.6, d) * mix(1.0, size / len, 0.45);
          vQ = position.xy; gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: 'varying vec3 vC; varying vec2 vQ; void main() { gl_FragColor = vec4(vC * smoothstep(1.0, 0.0, length(vQ)), 1.0); }',
    })
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.frustumCulled = false
  }

  private run(r: THREE.WebGLRenderer, m: THREE.Material, to: THREE.WebGLRenderTarget) {
    const prev = r.getRenderTarget()
    const shadows = r.shadowMap.autoUpdate
    r.shadowMap.autoUpdate = false
    this.quad.material = m
    r.setRenderTarget(to)
    r.render(this.scene, this.cam)
    r.setRenderTarget(prev)
    r.shadowMap.autoUpdate = shadows
  }

  shock(x: number, y: number, z: number) {
    this.pulse = 0
    ;(this.uniforms.uPulse.value as THREE.Vector4).set(x, y, z, 0)
  }

  update(r: THREE.WebGLRenderer, dt: number, body: THREE.Vector3, vel: THREE.Vector3, radius: number) {
    const u = this.uniforms
    this.pulse += dt
    u.uDt.value = Math.min(dt, 0.033)
    ;(u.uCentre.value as THREE.Vector3).copy(body)
    ;(u.uBody.value as THREE.Vector3).set(body.x, body.y + radius * 0.55, body.z)
    ;(u.uBodyVel.value as THREE.Vector3).copy(vel)
    u.uBodyR.value = damp(u.uBodyR.value, radius, 6, dt)
    ;(u.uPulse.value as THREE.Vector4).w = this.pulse
    u.tPos.value = this.pos[0].texture
    u.tVel.value = this.vel[0].texture
    this.run(r, this.step.vel, this.vel[1])
    this.vel.reverse()
    u.tVel.value = this.vel[0].texture
    this.run(r, this.step.pos, this.pos[1])
    this.pos.reverse()
    this.draw.tPos.value = this.pos[0].texture
    this.draw.tVel.value = this.vel[0].texture
  }

  /** Mean speed and height of a sample, for tests: proof the sim is alive. */
  probe(r: THREE.WebGLRenderer) {
    const w = this.vel[0].width
    const v = new Float32Array(w * 4 * 4)
    const p = new Float32Array(w * 4 * 4)
    r.readRenderTargetPixels(this.vel[0], 0, 0, w, 4, v)
    r.readRenderTargetPixels(this.pos[0], 0, 0, w, 4, p)
    let s = 0
    let top = 0
    let low = 99
    let bad = 0
    for (let i = 0; i < v.length; i += 4) {
      const q = Math.hypot(v[i], v[i + 1], v[i + 2])
      if (!Number.isFinite(q)) bad++
      s += q
      top = Math.max(top, q)
      low = Math.min(low, p[i + 1])
    }
    return { mean: s / (v.length / 4), top, low, bad }
  }

  dispose() {
    ;[...this.pos, ...this.vel].forEach((t) => t.dispose())
    this.step.pos.dispose()
    this.step.vel.dispose()
    this.quad.geometry.dispose()
  }
}

/** Hot metal: thrown on a knock, falls, bounces twice, cools as it goes. */
export class Sparks {
  readonly mesh: THREE.Mesh
  private next = 0
  private at: THREE.InstancedBufferAttribute
  private vel: THREE.InstancedBufferAttribute

  constructor(private n: number) {
    const geo = new THREE.InstancedBufferGeometry()
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3))
    geo.setIndex([0, 1, 2, 0, 2, 3])
    geo.instanceCount = n
    this.at = new THREE.InstancedBufferAttribute(new Float32Array(n * 4).fill(-99), 4)
    this.vel = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3)
    this.at.setUsage(THREE.DynamicDrawUsage)
    this.vel.setUsage(THREE.DynamicDrawUsage)
    geo.setAttribute('aAt', this.at)
    geo.setAttribute('aVel', this.vel)
    const mat = new THREE.ShaderMaterial({
      uniforms: { uTime: U.uTime },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aAt; attribute vec3 aVel; uniform float uTime; varying vec3 vC; varying vec2 vQ;
        void main() {
          float life = 0.45 + 0.75 * fract(aVel.x * 13.7 + aVel.z * 7.1), t = uTime - aAt.w, age = t / life;
          vec3 p = aAt.xyz, v = aVel; float left = t; const float G = 11.0;
          // Ballistic arcs, solved exactly from one landing to the next.
          for (int i = 0; i < 3; i++) {
            float land = (v.y + sqrt(max(0.0, v.y * v.y + 2.0 * G * max(p.y - 0.02, 0.0)))) / G;
            float dtt = min(left, land);
            p += v * dtt - vec3(0.0, 0.5 * G * dtt * dtt, 0.0); v.y -= G * dtt; left -= dtt;
            if (left <= 0.0) break;
            v = vec3(v.x * 0.55, -v.y * 0.42, v.z * 0.55);
          }
          vec4 m = viewMatrix * vec4(p, 1.0); vec2 s = (viewMatrix * vec4(v, 0.0)).xy;
          vec2 along = length(s) > 0.01 ? normalize(s) : vec2(1.0, 0.0);
          m.xy += along * position.x * (0.012 + length(s) * 0.014) + vec2(-along.y, along.x) * position.y * 0.011;
          float on = t >= 0.0 && age < 1.0 ? 1.0 - age : 0.0;
          vC = mix(vec3(1.0, 0.22, 0.04), vec3(1.0, 0.86, 0.6), on) * on * 14.0;
          vQ = position.xy; gl_Position = on > 0.0 ? projectionMatrix * m : vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: 'varying vec3 vC; varying vec2 vQ; void main() { gl_FragColor = vec4(vC * smoothstep(1.0, 0.1, length(vQ)), 1.0); }',
    })
    this.mesh = new THREE.Mesh(geo, mat)
    this.mesh.frustumCulled = false
  }

  burst(x: number, y: number, z: number, count: number, power: number, vx = 0, vz = 0) {
    for (let k = 0; k < count; k++) {
      const i = this.next
      this.next = (i + 1) % this.n
      const a = Math.random() * 6.283
      const s = power * (0.3 + Math.random())
      this.at.setXYZW(i, x, y, z, U.uTime.value)
      this.vel.setXYZ(i, vx * 0.5 + Math.cos(a) * s, 1 + Math.random() * power, vz * 0.5 + Math.sin(a) * s)
    }
    this.at.needsUpdate = this.vel.needsUpdate = true
  }
}
