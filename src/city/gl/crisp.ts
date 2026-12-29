import * as THREE from 'three'
import { BlendFunction, Effect, Pass } from 'postprocessing'
import { U } from './shared'

/**
 * The last step: smooth edges, at the full resolution of the screen.
 *
 * Hardware antialiasing costs an integrated GPU twenty milliseconds a frame
 * here, and drawing fewer pixels and stretching them is what made the city look
 * hazy. So the camera is nudged by a fraction of a pixel every frame and the
 * frames are gathered into a picture the size of the screen: after a dozen of
 * them each edge has been sampled a dozen times, in more detail than was ever
 * drawn at once.
 *
 * What was gathered is moved to where it is now (from depth, plus the motion of
 * whatever you are walking, riding or driving), and thrown out where it no
 * longer looks like anything near this pixel, which is what stops ghosts.
 */

/** Share of a pixel's alpha that says: this moves on its own, do not expect to find it where it was. */
const twins = new Map<THREE.Material, THREE.Material>()

/** Flag everything in a group as moving by itself. See the `MOVER` line in fog.ts for where it is written. */
export function movers(group: THREE.Object3D) {
  group.traverse((o) => {
    const m = o as THREE.Mesh
    const mat = m.material as THREE.Material
    if (!m.isMesh || Array.isArray(mat) || mat.transparent || (mat as THREE.ShaderMaterial).isShaderMaterial) return
    let twin = twins.get(mat)
    if (!twin) {
      twin = mat.clone()
      twin.onBeforeCompile = mat.onBeforeCompile
      twin.customProgramCacheKey = mat.customProgramCacheKey
      twin.defines = { ...mat.defines, MOVER: '' }
      twins.set(mat, twin)
      twins.set(twin, twin)
    }
    m.material = twin
  })
}

/** Glow and tone leave alpha in a muddle. This puts back what the city wrote. */
export class Flags extends Effect {
  constructor() {
    super('Flags', 'void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) { outputColor = vec4(inputColor.rgb, texture2D(inputBuffer, uv).a); }', { blendFunction: BlendFunction.SRC })
  }
}

const QUAD = 'varying vec2 vUv; void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 1.0, 1.0); }'

const GATHER = /* glsl */ `
  precision highp float; precision highp sampler2D;
  uniform sampler2D tNow, tDepth, tPast;
  uniform vec2 uNow, uOut, uJit; uniform float uKeep;
  uniform mat4 uInv, uPrev, uBody, uMoved; uniform vec3 uHalf, uMid;
  varying vec2 vUv;
  vec3 ycc(vec3 c) { return vec3(dot(c, vec3(0.25, 0.5, 0.25)), 0.5 * (c.r - c.b), dot(c, vec3(-0.25, 0.5, -0.25))); }
  vec3 rgb(vec3 y) { float t = y.x - y.z; return vec3(t + y.y, y.x + y.z, t - y.y); }
  // Catmull-Rom in five reads: moving the picture every frame would otherwise blur it away.
  vec4 past(vec2 uv) {
    vec2 p = uv * uOut, c = floor(p - 0.5) + 0.5, f = p - c;
    vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f);
    vec2 w = w1 + w2, a = (c - 1.0) / uOut, b = (c + w2 / w) / uOut, d = (c + 2.0) / uOut;
    vec4 s = texture2D(tPast, vec2(b.x, a.y)) * (w.x * w0.y) + texture2D(tPast, vec2(a.x, b.y)) * (w0.x * w.y) + texture2D(tPast, b) * (w.x * w.y) + texture2D(tPast, vec2(d.x, b.y)) * (w3.x * w.y) + texture2D(tPast, vec2(b.x, d.y)) * (w.x * w3.y);
    return max(s / (w.x * w0.y + w0.x * w.y + w.x * w.y + w3.x * w.y + w.x * w3.y), 0.0);
  }
  void main() {
    vec2 at = vUv * uNow + uJit;
    ivec2 mid = ivec2(floor(at)), top = ivec2(uNow) - 1, near = mid;
    vec3 sum = vec3(0.0), wide = vec3(0.0), m1 = vec3(0.0), m2 = vec3(0.0);
    float ws = 0.0, wws = 0.0, best = 0.0, z = 2.0, loose = 0.0;
    for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
      #ifdef LITE
        if (i * j != 0) continue;
      #endif
      ivec2 q = clamp(mid + ivec2(i, j), ivec2(0), top);
      vec4 s = texelFetch(tNow, q, 0);
      loose = max(loose, step(s.a, 0.75));
      vec3 c = ycc(sqrt(clamp(s.rgb, 0.0, 1.0)));
      vec2 o = vec2(q) + 0.5 - at;
      float w = exp(-2.3 * dot(o, o));
      float soft = exp(-0.95 * dot(o, o));
      sum += c * w; ws += w; wide += c * soft; wws += soft; best = max(best, w); m1 += c; m2 += c * c;
      // The nearest surface decides how this pixel moved, so outlines travel with the thing they outline.
      if (LOOK) { float d = texelFetch(tDepth, q, 0).r; if (d < z) { z = d; near = q; } }
    }
    vec3 now = sum / ws; wide /= wws;
    m1 /= TAPS;
    vec3 dev = sqrt(max(m2 / TAPS - m1 * m1, 0.0));

    vec2 here = (vec2(near) + 0.5) / uNow;
    vec4 world = uInv * vec4(vec3(here, z) * 2.0 - 1.0, 1.0);
    world /= world.w;
    vec3 l = abs((uBody * world).xyz - uMid);
    if (all(lessThan(l, uHalf))) world = uMoved * world;
    vec4 was = uPrev * world;
    vec2 move = here - uJit / uNow - (was.xy / was.w * 0.5 + 0.5);
    vec2 from = vUv - move;
    float px = length(move * uOut);

    float age = 0.0; vec3 old = now;
    if (uKeep > 0.5 && all(greaterThan(from, vec2(0.0))) && all(lessThan(from, vec2(1.0)))) {
      vec4 h = past(from);
      age = h.a; old = ycc(h.rgb);
      // Pull it back to the edge of what is around here now.
      vec3 r = dev * mix(1.35, 0.95, clamp(px * 0.12, 0.0, 1.0)) + 0.004;
      vec3 v = (old - m1) / r; float m = max(abs(v.x), max(abs(v.y), abs(v.z)));
      if (m > 1.0) { old = m1 + (old - m1) / m; age *= clamp(1.6 - 0.3 * m, 0.35, 1.0); }
    }
    // Something passing by itself: mostly what is there now, softened, as if the shutter had been open.
    age = mix(age, min(age, 0.8), loose);
    float floorA = mix(0.05, 0.12, clamp(px * 0.08, 0.0, 1.0)) * clamp(best * 1.5, 0.25, 1.0);
    float a = max(floorA, 1.0 / (1.0 + age));
    // With nothing gathered yet, soft beats blocky.
    now = mix(wide, now, clamp(age * 0.2, 0.0, 1.0));
    gl_FragColor = vec4(rgb(mix(old, now, a)), min(age + 1.0, 32.0));
  }`

