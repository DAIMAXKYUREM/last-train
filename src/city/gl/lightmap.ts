import * as THREE from 'three'
import { LIGHT_EXTENT, U } from './shared'

export type FixedLight = { x: number; z: number; h: number; color: THREE.Color; power: number }

/** Splat every fixed light into a top-down irradiance map. See pbr.ts for why. */
export function bakeLights(lights: FixedLight[], size = 320) {
  const data = new Float32Array(size * size * 4)
  const m = LIGHT_EXTENT / size
  for (const l of lights) {
    const reach = Math.min(34, l.h * 5 + 8)
    const cx = (l.x / LIGHT_EXTENT + 0.5) * size
    const cz = (l.z / LIGHT_EXTENT + 0.5) * size
    const r = Math.ceil(reach / m)
    for (let j = Math.max(0, Math.floor(cz - r)); j < Math.min(size, cz + r); j++)
      for (let i = Math.max(0, Math.floor(cx - r)); i < Math.min(size, cx + r); i++) {
        const dx = (i + 0.5 - cx) * m
        const dz = (j + 0.5 - cz) * m
        const d2 = dx * dx + dz * dz
        const edge = 1 - d2 / (reach * reach)
        if (edge <= 0) continue
        const e = (l.power * l.h * l.h * l.h) / Math.pow(d2 + l.h * l.h, 1.5) / l.h
        const k = (j * size + i) * 4
        const f = e * edge * edge
        data[k] += l.color.r * f
        data[k + 1] += l.color.g * f
        data[k + 2] += l.color.b * f
      }
  }
  const half = new Uint16Array(size * size * 4)
  for (let i = 0; i < data.length; i++) half[i] = THREE.DataUtils.toHalfFloat(Math.min(60, i % 4 === 3 ? 1 : data[i]))
  const tex = new THREE.DataTexture(half, size, size, THREE.RGBAFormat, THREE.HalfFloatType)
  tex.minFilter = tex.magFilter = THREE.LinearFilter
  tex.needsUpdate = true
  U.uLightMap.value = tex
  return tex
}
