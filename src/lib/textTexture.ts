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

/**
 * Poster artwork, one layout per section.
 *
 * Recolouring a single template is not theming — every poster still reads as
 * the same poster. These are eight different compositions, so the rack scans
 * as a row of distinct printed things the way a real ad rack does, and you can
 * tell which section you are looking at from across the carriage before any of
 * the type is legible.
 */
export function makePosterTexture(section: Section, index: number): THREE.CanvasTexture {
  const W = 512
  const H = 768
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  const num = String(index + 1).padStart(2, '0')

  ctx.fillStyle = '#f2efe6'
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'alphabetic'

  /** Grey bars standing in for body copy — how a poster reads at distance. */
  const copy = (x: number, y: number, width: number, rows: number[], alpha = 0.2) => {
    ctx.fillStyle = `rgba(30,36,44,${alpha})`
    let cy = y
    for (const r of rows) {
      ctx.fillRect(x, cy, width * r, 8)
      cy += 20
    }
  }

  const kana = (x: number, y: number, align: CanvasTextAlign, color: string) => {
    if (!section.labelJa) return
    ctx.fillStyle = color
    ctx.font = `700 ${W * 0.085}px ${SANS}`
    ctx.textAlign = align
    ctx.fillText(section.labelJa, x, y)
    ctx.textAlign = 'left'
  }

  switch (section.poster) {
    case 'timeline': {
      ctx.fillStyle = section.accent
      ctx.fillRect(0, 0, 54, H)
      kana(W - 26, 72, 'right', 'rgba(0,0,0,0.42)')

      ctx.fillStyle = '#12161c'
      ctx.font = `800 ${W * 0.125}px ${SANS}`
      ctx.fillText(section.label.toUpperCase(), 84, 150)

      // Stations on a line: node, stem, block of copy
      let y = 240
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = section.accent
        ctx.beginPath()
        ctx.arc(27, y, 13 - i * 1.5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'rgba(30,36,44,0.5)'
        ctx.fillRect(84, y - 12, 120, 7)
        copy(84, y + 4, W - 130, [0.9, 0.62])
        y += 108
      }
      break
    }

    case 'journal': {
      ctx.strokeStyle = section.accent
      ctx.lineWidth = 7
      ctx.strokeRect(26, 26, W - 52, H - 52)

      ctx.textAlign = 'center'
      ctx.fillStyle = '#5a6270'
      ctx.font = `500 ${W * 0.05}px ${SANS}`
      ctx.fillText(`VOL. ${num}  ·  PEER REVIEWED`, W / 2, 120)

      ctx.fillStyle = '#12161c'
      ctx.fillRect(W / 2 - 70, 148, 140, 3)

      ctx.font = `800 ${W * 0.13}px ${SANS}`
      ctx.fillText(section.label.toUpperCase(), W / 2, 250)
      if (section.labelJa) {
        ctx.fillStyle = 'rgba(0,0,0,0.45)'
        ctx.font = `500 ${W * 0.07}px ${SANS}`
        ctx.fillText(section.labelJa, W / 2, 300)
      }
      ctx.textAlign = 'left'

      ctx.fillStyle = section.accent
      ctx.fillRect(70, 348, W - 140, 4)
      copy(70, 390, W - 140, [1, 0.86, 0.94, 0.4], 0.24)
      copy(70, 530, W - 140, [0.92, 1, 0.68], 0.24)
      break
    }

    case 'grid': {
      ctx.fillStyle = section.accent
      ctx.fillRect(0, 0, W, 92)
      kana(W - 26, 62, 'right', 'rgba(0,0,0,0.5)')
      ctx.fillStyle = '#12161c'
      ctx.font = `800 ${W * 0.1}px ${SANS}`
      ctx.fillText(section.label.toUpperCase(), 26, 64)

      // Tile field, densities varying like a skills matrix
      const cols = 5
      const size = (W - 52 - (cols - 1) * 12) / cols
      let n = 0
      for (let r = 0; r < 7; r++) {
        for (let c = 0; c < cols; c++) {
          n++
          const on = (n * 7919) % 11 > 3
          ctx.fillStyle = on ? section.accent : 'rgba(30,36,44,0.1)'
          ctx.globalAlpha = on ? 0.35 + ((n * 37) % 60) / 100 : 1
          ctx.fillRect(26 + c * (size + 12), 130 + r * (size + 12), size, size)
          ctx.globalAlpha = 1
        }
      }
      break
    }

    case 'rank': {
      ctx.fillStyle = section.accent
      ctx.beginPath()
      ctx.arc(W / 2, 268, 158, 0, Math.PI * 2)
      ctx.fill()

      ctx.textAlign = 'center'
      ctx.fillStyle = 'rgba(0,0,0,0.78)'
      ctx.font = `900 ${W * 0.34}px ${SANS}`
      ctx.fillText(num, W / 2, 318)

      ctx.fillStyle = '#12161c'
      ctx.font = `800 ${W * 0.13}px ${SANS}`
      ctx.fillText(section.label.toUpperCase(), W / 2, 500)
      if (section.labelJa) {
        ctx.fillStyle = 'rgba(0,0,0,0.42)'
        ctx.font = `600 ${W * 0.07}px ${SANS}`
        ctx.fillText(section.labelJa, W / 2, 548)
      }
      ctx.textAlign = 'left'

      // Ribbons under the disc
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = 'rgba(30,36,44,0.16)'
        ctx.fillRect(70, 592 + i * 22, (W - 140) * (0.95 - i * 0.17), 9)
      }
      break
    }

    case 'portrait': {
      ctx.fillStyle = section.accent
      ctx.fillRect(0, 0, W, H)
      ctx.fillStyle = '#f2efe6'
      ctx.fillRect(40, 40, W - 80, H - 190)

      // Head-and-shoulders block, abstract
      ctx.fillStyle = section.accent
      ctx.globalAlpha = 0.55
      ctx.beginPath()
      ctx.arc(W / 2, 300, 96, 0, Math.PI * 2)
      ctx.fill()
      ctx.beginPath()
      ctx.ellipse(W / 2, 560, 168, 130, 0, Math.PI, 0)
      ctx.fill()
      ctx.globalAlpha = 1

      ctx.textAlign = 'center'
      ctx.fillStyle = '#12161c'
      ctx.font = `800 ${W * 0.12}px ${SANS}`
      ctx.fillText(section.label.toUpperCase(), W / 2, H - 128)
      ctx.textAlign = 'left'
      kana(W - 66, 108, 'right', 'rgba(0,0,0,0.35)')
      break
    }

    case 'card': {
      ctx.fillStyle = '#12161c'
      ctx.fillRect(0, H * 0.3, W, H * 0.4)
      ctx.fillStyle = section.accent
      ctx.fillRect(0, H * 0.3, 16, H * 0.4)

      ctx.fillStyle = '#f2efe6'
      ctx.font = `800 ${W * 0.12}px ${SANS}`
      ctx.fillText(section.label.toUpperCase(), 52, H * 0.3 + 110)
      if (section.labelJa) {
        ctx.fillStyle = section.accent
        ctx.font = `600 ${W * 0.07}px ${SANS}`
        ctx.fillText(section.labelJa, 52, H * 0.3 + 164)
      }
      copy(52, H * 0.3 + 208, W - 110, [0.7, 0.52], 0.3)

      ctx.fillStyle = section.accent
      ctx.beginPath()
      ctx.arc(W - 86, 120, 44, 0, Math.PI * 2)
      ctx.fill()
      copy(52, H * 0.75, W - 110, [0.86, 0.64, 0.4])
      break
    }

    case 'plain': {
      ctx.fillStyle = '#12161c'
      ctx.fillRect(26, 120, W - 52, 3)
      ctx.font = `800 ${W * 0.11}px ${SANS}`
      ctx.fillText(section.label.toUpperCase(), 26, 100)
      kana(W - 26, 176, 'right', 'rgba(0,0,0,0.4)')
      copy(26, 210, W - 52, [0.9, 0.72, 0.84, 0.5, 0.78, 0.66, 0.9, 0.44, 0.7])
      ctx.fillStyle = section.accent
      ctx.fillRect(26, 470, 150, 6)
      break
    }

    default: {
      // 'bold' — oversized numeral bleeding off the accent field
      ctx.fillStyle = section.accent
      ctx.fillRect(0, 0, W, H * 0.42)

      ctx.fillStyle = 'rgba(0,0,0,0.14)'
      ctx.font = `900 ${H * 0.42}px ${SANS}`
      ctx.fillText(num, -14, H * 0.4)

      kana(W - 26, W * 0.16, 'right', 'rgba(0,0,0,0.62)')

      ctx.fillStyle = '#1b1f26'
      ctx.fillRect(0, H * 0.42, W, 10)

      ctx.fillStyle = '#12161c'
      ctx.font = `800 ${W * 0.155}px ${SANS}`
      ctx.fillText(section.label.toUpperCase(), 26, H * 0.42 + 96)

      ctx.fillStyle = '#4b5360'
      ctx.font = `500 ${W * 0.062}px ${SANS}`
      ctx.fillText(section.heading, 26, H * 0.42 + 150)

      copy(26, H * 0.42 + 188, W - 52, [0.82, 0.74, 0.86, 0.58, 0.79, 0.68, 0.41])
      break
    }
  }

  // Shared footer tab — the one thing every poster keeps, because it is the
  // affordance that tells you the rack is clickable at all.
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