const SHOW = /* glsl */ `
  precision highp float;
  uniform sampler2D tPic; uniform vec2 uOut; uniform float uSharp, uTime; varying vec2 vUv;
  void main() {
    ivec2 p = ivec2(vUv * uOut), top = ivec2(uOut) - 1;
    vec3 e = texelFetch(tPic, p, 0).rgb;
    vec3 b = texelFetch(tPic, clamp(p + ivec2(0, 1), ivec2(0), top), 0).rgb, h = texelFetch(tPic, clamp(p - ivec2(0, 1), ivec2(0), top), 0).rgb;
    vec3 d = texelFetch(tPic, clamp(p - ivec2(1, 0), ivec2(0), top), 0).rgb, f = texelFetch(tPic, clamp(p + ivec2(1, 0), ivec2(0), top), 0).rgb;
    // Contrast adaptive: most where there is soft detail, none where an edge is already hard.
    vec3 lo = min(e, min(min(b, h), min(d, f))), hi = max(e, max(max(b, h), max(d, f)));
    vec3 amp = sqrt(clamp(min(lo, 1.0 - hi) / max(hi, 1e-3), 0.0, 1.0));
    vec3 w = -amp * uSharp;
    vec3 c = clamp(((b + h + d + f) * w + e) / (1.0 + 4.0 * w), 0.0, 1.0);
    gl_FragColor = vec4(c * c, 1.0);
    #include <colorspace_fragment>
    // Half a shade of noise, or the night sky comes out in stripes.
    gl_FragColor.rgb += (fract(52.9829189 * fract(dot(gl_FragCoord.xy + uTime, vec2(0.06711056, 0.00583715)))) - 0.5) / 255.0;
  }`

const halton = (i: number, b: number) => {
  let f = 1
  let r = 0
  for (; i > 0; i = Math.floor(i / b)) {
    f /= b
    r += f * (i % b)
  }
  return r
}

const make = (fragmentShader: string, uniforms: Record<string, THREE.IUniform>) => new THREE.ShaderMaterial({ vertexShader: QUAD, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending })

export class Crisp extends Pass {
  private a: THREE.WebGLRenderTarget
  private b: THREE.WebGLRenderTarget
  private gather: THREE.ShaderMaterial
  private show: THREE.ShaderMaterial
  private now = new THREE.Vector2(1, 1)
  private out = new THREE.Vector2(1, 1)
  private jit = new THREE.Vector2()
  private n = 0
  private keep = false
  private plain = new THREE.Matrix4()
  private vp = new THREE.Matrix4()
  private lastVp = new THREE.Matrix4()
  private lastBody = new THREE.Matrix4()
  private lastAt = new THREE.Vector3()
  private lastFov = 0

