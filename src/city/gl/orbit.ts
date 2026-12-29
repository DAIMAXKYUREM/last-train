import * as THREE from 'three'
import { FOG_GLSL } from './fog'
import { signFont } from './holo'
import { U } from './shared'

const H = 72
const ATLAS = 2048

type Row = { name: string; items: string[] }
type Plate = { text: string; head: boolean; w: number; x: number; y: number }

/**
 * Names on plates, one row to a subject, going round like a carousel.
 *
 * Every plate turns to face whoever is looking, from any side and any height,
 * and only the ones on your side of the core are lit, so nothing is ever seen
 * edge-on, back to front or through something else. All of it is one draw.
 */
export function carousel(rows: Row[], o: { radius: number; low: number; high: number; accent: string }) {
  const c = document.createElement('canvas')
  let g = c.getContext('2d')!
  const font = (head: boolean) => `${head ? 700 : 600} ${head ? 36 : 40}px ${signFont()}`
  let x = 0
  let y = 0
  const drawn = rows.map((r) =>
    [r.name, ...r.items].map((text, i): Plate => {
      g.font = font(i === 0)
      const w = Math.ceil(g.measureText(text).width) + 48
      if (x + w > ATLAS) {
        x = 0
        y += H + 4
      }
      const p = { text, head: i === 0, w, x, y }
      x += w + 4
      return p
    }),
  )
  c.width = ATLAS
  c.height = THREE.MathUtils.ceilPowerOfTwo(y + H)
  g = c.getContext('2d')!
  g.textBaseline = 'middle'
  for (const p of drawn.flat()) {
    g.beginPath()
    g.roundRect(p.x + 2, p.y + 2, p.w - 4, H - 4, 12)
    g.fillStyle = p.head ? '#ffb35c' : 'rgba(9,12,19,0.9)'
    g.fill()
    if (!p.head) {
      g.strokeStyle = o.accent
      g.globalAlpha = 0.55
      g.lineWidth = 2
      g.stroke()
      g.globalAlpha = 1
    }
    g.font = font(p.head)
    g.fillStyle = p.head ? '#171006' : '#f3f6fb'
    g.fillText(p.text, p.x + 24, p.y + H / 2 + 3)
  }
  const map = new THREE.CanvasTexture(c)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8

  // As large as the fullest row allows.
  const room = Math.PI * 2 * o.radius
  const long = (r: Plate[]) => r.reduce((a, p) => a + p.w + 40, 0)
  const k = Math.min(room / Math.max(...drawn.map(long)), 0.58 / H)
  // A short row goes round twice, so there is always something of it in front of you.
  const plates = drawn.map((r) => Array.from({ length: Math.max(1, Math.floor(room / k / long(r))) }, () => r).flat())
  const pos: number[] = []
  const at: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  plates.forEach((r, i) => {
    const height = THREE.MathUtils.lerp(o.high, o.low, plates.length > 1 ? i / (plates.length - 1) : 0.5)
    const speed = (i % 2 ? -1 : 1) * (0.05 + (i % 3) * 0.006)
    const spare = (room / k - r.reduce((a, p) => a + p.w, 0)) / r.length
    let run = i * 260
    for (const p of r) {
      const a = ((run + p.w / 2) * k) / o.radius
      run += p.w + spare
      const b = pos.length / 3
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push((sx * p.w * k) / 2, (sy * H * k) / 2, 0)
        // Left to right from outside, so a row reads as heading, then skills.
        at.push(a, height, speed)
        uv.push((p.x + (sx > 0 ? p.w : 0)) / c.width, 1 - (p.y + (sy > 0 ? 0 : H)) / c.height)
      }
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3)
    }
  })
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  geo.setAttribute('aAt', new THREE.Float32BufferAttribute(at, 3))
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  geo.setIndex(idx)
  geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, (o.low + o.high) / 2, 0), o.radius + 3)
  const mesh = new THREE.Mesh(
    geo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      uniforms: { map: { value: map }, uTime: U.uTime, uR: { value: o.radius }, uDepth: U.uDepth, uOut: U.uOut, uLit: U.uLit },
      vertexShader: /* glsl */ `
        attribute vec3 aAt; uniform float uTime, uR; varying vec2 vUv; varying vec3 vW; varying float vOn;
        void main() {
          vUv = uv;
          float a = aAt.x + uTime * aAt.z;
          vec3 hub = (modelMatrix * vec4(0.0, aAt.y, 0.0, 1.0)).xyz;
          vec3 at = hub + vec3(sin(a), 0.0, cos(a)) * uR;
          vec3 side = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
          vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
          // Measured level with the ground, so looking down from a car changes nothing.
          vec2 you = normalize(cameraPosition.xz - hub.xz + vec2(1e-4, 0.0));
          float front = dot(vec2(sin(a), cos(a)), you);
          float d = distance(cameraPosition, at);
          vOn = smoothstep(0.42, 0.72, front) * smoothstep(48.0, 36.0, d);
          vec3 w = at + (side * position.x + up * position.y) * mix(0.72, 1.0, smoothstep(0.42, 0.9, front));
          vW = w;
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
          if (vOn < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map, uDepth; uniform vec2 uOut; uniform float uLit; varying vec2 vUv; varying vec3 vW; varying float vOn;
        ${FOG_GLSL}
        void main() {
          if (texture2D(uDepth, gl_FragCoord.xy / uOut).r < gl_FragCoord.z) discard;
          vec4 t = texture2D(map, vUv);
          vec4 fog = cityFog(vW, cameraPosition);
          gl_FragColor = vec4(mix(t.rgb, fog.rgb, fog.a * 0.6) * uLit, t.a * vOn);
          #include <colorspace_fragment>
        }`,
    }),
  )
  return mesh
}
