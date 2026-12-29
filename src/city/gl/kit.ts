import * as THREE from 'three'
import type { Place } from '../places'
import { Batch } from './batch'
import { canvasTex, holoMat, textCanvas } from './holo'
import type { FixedLight } from './lightmap'
import type { Mats } from './pbr'
import { glow } from './shared'
import type { Scatter } from './scatter'

export type Collider =
  | { t: 'circle'; x: number; z: number; r: number; h: number }
  | { t: 'box'; x: number; z: number; hw: number; hd: number; rot: number; h: number }

export type Zone = {
  id: string
  x: number
  z: number
  r: number
  /** What the prompt says. */
  label: string
  kind: 'place' | 'game' | 'link' | 'car' | 'vend'
  /** Place id for 'place', game id for 'game', url for 'link', car number for 'car'. */
  target: string
  /** Paper or project to scroll to. */
  focus?: string
}

export type Built = {
  group: THREE.Group
  colliders: Collider[]
  zones: Zone[]
  lights: FixedLight[]
  /** `near` is 1 at the forecourt and 0 beyond ~40 m. */
  update?: (t: number, dt: number, near: number) => void
  /** Heavy or additive parts left out of the street reflection. */
  noMirror?: THREE.Object3D[]
  /** Moving text. Drawn over the finished picture at full resolution, and hides itself behind things. */
  over?: THREE.Object3D[]
  /** Repeated things that are culled and detailed copy by copy. */
  scatter?: Scatter[]
}

export type Ctx = { mats: Mats; place: Place; detail: number }

/** Rotation that faces a building's front toward the plaza. */
export const facing = (p: { x: number; z: number }) => Math.atan2(-p.x, -p.z)

/** Local (forward = toward plaza) to world. */
export function toWorld(p: Place, lx: number, lz: number, rot = facing(p)) {
  const c = Math.cos(rot)
  const s = Math.sin(rot)
  return { x: p.x + lx * c + lz * s, z: p.z - lx * s + lz * c }
}

const ICONS: Record<'read' | 'play' | 'go', (c: CanvasRenderingContext2D) => void> = {
  read(c) {
    c.strokeRect(74, 56, 108, 144)
    for (const [y, w] of [[92, 68], [122, 68], [152, 42]]) {
      c.beginPath()
      c.moveTo(94, y)
      c.lineTo(94 + w, y)
      c.stroke()
    }
  },
  play(c) {
    c.beginPath()
    c.moveTo(92, 62)
    c.lineTo(188, 128)
    c.lineTo(92, 194)
    c.closePath()
    c.stroke()
  },
  go(c) {
    c.beginPath()
    c.moveTo(62, 128)
    c.lineTo(190, 128)
    c.moveTo(140, 74)
    c.lineTo(194, 128)
    c.lineTo(140, 182)
    c.stroke()
  },
}

/** The thing you walk up to. A leaning blade with an icon floating above it. */
export function terminal(b: Batch, at: { x: number; z: number }, rot: number, accent: string, icon: 'read' | 'play' | 'go') {
  const m = new THREE.Matrix4().makeRotationY(rot).setPosition(at.x, 0, at.z)
  const put = (mat: 'hull' | 'metal' | 'neon' | 'stone', geo: THREE.BufferGeometry, x: number, y: number, z: number, rx = 0, color?: THREE.Color) =>
    b.add(mat, geo, { matrix: m.clone().multiply(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, 0, 0)), new THREE.Vector3(1, 1, 1))), color })
  put('hull', new THREE.CylinderGeometry(0.44, 0.5, 0.1, 40), 0, 0.05, 0)
  put('neon', new THREE.TorusGeometry(0.47, 0.012, 8, 64).rotateX(Math.PI / 2), 0, 0.11, 0, 0, glow(accent, 5))
  put('metal', new THREE.BoxGeometry(0.34, 1.02, 0.09), 0, 0.6, 0, -0.14)
  put('stone', new THREE.BoxGeometry(0.62, 0.42, 0.035), 0, 1.16, 0.02, -0.62)
  put('neon', new THREE.BoxGeometry(0.64, 0.012, 0.04), 0, 1.02, 0.145, -0.62, glow(accent, 4))
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  ctx.strokeStyle = accent
  ctx.lineWidth = 11
  ctx.lineJoin = ctx.lineCap = 'round'
  ICONS[icon](ctx)
  ctx.lineWidth = 4
  ctx.globalAlpha = 0.75
  ctx.beginPath()
  ctx.arc(128, 128, 120, 0, Math.PI * 2)
  ctx.stroke()
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), holoMat(canvasTex(c), 2.2))
  mesh.position.set(at.x, 1.95, at.z)
  mesh.userData.spin = true
  return mesh
}

/** Building name, floating over the forecourt and always turned to you. */
export function nameTag(place: Place) {
  const c = textCanvas(
    [
      { text: place.name, size: 92, weight: 600 },
      { text: place.holds, size: 44, weight: 400, color: place.accent, gap: 4 },
    ],
    { w: 1024 },
  )
  const h = 1024 / c.width
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, (c.height / c.width) * h), holoMat(canvasTex(c), 1.5, { near: 15, far: 210 }))
  mesh.position.set(place.x, place.tag, place.z)
  mesh.userData.tag = true
  mesh.renderOrder = 15
  return mesh
}