  /** `lite` looks at five neighbours instead of nine. */
  constructor(lite: boolean) {
    super('Crisp')
    this.needsDepthTexture = true
    this.needsSwap = false
    const rt = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter })
    this.a = rt()
    this.b = rt()
    this.gather = make(GATHER, {
      tNow: { value: null }, tDepth: { value: null }, tPast: { value: null },
      uNow: { value: this.now }, uOut: { value: this.out }, uJit: { value: this.jit }, uKeep: { value: 0 },
      uInv: { value: new THREE.Matrix4() }, uPrev: { value: this.lastVp.clone() },
      uBody: { value: new THREE.Matrix4() }, uMoved: { value: new THREE.Matrix4() }, uHalf: { value: new THREE.Vector3() }, uMid: { value: new THREE.Vector3() },
    })
    this.gather.defines = lite ? { LITE: '', LOOK: 'true', TAPS: '5.0' } : { LOOK: 'i * j != 0 || i == j', TAPS: '9.0' }
    this.show = make(SHOW, { tPic: { value: null }, uOut: { value: this.out }, uSharp: { value: 0.085 }, uTime: { value: 0 } })
  }

  setDepthTexture(t: THREE.Texture) {
    this.gather.uniforms.tDepth.value = U.uDepth.value = t
  }

  /** The size the city is drawn at. */
  setSize(w: number, h: number) {
    this.now.set(w, h)
  }

  /** The size it is shown at. */
  setOutput(w: number, h: number) {
    if (this.out.x === w && this.out.y === h) return
    this.out.set(w, h)
    U.uOut.value.copy(this.out)
    this.a.setSize(w, h)
    this.b.setSize(w, h)
    this.keep = false
  }

  /** The picture jumped: start gathering again. */
  cut() {
    this.keep = false
  }

  /**
   * Nudge the camera for this frame. `body` is what you are walking, riding or
   * driving, whose own motion the depth buffer cannot tell us about.
   */
  aim(cam: THREE.PerspectiveCamera, body: THREE.Matrix4, half: THREE.Vector3, mid: THREE.Vector3) {
    const u = this.gather.uniforms
    cam.updateMatrixWorld()
    if (cam.position.distanceTo(this.lastAt) > 5 || Math.abs(cam.fov - this.lastFov) > 9) this.keep = false
    this.lastAt.copy(cam.position)
    this.lastFov = cam.fov
    this.plain.copy(cam.projectionMatrix)
    this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse)
    this.n = (this.n + 1) % 16
    this.jit.set(halton(this.n + 1, 2) - 0.5, halton(this.n + 1, 3) - 0.5)
    const e = cam.projectionMatrix.elements
    e[8] -= (2 * this.jit.x) / this.now.x
    e[9] -= (2 * this.jit.y) / this.now.y
    cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert()
    ;(u.uInv.value as THREE.Matrix4).multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse).invert()
    ;(u.uPrev.value as THREE.Matrix4).copy(this.keep ? this.lastVp : this.vp)
    ;(u.uBody.value as THREE.Matrix4).copy(body).invert()
    ;(u.uMoved.value as THREE.Matrix4).multiplyMatrices(this.lastBody, u.uBody.value)
    ;(u.uHalf.value as THREE.Vector3).copy(half)
    ;(u.uMid.value as THREE.Vector3).copy(mid)
    this.lastBody.copy(body)
    this.lastVp.copy(this.vp)
  }

  /** Put the camera back once the frame is drawn. */
  rest(cam: THREE.PerspectiveCamera) {
    cam.projectionMatrix.copy(this.plain)
    cam.projectionMatrixInverse.copy(this.plain).invert()
  }

  render(renderer: THREE.WebGLRenderer, input: THREE.WebGLRenderTarget) {
    const g = this.gather.uniforms
    g.tNow.value = input.texture
    g.tPast.value = this.a.texture
    g.uKeep.value = this.keep ? 1 : 0
    this.fullscreenMaterial = this.gather
    renderer.setRenderTarget(this.b)
    renderer.render(this.scene, this.camera)
    ;[this.a, this.b] = [this.b, this.a]
    this.keep = true
    this.show.uniforms.tPic.value = this.a.texture
    this.show.uniforms.uTime.value = this.n * 5.588
    this.fullscreenMaterial = this.show
    renderer.setRenderTarget(null)
    renderer.render(this.scene, this.camera)
  }

  dispose() {
    this.a.dispose()
    this.b.dispose()
    this.gather.dispose()
    this.show.dispose()
  }
}