/**
 * The carriage television.
 *
 * Two states. With a track loaded it is a now-playing card; with nothing to
 * play it shows colour bars, which is both the honest state for a set with no
 * signal and considerably more charming than an empty rectangle.
 *
 * This is the surface a conversational agent would eventually render into —
 * the geometry, the click target and the glow all stay as they are; only what
 * gets drawn here changes.
 */
export function makeTVTexture(
  title: string | null,
  subtitle: string,
  playing: boolean,
): THREE.CanvasTexture {
  const W = 512
  const H = 288
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!

  if (!title) {
    // SMPTE-ish bars
    const bars = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0']
    const bw = W / bars.length
    bars.forEach((c, i) => {
      ctx.fillStyle = c
      ctx.fillRect(i * bw, 0, bw + 1, H * 0.74)
    })
    ctx.fillStyle = '#0b0b0d'
    ctx.fillRect(0, H * 0.74, W, H * 0.26)

    ctx.fillStyle = '#e8e8e8'
    ctx.font = `700 ${H * 0.11}px ${SANS}`
    ctx.textAlign = 'center'
    ctx.fillText('NO SIGNAL', W / 2, H * 0.9)
    ctx.textAlign = 'left'
  } else {
    ctx.fillStyle = '#0d1119'
    ctx.fillRect(0, 0, W, H)

    ctx.fillStyle = playing ? '#7dd3a0' : '#8a919c'
    ctx.font = `700 ${H * 0.062}px ${SANS}`
    ctx.fillText(playing ? '♪  NOW PLAYING' : '❙❙  PAUSED', 26, 48)

    ctx.fillStyle = '#f2f5f8'
    ctx.font = `800 ${H * 0.125}px ${SANS}`
    ctx.fillText(title.slice(0, 26), 26, 118)

    ctx.fillStyle = '#8a919c'
    ctx.font = `500 ${H * 0.072}px ${SANS}`
    ctx.fillText(subtitle.slice(0, 34), 26, 158)

    // Level meter — decorative, but it is what a screen like this would show
    for (let i = 0; i < 34; i++) {
      const h = 6 + ((i * 37) % 29)
      ctx.fillStyle = playing ? '#4f7fb8' : '#2a3140'
      ctx.fillRect(26 + i * 13, H - 42 - h, 7, h)
    }
  }

  // Scanlines over everything, so it reads as a screen rather than a poster
  ctx.globalCompositeOperation = 'destination-out'
  ctx.fillStyle = '#000'
  for (let y = 0; y < H; y += 3) ctx.fillRect(0, y, W, 1)
  ctx.globalCompositeOperation = 'source-over'

  return finish(canvas)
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
