import * as THREE from 'three'
import { PLACES, PLAZA_R, RING, ROAD_HALF } from '../places'
import { patchPBR, type SurfaceMaps } from './pbr'
import { MIRRORED, srgb, U } from './shared'

/**
 * The street: asphalt, paving, puddles, rain rings and light strips, all one
 * plane, with a true planar reflection of the city above it.
 *
 * The reflection replaces the environment map in the lighting equation rather
 * than being painted over the top, so roughness and Fresnel treat it like any
 * other incoming light: mirror-sharp in a puddle seen at a grazing angle, a
 * long vertical smear on damp asphalt, gone on dry paving underfoot.
 */

const f = (n: number) => n.toFixed(3)

function layoutGLSL() {
  const spokes = PLACES.filter((p) => p.id !== 'reactor')
  const seg = spokes
    .map((p) => {
      const len = Math.hypot(p.x, p.z)
      const a = (PLAZA_R - 1) / len
      const b = (len - p.court + 1) / len
      return `d = min(d, sdSeg(p, vec2(${f(p.x * a)}, ${f(p.z * a)}), vec2(${f(p.x * b)}, ${f(p.z * b)})) - ${f(ROAD_HALF)});`
    })
    .join('\n')
  const courts = PLACES.map((p, i) => {
    const c = srgb(p.accent)
    return `q = length(p - vec2(${f(p.x)}, ${f(p.z)})) - ${f(p.id === 'reactor' ? PLAZA_R : p.court)};
      if (q < court) { court = q; accent = vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)}); courtId = ${f(i)}; }`
  }).join('\n')
  return { seg, courts }
}

const HASH = /* glsl */ `float hash1(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }`

/** Metres covered by the picture of where the ground dips. */
const LOW_SPAN = 208

/** Where water would settle: eight octaves of noise that never change, so they are worked out once. */
function dips(renderer: THREE.WebGLRenderer, rt: THREE.WebGLRenderTarget) {
  const mat = new THREE.ShaderMaterial({
    depthTest: false,
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: /* glsl */ `varying vec2 vUv;
      ${HASH}
      float vnoise(vec2 p) {
        vec2 i = floor(p), u = fract(p); u = u * u * (3.0 - 2.0 * u);
        return mix(mix(hash1(i), hash1(i + vec2(1, 0)), u.x), mix(hash1(i + vec2(0, 1)), hash1(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
      void main() { vec2 p = (vUv - 0.5) * ${LOW_SPAN.toFixed(1)}; gl_FragColor = vec4(fbm(p * 0.085 + 3.0) * 0.72 + fbm(p * 0.41) * 0.28, 0.0, 0.0, 1.0); }`,
  })
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat)
  quad.frustumCulled = false
  const was = renderer.getRenderTarget()
  renderer.setRenderTarget(rt)
  renderer.render(quad, new THREE.Camera())
  renderer.setRenderTarget(was)
  quad.geometry.dispose()
  mat.dispose()
}

export type Ground = {
  mesh: THREE.Mesh
  /** Render the mirrored city. Call once per frame before the main pass. */
  reflect: (r: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera) => void
  setQuality: (scale: number) => void
  hideInMirror: THREE.Object3D[]
  dispose: () => void
}

