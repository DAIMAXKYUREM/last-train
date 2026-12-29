import * as THREE from 'three'
import { FOG_GLSL } from './fog'
import { rng, U } from './shared'

/** GPU particles: every position below is computed in the vertex shader. */

/** Rain that follows the camera by wrapping, so a small box covers the city. */
export function makeRain(count: number) {
  const g = new THREE.InstancedBufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3))
  g.setIndex([0, 1, 2, 0, 2, 3])
  const r = rng(5)
  const s = new Float32Array(count * 4)
  for (let i = 0; i < s.length; i++) s[i] = r()
  g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(s, 4))
  g.instanceCount = count
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uAmount: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; uniform float uTime; varying float vA; varying vec2 vUv;
      void main() {
        vec3 box = vec3(44.0, 22.0, 44.0);
        float sp = 15.0 + 6.0 * aSeed.w;
        vec3 vel = vec3(1.1, -sp, 0.7);
        vec3 p = aSeed.xyz * box + vel * uTime;
        p = mod(p - cameraPosition + box * 0.5, box) - box * 0.5 + cameraPosition;
        vec3 dir = normalize(vel);
        vec3 side = normalize(cross(dir, p - cameraPosition));
        float dist = length(p - cameraPosition);
        p += dir * position.y * -0.62 + side * position.x * (0.0035 + dist * 0.00042);
        vUv = position.xy;
        vA = smoothstep(0.6, 3.0, dist) * smoothstep(22.0, 9.0, dist) * step(0.02, p.y);
        gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying float vA; varying vec2 vUv; uniform float uAmount;
      void main() { float a = vA * (1.0 - abs(vUv.x)) * sin(vUv.y * 3.14159); gl_FragColor = vec4(vec3(0.62, 0.72, 0.9) * a * 0.20 * uAmount, 1.0); }`,
  })
  const mesh = new THREE.Mesh(g, mat)
  mesh.frustumCulled = false
  mesh.renderOrder = 20
  return mesh
}

/** Warm motes drifting up off the street. */
export function makeMotes(count: number, colors: THREE.Color[]) {
  const r = rng(11)
  const g = new THREE.BufferGeometry()
  const s = new Float32Array(count * 4)
  const c = new Float32Array(count * 3)
  for (let i = 0; i < count; i++) {
    s.set([r(), r(), r(), r()], i * 4)
    colors[Math.floor(r() * colors.length)].toArray(c, i * 3)
  }
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3))
  g.setAttribute('aSeed', new THREE.BufferAttribute(s, 4))
  g.setAttribute('aCol', new THREE.BufferAttribute(c, 3))
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uTime: U.uTime, uPx: { value: 1 } },
    vertexShader: /* glsl */ `
      attribute vec4 aSeed; attribute vec3 aCol; uniform float uTime; uniform float uPx; varying vec3 vC;
      void main() {
        vec3 box = vec3(70.0, 13.0, 70.0);
        vec3 p = aSeed.xyz * box + vec3(sin(uTime * 0.21 + aSeed.w * 40.0) * 1.6, uTime * (0.14 + 0.3 * aSeed.w), cos(uTime * 0.17 + aSeed.x * 40.0) * 1.6);
        p.xz = mod(p.xz - cameraPosition.xz + 35.0, 70.0) - 35.0 + cameraPosition.xz;
        p.y = mod(p.y, 13.0);
        vec4 mv = viewMatrix * vec4(p, 1.0); float d = -mv.z;
        float tw = 0.5 + 0.5 * sin(uTime * (0.8 + 2.0 * aSeed.w) + aSeed.y * 60.0);
        vC = aCol * tw * smoothstep(34.0, 14.0, d) * smoothstep(0.8, 3.0, d) * smoothstep(0.0, 1.0, p.y) * smoothstep(13.0, 8.0, p.y);
        gl_PointSize = uPx * (2.0 + 3.0 * aSeed.w) * 9.0 / max(d, 0.5);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC;
      void main() { float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * smoothstep(0.5, 0.0, r) * 1.6, 1.0); }`,
  })
  const pts = new THREE.Points(g, mat)
  pts.frustumCulled = false
  return pts
}

/**
 * The reverse diffusion process, as sculpture.
 *
 * Every particle owns a point of Gaussian noise and a point on each target
 * shape. `uSigma` is the noise level: at 1 the cloud is pure static, and as it
 * falls the same particles resolve into tissue. `uMix` picks the shape.
 */
export function makeDiffusion(count: number, targets: Float32Array[], color: THREE.Color, scale: number) {
  const r = rng(77)
  const gauss = () => Math.sqrt(-2 * Math.log(1 - r() * 0.9999)) * Math.cos(6.283185 * r())
  const g = new THREE.BufferGeometry()
  const noise = new Float32Array(count * 3)
  const seed = new Float32Array(count)
  for (let i = 0; i < count; i++) {
    noise.set([gauss(), gauss(), gauss()], i * 3)
    seed[i] = r()
  }
  g.setAttribute('position', new THREE.BufferAttribute(targets[0], 3))
  g.setAttribute('aB', new THREE.BufferAttribute(targets[1], 3))
  g.setAttribute('aC', new THREE.BufferAttribute(targets[2], 3))
  g.setAttribute('aNoise', new THREE.BufferAttribute(noise, 3))
  g.setAttribute('aS', new THREE.BufferAttribute(seed, 1))
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: U.uTime,
      uSigma: { value: 1 },
      uMix: { value: 0 },
      uCol: { value: color },
      uPx: { value: 1 },
      uScale: { value: scale },
    },
    vertexShader: /* glsl */ `
      attribute vec3 aB, aC, aNoise; attribute float aS;
      uniform float uTime, uSigma, uMix, uPx, uScale; varying vec3 vC; uniform vec3 uCol;
      void main() {
        vec3 t = uMix < 1.0 ? mix(position, aB, uMix) : uMix < 2.0 ? mix(aB, aC, uMix - 1.0) : mix(aC, position, uMix - 2.0);
        float s = clamp(uSigma * 1.35 - aS * 0.35, 0.0, 1.0);
        vec3 n = aNoise * 0.44;
        n += 0.05 * vec3(sin(uTime * 3.1 + aS * 90.0), sin(uTime * 2.7 + aS * 140.0), cos(uTime * 3.7 + aS * 60.0));
        vec3 p = mix(t, n, s);
        p += 0.006 * vec3(sin(uTime * 2.0 + aS * 60.0), cos(uTime * 1.7 + aS * 80.0), sin(uTime * 1.3 + aS * 70.0));
        p = clamp(p, vec3(-0.98), vec3(0.98));
        vec4 mv = modelViewMatrix * vec4(p * uScale, 1.0);
        vC = mix(uCol * 1.25, mix(uCol, vec3(1.0), 0.45), s) * (0.55 + 0.6 * aS);
        gl_PointSize = uPx * mix(3.0, 2.2, s) * 14.0 / max(-mv.z, 1.0);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC;
      void main() { float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vC * smoothstep(0.5, 0.08, r) * 0.42, 1.0); }`,
  })
  const pts = new THREE.Points(g, mat)
  pts.frustumCulled = false
  return pts as THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>
}

/** Soft shaft of light: additive, brightest at the source, invisible edge-on. */
export function makeBeam(color: THREE.Color, rTop: number, rBottom: number, h: number, power: number) {
  const mat = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { uCol: { value: color }, uP: { value: power }, uTime: U.uTime },
    vertexShader: /* glsl */ `varying vec3 vN, vV; varying float vY; varying vec3 vW;
      void main() { vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -mv.xyz; vY = uv.y; vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `varying vec3 vN, vV; varying float vY; varying vec3 vW; uniform vec3 uCol; uniform float uP, uTime;
      ${FOG_GLSL}
      void main() {
        float f = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
        float n = 0.75 + 0.25 * sin(vW.y * 1.3 - uTime * 1.6 + vW.x * 2.0);
        vec4 fog = cityFog(vW, cameraPosition);
        gl_FragColor = vec4(uCol * uP * f * n * smoothstep(0.0, 0.12, vY) * pow(max(1.0 - vY, 0.0), 1.4) * (1.0 - fog.a), 1.0);
      }`,
  })
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBottom, h, 48, 1, true).translate(0, h / 2, 0), mat)
  return m
}
