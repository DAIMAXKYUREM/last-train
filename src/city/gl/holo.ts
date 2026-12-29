import * as THREE from 'three'
import { FOG_GLSL } from './fog'
import { U } from './shared'

let family = 'sans-serif'

/** The page's own webfont, so signs in the city match the interface over it. */
export async function loadSignFont() {
  const v = getComputedStyle(document.documentElement).getPropertyValue('--font-city').trim()
  if (v) family = v
  try {
    await Promise.all([document.fonts.load(`600 64px ${family}`), document.fonts.load(`400 40px ${family}`)])
  } catch {
    // System sans is a fine sign.
  }
}

/** For text drawn elsewhere. Settled once loadSignFont has run. */
export const signFont = () => family

export type Line = { text: string; size: number; weight?: number; color?: string; gap?: number; track?: number }

export function wrap(ctx: CanvasRenderingContext2D, text: string, width: number) {
  const out: string[] = []
  let line = ''
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width > width && line) {
      out.push(line)
      line = word
    } else line = next
  }
  if (line) out.push(line)
  return out
}

export function textCanvas(
  lines: Line[],
  opts: { w: number; h?: number; pad?: number; align?: 'left' | 'center'; bg?: string; draw?: (c: CanvasRenderingContext2D, w: number, h: number) => void; valign?: 'top' | 'middle' | 'bottom' },
) {
  const c = document.createElement('canvas')
  const ctx = c.getContext('2d')!
  const pad = opts.pad ?? 24
  const align = opts.align ?? 'center'
  const rows: { text: string; line: Line; y: number }[] = []
  let y = pad
  for (const line of lines) {
    ctx.font = `${line.weight ?? 600} ${line.size}px ${family}`
    y += line.gap ?? 0
    for (const text of wrap(ctx, line.text, opts.w - pad * 2)) {
      y += line.size
      rows.push({ text, line, y })
      y += line.size * 0.2
    }
  }
  const h = opts.h ?? Math.ceil(y + pad)
  c.width = opts.w
  c.height = h
  if (opts.bg) {
    ctx.fillStyle = opts.bg
    ctx.fillRect(0, 0, c.width, h)
  }
  opts.draw?.(ctx, c.width, h)
  const shift = opts.valign === 'middle' ? (h - y - pad) / 2 : opts.valign === 'bottom' ? h - y - pad : 0
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = align
  for (const r of rows) {
    ctx.font = `${r.line.weight ?? 600} ${r.line.size}px ${family}`
    ctx.fillStyle = r.line.color ?? '#ffffff'
    ctx.letterSpacing = `${r.line.track ?? 0}px`
    ctx.fillText(r.text, align === 'center' ? c.width / 2 : pad, r.y + shift - r.line.size * 0.12)
  }
  return c
}

export function canvasTex(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}

/** Projected light: additive, scanlined, with a slow glitch. */
export function holoMat(tex: THREE.Texture, power = 1.4, opts: { near?: number; far?: number } = {}) {
  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    uniforms: { map: { value: tex }, uTime: U.uTime, uP: { value: power }, uFade: { value: new THREE.Vector2(opts.near ?? 0, opts.far ?? 1e4) } },
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; uniform float uTime;
      void main() { vUv = uv; vec3 p = position; vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; uniform sampler2D map; uniform float uTime, uP; uniform vec2 uFade;
      ${FOG_GLSL}
      void main() {
        float g = step(0.992, fract(sin(floor(uTime * 9.0) * 12.9898) * 43758.5)) * step(0.5, fract(vUv.y * 7.0 + uTime));
        vec4 t = texture2D(map, vUv + vec2(g * 0.012, 0.0));
        float d = distance(vW, cameraPosition);
        float scan = mix(1.0, 0.82 + 0.18 * sin(vW.y * 90.0 - uTime * 5.0), smoothstep(26.0, 8.0, d));
        vec4 fog = cityFog(vW, cameraPosition);
        float fade = smoothstep(uFade.x * 0.6, uFade.x, d) * smoothstep(uFade.y, uFade.y * 0.8, d);
        gl_FragColor = vec4(t.rgb * t.a * uP * scan * fade * (1.0 - fog.a * 0.75), 1.0);
      }`,
  })
}

/** A lit screen: emissive map with a pixel grid you can see when you walk up. */
export function screenMat(tex: THREE.Texture, power = 1.25) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: { map: { value: tex }, uTime: U.uTime, uP: { value: power } },
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vW;
      void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: /* glsl */ `varying vec2 vUv; varying vec3 vW; uniform sampler2D map; uniform float uTime, uP;
      ${FOG_GLSL}
      void main() {
        vec3 c = texture2D(map, vUv).rgb;
        float d = distance(vW, cameraPosition);
        vec2 px = fract(vUv * vec2(textureSize(map, 0)) / 4.0) - 0.5;
        float grid = mix(1.0, smoothstep(0.52, 0.30, max(abs(px.x), abs(px.y))) * 1.25, smoothstep(9.0, 3.0, d) * 0.75);
        c = c * grid * uP * (0.96 + 0.04 * sin(vUv.y * 9.0 - uTime * 2.0)) + 0.008;
        vec4 fog = cityFog(vW, cameraPosition);
        gl_FragColor = vec4(mix(c, fog.rgb, fog.a), 1.0);
      }`,
  })
}
