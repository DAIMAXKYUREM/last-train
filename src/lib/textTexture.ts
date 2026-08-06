import * as THREE from 'three'
import type { Section } from './content'

/**
 * Canvas-drawn textures for posters and signage.
 *
 * Deliberately graphic rather than typographic: big flat colour fields, a
 * large index numeral, a rule, and a short label. Japanese train advertising
 * is dense and poster-like, and a graphic-forward design also means the result
 * does not hinge on which font happens to be installed — the real prose lives
 * in the HTML panels, which use a proper webfont.
 */

const SANS =
  '"Hiragino Kaku Gothic ProN", "Yu Gothic", "Meiryo", "Segoe UI", system-ui, sans-serif'

function finish(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  tex.needsUpdate = true
  return tex
}

export function makePosterTexture(section: Section, index: number): THREE.CanvasTexture {
  const W = 512
  const H = 768
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  // Paper
  ctx.fillStyle = '#f2efe6'
  ctx.fillRect(0, 0, W, H)

  // Accent field across the top two-fifths
  ctx.fillStyle = section.accent
  ctx.fillRect(0, 0, W, H * 0.42)

  // Oversized index numeral, bled off the edge
  ctx.fillStyle = 'rgba(0,0,0,0.14)'
  ctx.font = `900 ${H * 0.42}px ${SANS}`
  ctx.textBaseline = 'alphabetic'
  ctx.fillText(String(index + 1).padStart(2, '0'), -14, H * 0.40)

  // Japanese sub-label, top right
  if (section.labelJa) {
    ctx.fillStyle = 'rgba(0,0,0,0.62)'
    ctx.font = `700 ${W * 0.09}px ${SANS}`
    ctx.textAlign = 'right'
    ctx.fillText(section.labelJa, W - 26, W * 0.16)
    ctx.textAlign = 'left'
  }

  // Rule
  ctx.fillStyle = '#1b1f26'
  ctx.fillRect(0, H * 0.42, W, 10)

  // Label
  ctx.fillStyle = '#12161c'
  ctx.font = `800 ${W * 0.155}px ${SANS}`
  ctx.fillText(section.label.toUpperCase(), 26, H * 0.42 + 96)

  // Heading
  ctx.fillStyle = '#4b5360'
  ctx.font = `500 ${W * 0.062}px ${SANS}`
  ctx.fillText(section.heading, 26, H * 0.42 + 150)

  // Faux body copy — grey bars, the way a poster reads at distance
  ctx.fillStyle = 'rgba(30,36,44,0.20)'
  let y = H * 0.42 + 196
  const widths = [0.82, 0.74, 0.86, 0.58, 0.79, 0.68, 0.41]
  for (const w of widths) {
    ctx.fillRect(26, y, (W - 52) * w, 9)
    y += 22
  }

  // Footer tab
  ctx.fillStyle = '#1b1f26'
  ctx.fillRect(0, H - 58, W, 58)
  ctx.fillStyle = section.accent
  ctx.font = `700 ${W * 0.05}px ${SANS}`
  ctx.fillText('TAP TO READ', 26, H - 21)

  return finish(canvas)
}

/**
 * Platform station board.
 *
 * Modelled on the real thing: station name large, kana above, and the adjacent
 * stops in the bottom corners with arrows. Those adjacent stops are the
 * neighbouring sections, so the board doubles as a line map of the site — you
 * can read where you are in the sequence without opening anything.
 */
export function makeStationSign(
  label: string,
  labelJa: string,
  accent: string,
  prev: string,
  next: string,
): THREE.CanvasTexture {
  const W = 1024
  const H = 256
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#f7f5ef'
  ctx.fillRect(0, 0, W, H)

  // Line colour stripe
  ctx.fillStyle = accent
  ctx.fillRect(0, 0, W, 16)
  ctx.fillRect(0, H - 52, W, 4)

  ctx.textAlign = 'center'

  // Kana above the name, as on JR boards
  if (labelJa) {
    ctx.fillStyle = '#6a7280'
    ctx.font = `500 ${H * 0.15}px ${SANS}`
    ctx.fillText(labelJa, W / 2, H * 0.29)
  }

  // Station name
  ctx.fillStyle = '#14181f'
  ctx.font = `800 ${H * 0.32}px ${SANS}`
  ctx.fillText(label.toUpperCase(), W / 2, H * 0.62)

  // Adjacent stops
  ctx.font = `500 ${H * 0.1}px ${SANS}`
  ctx.fillStyle = '#8a919c'
  ctx.textAlign = 'left'
  ctx.fillText(prev ? `← ${prev.toUpperCase()}` : '←', 26, H - 18)
  ctx.textAlign = 'right'
  ctx.fillText(next ? `${next.toUpperCase()} →` : '→', W - 26, H - 18)
  ctx.textAlign = 'left'

  return finish(canvas)
}

/**
 * Decorative advertising for the opposite wall — the side the camera does not
 * navigate. Purely graphic: colour fields, rules and bars, no legible text.
 * Real copy there would compete with the six posters that actually do
 * something, and unreadable fake copy is what fills a real carriage anyway.
 */
export function makeAdTexture(seed: number): THREE.CanvasTexture {
  const W = 512
  const H = 384
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  let s = seed
  const rand = () => {
    s = (s * 1664525 + 1013904223) % 4294967296
    return s / 4294967296
  }

  const palettes = [
    ['#f4efe3', '#2b3a55', '#e0644a'],
    ['#eef3f6', '#1d3b45', '#4fb0a5'],
    ['#faf3e0', '#3a2f4a', '#f0a93b'],
    ['#f0eef6', '#2a2440', '#8f7ad6'],
  ]
  const p = palettes[Math.floor(rand() * palettes.length)]

  ctx.fillStyle = p[0]
  ctx.fillRect(0, 0, W, H)

  // A block of colour, sometimes a circle instead
  if (rand() > 0.45) {
    ctx.fillStyle = p[1]
    ctx.fillRect(0, 0, W, H * (0.3 + rand() * 0.25))
  } else {
    ctx.fillStyle = p[2]
    ctx.beginPath()
    ctx.arc(W * (0.25 + rand() * 0.5), H * 0.3, H * 0.2, 0, Math.PI * 2)
    ctx.fill()
  }

  ctx.fillStyle = p[2]
  ctx.fillRect(0, H * 0.55, W * (0.3 + rand() * 0.4), 12)

  // Copy bars
  ctx.fillStyle = 'rgba(30,36,44,0.22)'
  let y = H * 0.63
  for (const w of [0.78, 0.62, 0.7, 0.44]) {
    ctx.fillRect(28, y, (W - 56) * w, 8)
    y += 20
  }

  ctx.fillStyle = p[1]
  ctx.fillRect(0, H - 26, W, 26)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  return tex
}

/** Amber LED destination board, as above the gangway doors. */
export function makeSignTexture(main: string, sub: string): THREE.CanvasTexture {
  const W = 512
  const H = 96
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#0a0a0c'
  ctx.fillRect(0, 0, W, H)

  ctx.fillStyle = '#ffb03a'
  ctx.font = `700 ${H * 0.46}px ${SANS}`
  ctx.textBaseline = 'middle'
  ctx.fillText(main, 18, H * 0.36)

  ctx.fillStyle = '#7fd4ff'
  ctx.font = `500 ${H * 0.26}px ${SANS}`
  ctx.fillText(sub, 18, H * 0.74)

  // LED scanline grid — sells "dot matrix" more than the type does
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = '#000'
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1)
  ctx.globalCompositeOperation = 'source-over'

  return finish(canvas)
}
