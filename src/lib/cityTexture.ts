import * as THREE from 'three'
import { PALETTE } from './toon'

/**
 * The view out the window.
 *
 * Four layers, each scrolling at its own rate. Three are skyline; the fourth is
 * a near-field pass of catenary masts and streaking lights, which is the layer
 * that actually says "moving train" — distant buildings drift slowly enough
 * that on their own they read as a painted backdrop.
 *
 * All drawn to canvas: nothing to download, tiles seamlessly by construction,
 * and it can be regenerated at any resolution.
 */

/** Deterministic RNG so the skyline is identical on every load. */
function mulberry32(seed: number) {
  return function rand() {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Nudge a hex colour's lightness. Keeps buildings within a layer related but not identical. */
function shade(hex: string, amount: number): string {
  const c = new THREE.Color(hex)
  const hsl = { h: 0, s: 0, l: 0 }
  c.getHSL(hsl)
  c.setHSL(hsl.h, hsl.s, Math.max(0, Math.min(1, hsl.l + amount)))
  return `#${c.getHexString()}`
}

export type CityLayerSpec = {
  seed: number
  kind: 'skyline' | 'nearfield'
  color: string
  maxHeight: number
  minHeight: number
  widthRange: [number, number]
  litRatio: number
}

export const CITY_LAYERS: CityLayerSpec[] = [
  {
    seed: 1337,
    kind: 'skyline',
    color: PALETTE.cityFar,
    maxHeight: 0.4,
    minHeight: 0.12,
    widthRange: [26, 62],
    litRatio: 0.14,
  },
  {
    seed: 8642,
    kind: 'skyline',
    color: PALETTE.cityMid,
    maxHeight: 0.64,
    minHeight: 0.18,
    widthRange: [34, 82],
    litRatio: 0.2,
  },
  {
    seed: 4711,
    kind: 'skyline',
    color: PALETTE.cityNear,
    maxHeight: 0.92,
    minHeight: 0.26,
    widthRange: [52, 130],
    litRatio: 0.13,
  },
  {
    seed: 2029,
    kind: 'nearfield',
    color: '#05080f',
    maxHeight: 1,
    minHeight: 0.5,
    widthRange: [0, 0],
    litRatio: 0,
  },
]

const W = 1400
const H = 420

function newCanvas() {
  const canvas = document.createElement('canvas')
  canvas.width = W
  canvas.height = H
  return canvas
}

function finish(canvas: HTMLCanvasElement): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = THREE.RepeatWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.magFilter = THREE.LinearFilter
  tex.minFilter = THREE.LinearMipmapLinearFilter
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

type Ctx = CanvasRenderingContext2D

/** Windows. Three patterns, because a single uniform grid is what makes a skyline read as wallpaper. */
function drawWindows(
  ctx: Ctx,
  rand: () => number,
  x: number,
  y: number,
  w: number,
  h: number,
  litRatio: number,
) {
  const pattern = rand()

  if (pattern < 0.2) {
    // Ribbon windows — continuous horizontal bands, common on offices.
    for (let wy = y + 8; wy < y + h - 6; wy += 13) {
      if (rand() > 0.55) continue
      ctx.fillStyle = rand() > 0.8 ? PALETTE.lightCool : PALETTE.lightWarm
      ctx.globalAlpha = 0.18 + rand() * 0.4
      ctx.fillRect(x + 4, wy, w - 8, 4)
      ctx.globalAlpha = 1
    }
    return
  }

  if (pattern < 0.32) {
    // A floor or two fully lit, the rest dark — a cleaning crew still working.
    const cell = 10
    for (let wy = y + 6; wy < y + h - 6; wy += cell) {
      const floorLit = rand() > 0.86
      for (let wx = x + 5; wx < x + w - 6; wx += cell) {
        if (!floorLit && rand() > litRatio * 0.5) continue
        ctx.fillStyle = PALETTE.lightWarm
        ctx.globalAlpha = floorLit ? 0.55 + rand() * 0.35 : 0.3 + rand() * 0.4
        ctx.fillRect(wx, wy, cell - 5, cell - 6)
        ctx.globalAlpha = 1
      }
    }
    return
  }

  // Standard scattered grid.
  const cell = 9 + Math.floor(rand() * 3)
  for (let wy = y + 6; wy < y + h - 6; wy += cell) {
    for (let wx = x + 5; wx < x + w - 6; wx += cell) {
      if (rand() > litRatio) continue
      ctx.fillStyle = rand() > 0.82 ? PALETTE.lightCool : PALETTE.lightWarm
      ctx.globalAlpha = 0.3 + rand() * 0.65
      ctx.fillRect(wx, wy, cell - 4, cell - 5)
      ctx.globalAlpha = 1
    }
  }
}

/** Rooftop clutter — the thing that separates a skyline from a bar chart. */
function drawRoof(ctx: Ctx, rand: () => number, x: number, y: number, w: number, body: string) {
  const r = rand()

  if (r < 0.22) {
    // Antenna mast with a warning light.
    const mx = x + w * (0.3 + rand() * 0.4)
    const mh = 12 + rand() * 34
    ctx.fillStyle = body
    ctx.fillRect(mx - 1, y - mh, 2, mh)
    ctx.fillStyle = '#ff5a5a'
    ctx.globalAlpha = 0.75 + rand() * 0.25
    ctx.fillRect(mx - 1.5, y - mh - 3, 3, 3)
    ctx.globalAlpha = 1
  } else if (r < 0.4) {
    // Water tower / rooftop plant box.
    const bw = 10 + rand() * 18
    const bh = 6 + rand() * 12
    ctx.fillStyle = body
    ctx.fillRect(x + w * 0.2 + rand() * (w * 0.4), y - bh, bw, bh)
  } else if (r < 0.5) {
    // Stepped parapet.
    ctx.fillStyle = body
    ctx.fillRect(x + 3, y - 4, w - 6, 4)
  }
}

function makeSkyline(spec: CityLayerSpec): HTMLCanvasElement {
  const canvas = newCanvas()
  const ctx = canvas.getContext('2d')!
  const rand = mulberry32(spec.seed)

  ctx.clearRect(0, 0, W, H)

  const drawBuilding = (x: number, w: number, h: number, tint: number) => {
    const y = H - h
    const body = shade(spec.color, tint)

    ctx.fillStyle = body
    ctx.fillRect(x, y, w, h)

    // Setback: a narrower upper section on roughly a third of towers.
    let roofY = y
    let roofX = x
    let roofW = w
    if (h > H * 0.35 && rand() > 0.62) {
      const sw = w * (0.5 + rand() * 0.28)
      const sh = h * (0.15 + rand() * 0.25)
      const sx = x + (w - sw) / 2
      ctx.fillStyle = shade(spec.color, tint + 0.012)
      ctx.fillRect(sx, y - sh, sw, sh)
      drawWindows(ctx, rand, sx, y - sh, sw, sh, spec.litRatio)
      roofY = y - sh
      roofX = sx
      roofW = sw
    }

    drawWindows(ctx, rand, x, y, w, h, spec.litRatio)
    drawRoof(ctx, rand, roofX, roofY, roofW, body)

    // Occasional lit rooftop signage.
    if (w > 60 && rand() > 0.84) {
      const sw = w * 0.42
      ctx.fillStyle = rand() > 0.5 ? '#ff7a5c' : '#7fd4ff'
      ctx.globalAlpha = 0.5 + rand() * 0.3
      ctx.fillRect(x + w * 0.28, roofY + 8, sw, 5)
      ctx.globalAlpha = 1
    }
  }

  let x = -60
  while (x < W + 60) {
    const w = spec.widthRange[0] + rand() * (spec.widthRange[1] - spec.widthRange[0])
    // Occasional landmark tower breaking the roofline.
    const tall = rand() > 0.93
    const hFrac = tall
      ? spec.maxHeight * (1.05 + rand() * 0.2)
      : spec.minHeight + rand() * (spec.maxHeight - spec.minHeight)
    const h = Math.min(H * 0.98, H * hFrac)
    const tint = (rand() - 0.5) * 0.03

    drawBuilding(x, w, h, tint)
    if (x + w > W) drawBuilding(x - W, w, h, tint) // wrap the overhang, seamless tile

    x += w + rand() * 10
  }

  // Light pollution haze along the base, tying the layer into the sky.
  const haze = ctx.createLinearGradient(0, H * 0.72, 0, H)
  haze.addColorStop(0, 'rgba(60,80,130,0)')
  haze.addColorStop(1, 'rgba(90,115,170,0.28)')
  ctx.fillStyle = haze
  ctx.globalCompositeOperation = 'source-atop'
  ctx.fillRect(0, H * 0.72, W, H * 0.28)
  ctx.globalCompositeOperation = 'source-over'

  return canvas
}

/**
 * Near-field pass: catenary masts and light streaks.
 *
 * Lights are drawn pre-elongated rather than relying on motion blur — at this
 * scroll speed a horizontally smeared gradient reads exactly like a light
 * whipping past, and it costs nothing.
 */
function makeNearField(spec: CityLayerSpec): HTMLCanvasElement {
  const canvas = newCanvas()
  const ctx = canvas.getContext('2d')!
  const rand = mulberry32(spec.seed)

  ctx.clearRect(0, 0, W, H)

  const streak = (x: number, y: number, len: number, color: string, alpha: number) => {
    const g = ctx.createLinearGradient(x - len / 2, 0, x + len / 2, 0)
    g.addColorStop(0, 'rgba(0,0,0,0)')
    g.addColorStop(0.5, color)
    g.addColorStop(1, 'rgba(0,0,0,0)')
    ctx.fillStyle = g
    ctx.globalAlpha = alpha
    ctx.fillRect(x - len / 2, y - 2.5, len, 5)
    ctx.globalAlpha = 1
  }

  const mast = (x: number) => {
    ctx.fillStyle = spec.color
    ctx.fillRect(x, 0, 7, H) // vertical catenary support
    ctx.fillRect(x - 26, H * 0.06, 60, 5) // cantilever arm
    ctx.fillRect(x - 20, H * 0.14, 40, 3)
  }

  // Masts at a steady pitch — regularity is what makes them read as trackside.
  for (let x = 0; x < W; x += 175) {
    mast(x)
    if (x + 34 > W) mast(x - W)
  }

  // Trackside lamps, lit windows of low buildings, and signal lights.
  for (let i = 0; i < 90; i++) {
    const x = rand() * W
    const y = H * (0.25 + rand() * 0.7)
    const roll = rand()
    if (roll > 0.9) streak(x, y, 90 + rand() * 70, '#7dff9e', 0.5) // signal green
    else if (roll > 0.84) streak(x, y, 80 + rand() * 60, '#ff6b6b', 0.45) // signal red
    else if (roll > 0.5) streak(x, y, 130 + rand() * 130, PALETTE.lightWarm, 0.4 + rand() * 0.3)
    else streak(x, y, 60 + rand() * 90, PALETTE.lightCool, 0.2 + rand() * 0.3)
  }

  // Low trackside structures along the bottom — sheds, fences, retaining wall.
  ctx.fillStyle = spec.color
  let x = 0
  while (x < W) {
    const w = 40 + rand() * 120
    const h = H * (0.06 + rand() * 0.14)
    ctx.fillRect(x, H - h, w, h)
    x += w + rand() * 60
  }

  return canvas
}

export function makeCityTexture(spec: CityLayerSpec): THREE.CanvasTexture {
  return finish(spec.kind === 'nearfield' ? makeNearField(spec) : makeSkyline(spec))
}