export function makeGround(renderer: THREE.WebGLRenderer, tex: { asphalt: SurfaceMaps; paving: SurfaceMaps }): Ground {
  const rt = new THREE.WebGLRenderTarget(8, 8, {
    type: THREE.HalfFloatType,
    generateMipmaps: true,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    samples: 0,
  })
  const low = new THREE.WebGLRenderTarget(1024, 1024, { type: THREE.HalfFloatType, format: THREE.RedFormat, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter })
  const texMatrix = new THREE.Matrix4()
  const uniforms = {
    uMirror: { value: rt.texture },
    uMirrorMatrix: { value: texMatrix },
    uMirrorOn: { value: 1 },
    uMirrorTexel: { value: new THREE.Vector2(1, 1) },
    aD: { value: tex.asphalt.d },
    aN: { value: tex.asphalt.n },
    aA: { value: tex.asphalt.arm },
    pD: { value: tex.paving.d },
    pN: { value: tex.paving.n },
    pA: { value: tex.paving.arm },
    uLow: { value: low.texture },
    uWet: U.uWet,
    uRain: U.uRain,
    uFrame: U.uFrame,
  }
  dips(renderer, low)
  const { seg, courts } = layoutGLSL()

  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 1, metalness: 0 })
  patchPBR(mat, 'ground', (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.vertexShader = shader.vertexShader
      .replace('varying vec3 vWP;', 'varying vec3 vWP;\nuniform mat4 uMirrorMatrix;\nvarying vec4 vMirror;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvMirror = uMirrorMatrix * vec4(vWP, 1.0);')
    shader.fragmentShader = shader.fragmentShader
      .replace(
        'varying vec3 vWP;',
        /* glsl */ `varying vec3 vWP;
        varying vec4 vMirror;
        uniform sampler2D uMirror, uLow, aD, aN, aA, pD, pN, pA;
        uniform float uMirrorOn, uWet, uRain, uFrame;
        uniform vec2 uMirrorTexel;
        ${HASH}
        float sdSeg(vec2 p, vec2 a, vec2 b) { vec2 pa = p - a, ba = b - a; return length(pa - ba * clamp(dot(pa, ba) / dot(ba, ba), 0.0, 1.0)); }
        float gRough; vec3 gNormalW; vec3 gEmit; float gWet;
        float line(float d, float w) { float aa = fwidth(d) * 0.9 + 1e-4; return 1.0 - smoothstep(w - aa, w + aa, abs(d)); }
        // One expanding ring per cell, restarted at random: rain landing.
        vec2 ripples(vec2 p, float t) {
          vec2 n = vec2(0.0);
          for (int k = 0; k < 2; k++) {
            vec2 q = p * (k == 0 ? 1.7 : 2.6) + float(k) * 7.3; vec2 id = floor(q), c = fract(q) - 0.5;
            float h = hash1(id + float(k) * 3.7), tt = fract(t * (0.75 + 0.5 * h) + h);
            vec2 o = (vec2(hash1(id + 1.3), hash1(id + 9.1)) - 0.5) * 0.4; vec2 v = c - o; float r = length(v);
            float w = sin((r - tt * 0.42) * 68.0) * smoothstep(0.075, 0.0, abs(r - tt * 0.42)) * (1.0 - tt) * (1.0 - tt);
            n += v / max(r, 1e-3) * w;
          }
          return n;
        }`,
      )
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        vec2 p = vWP.xz;
        float d = 1e3, court = 1e3, q, courtId = -1.0; vec3 accent = vec3(1.0);
        ${seg}
        d = min(d, abs(length(p) - ${f(RING.r)}) - ${f(RING.half)});
        ${courts}
        float inCourt = smoothstep(0.03, -0.03, court);
        float road = smoothstep(0.04, -0.04, d) * (1.0 - inCourt);
        float outside = smoothstep(96.0, 100.0, length(p));
        road = max(road, outside);

        vec2 ua = p * 0.24, up = p * 0.31;
        vec3 da = texture2D(aD, ua).rgb, dp = texture2D(pD, up).rgb;
        // A second, rotated read at another scale breaks up the visible tiling.
        da *= 0.55 + 0.9 * texture2D(aD, mat2(0.8, -0.6, 0.6, 0.8) * p * 0.061).g / 0.2;
        vec3 ma = texture2D(aA, ua).rgb, mp = texture2D(pA, up).rgb;
        vec3 na = texture2D(aN, ua).xyz * 2.0 - 1.0, np = texture2D(pN, up).xyz * 2.0 - 1.0;
        vec3 alb = mix(dp * vec3(0.27, 0.285, 0.32), da * vec3(1.25, 1.29, 1.40), road);
        vec3 tn = mix(np * vec3(0.9, 0.9, 1.0), na * vec3(1.1, 1.1, 1.0), road);
        float ro = mix(mp.g * 0.72, ma.g * 0.80, road);

        // Water settles where the noise is low and the surface texture dips.
        float w = texture2D(uLow, p / ${LOW_SPAN.toFixed(1)} + 0.5).r;
        // Dry, only the deepest dips still hold any.
        float level = mix(0.44, 0.505, road) + inCourt * 0.05 - (1.0 - uWet) * mix(0.13, 0.155, road);
        float puddle = smoothstep(level + 0.045, level - 0.03, w + (tn.x + tn.y) * 0.035);
        // The Archive stands in a sheet of still water.
        float pool = courtId == ${f(PLACES.findIndex((x) => x.id === 'archive'))} ? smoothstep(-2.4, -2.9, court) : 0.0;
        puddle = max(puddle, pool);
        float damp = mix(0.10, 0.55, uWet) + mix(0.30, 0.45, uWet) * smoothstep(0.75, 0.35, w);
        alb *= mix(1.0, 0.62, damp) * mix(1.0, 0.45, puddle);
        ro = mix(ro * mix(1.0, 0.56, damp), 0.07, puddle);
        tn.xy *= mix(1.0, 0.05, puddle) * mix(1.0, 0.75, damp);
        float near = smoothstep(34.0, 8.0, length(vWP - cameraPosition));
        if (near * uRain > 0.0) tn.xy += ripples(p, uTime) * puddle * near * uRain * 0.22;
        gNormalW = normalize(vec3(tn.x, tn.z, -tn.y));
        gRough = ro; gWet = max(puddle, damp * 0.4);

        // Painted light: road edges, forecourt rings, a dashed centre line.
        float onRoadEdge = line(d + 0.2, 0.016) * step(0.18, fract(dot(p, vec2(0.13, 0.17)))) * (1.0 - smoothstep(-0.4, 0.4, -court)) * (1.0 - outside);
        float ringEdge = line(court + 0.35, 0.045) + 0.5 * line(court + 0.95, 0.014);
        float ang = atan(p.y, p.x);
        float dash = step(0.5, fract(ang * 13.0)) * line(length(p) - ${f(RING.r)}, 0.05) * road * (1.0 - outside);
        gEmit = vec3(1.0, 0.78, 0.55) * onRoadEdge * 0.5 + accent * ringEdge * 1.5 + vec3(0.6, 0.66, 0.75) * dash * 0.16;
        diffuseColor.rgb = alb;`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gNormalW, 0.0)).xyz);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += gEmit;')
      // The sun is behind the buildings and the lamps are in the mirror already.
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular = min(reflectedLight.directSpecular, vec3(0.22));')
      .replace(
        'irradiance += cityLight(vWP, inverseTransformDirection(normal, viewMatrix));',
        /* glsl */ `
        vec3 cl = cityLight(vWP, vec3(0.0, 1.0, 0.0));
        irradiance += cl;
        if (uMirrorOn > 0.5) {
          vec2 uv = vMirror.xy / vMirror.w;
          float dist = length(vWP - cameraPosition);
          uv += gNormalW.xz * vec2(0.05, 0.09);
          float spread = gRough * gRough;
          float lod = clamp(log2(1.0 + spread * 0.12 / uMirrorTexel.x), 0.6, 6.5);
          // Five reads, turned every frame: the smoothing pass adds them up into many more.
          float phi = 6.2831 * fract(52.9829189 * fract(dot(gl_FragCoord.xy + uFrame * 5.588, vec2(0.06711056, 0.00583715))));
          vec3 acc = vec3(0.0); float wsum = 0.0;
          for (int i = 0; i < 5; i++) {
            float r = sqrt((float(i) + 0.5) / 5.0), a = float(i) * 2.39996 + phi;
            // Rough wet ground smears a reflection toward you, not sideways.
            vec2 o = vec2(cos(a), sin(a) * 2.6) * r * spread * 0.085;
            float wg = 1.0 - r * 0.55;
            acc += min(textureLod(uMirror, uv + o, lod).rgb, vec3(3.0)) * wg; wsum += wg;
          }
          radiance = acc / wsum;
        }
        // Glossy streak from the baked lamps, which the mirror does not contain.
        radiance += cl * 0.06 * (1.0 - gRough);`,
      )
  })

  const mesh = new THREE.Mesh(new THREE.CircleGeometry(420, 96).rotateX(-Math.PI / 2), mat)
  mesh.receiveShadow = true
  // Its shader is dear, so everything standing on it is drawn first and hides what it can.
  mesh.renderOrder = 4

  const mirrorCam = new THREE.PerspectiveCamera()
  mirrorCam.layers.enable(MIRRORED)
  const plane = new THREE.Plane()
  const clip = new THREE.Vector4()
  const qv = new THREE.Vector4()
  const target = new THREE.Vector3()
  const look = new THREE.Vector3()
  const hideInMirror: THREE.Object3D[] = []
  let scale = 0.5

  const size = new THREE.Vector2()
  return {
    mesh,
    hideInMirror,
    setQuality: (s) => {
      scale = s
      uniforms.uMirrorOn.value = s > 0 ? 1 : 0
    },
    reflect(renderer, scene, camera) {
      if (scale <= 0) return
      renderer.getDrawingBufferSize(size)
      const w = Math.max(64, Math.floor(size.x * scale))
      const h = Math.max(64, Math.floor(size.y * scale))
      if (rt.width !== w || rt.height !== h) {
        rt.setSize(w, h)
        uniforms.uMirrorTexel.value.set(1 / w, 1 / h)
      }
      camera.updateMatrixWorld()
      const cp = camera.getWorldPosition(new THREE.Vector3())
      camera.getWorldDirection(look)
      mirrorCam.position.set(cp.x, -cp.y, cp.z)
      mirrorCam.up.set(0, 1, 0)
      target.set(cp.x + look.x, -cp.y - look.y, cp.z + look.z)
      mirrorCam.lookAt(target)
      mirrorCam.far = camera.far
      mirrorCam.updateMatrixWorld()
      mirrorCam.projectionMatrix.copy(camera.projectionMatrix)
      // A little wider than the view, since it is used for a few frames while you turn.
      mirrorCam.projectionMatrix.elements[0] *= 0.9
      mirrorCam.projectionMatrix.elements[5] *= 0.9
      texMatrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
      texMatrix.multiply(mirrorCam.projectionMatrix).multiply(mirrorCam.matrixWorldInverse)

      // Oblique near plane at street level, so nothing below it leaks in.
      plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0.02, 0))
      plane.applyMatrix4(mirrorCam.matrixWorldInverse)
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant)
      const pm = mirrorCam.projectionMatrix
      qv.x = (Math.sign(clip.x) + pm.elements[8]) / pm.elements[0]
      qv.y = (Math.sign(clip.y) + pm.elements[9]) / pm.elements[5]
      qv.z = -1
      qv.w = (1 + pm.elements[10]) / pm.elements[14]
      clip.multiplyScalar(2 / clip.dot(qv))
      pm.elements[2] = clip.x
      pm.elements[6] = clip.y
      pm.elements[10] = clip.z + 1
      pm.elements[14] = clip.w

      const vis = hideInMirror.map((o) => o.visible)
      hideInMirror.forEach((o) => (o.visible = false))
      mesh.visible = false
      const shadows = renderer.shadowMap.autoUpdate
      renderer.shadowMap.autoUpdate = false
      const prev = renderer.getRenderTarget()
      renderer.setRenderTarget(rt)
      renderer.clear()
      renderer.render(scene, mirrorCam)
      renderer.setRenderTarget(prev)
      renderer.shadowMap.autoUpdate = shadows
      mesh.visible = true
      hideInMirror.forEach((o, i) => (o.visible = vis[i]))
    },
    dispose() {
      rt.dispose()
      low.dispose()
      mesh.geometry.dispose()
      mat.dispose()
    },
  }
}
