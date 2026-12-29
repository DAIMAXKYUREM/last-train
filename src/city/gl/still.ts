import * as THREE from 'three'
import type { Built } from './kit'

/**
 * Everything that never moves, drawn as if it were one object.
 *
 * Nine buildings built from the same few surfaces would otherwise submit those
 * surfaces nine times over, in the reflection and again on screen. Here the
 * whole city's cladding is one buffer, its ceramic another, and so on, cut into
 * slices so that only the part in front of you is drawn; and the
 * sun, which does not care what a wall is made of, gets one plain silhouette
 * per building.
 */

const count = (m: THREE.Mesh) => m.geometry.index?.count ?? m.geometry.attributes.position.count

/** Draws in the shadow pass and nowhere else. */
export function shadowOnly<T extends THREE.Mesh>(mesh: T) {
  const g = mesh.geometry
  mesh.castShadow = true
  mesh.receiveShadow = false
  g.setDrawRange(0, 0)
  mesh.onBeforeShadow = () => g.setDrawRange(0, Infinity)
  mesh.onAfterShadow = () => g.setDrawRange(0, 0)
  return mesh
}

export const unseen = () => new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false })

/** Same size on every axis and stored as plain floats: safe to copy with `write`. */
function rigid(m: THREE.Mesh) {
  const e = m.matrixWorld.elements
  const [a, b, c] = [0, 4, 8].map((k) => Math.hypot(e[k], e[k + 1], e[k + 2]))
  return Math.abs(a - b) < 1e-3 && Math.abs(a - c) < 1e-3 && ['position', 'normal', 'color', 'uv'].every((k) => !m.geometry.attributes[k] || m.geometry.attributes[k].array instanceof Float32Array)
}

/** Run a building's clock and see which of its parts stay exactly where they were. */
function findStill(b: Built, surfaces: Set<THREE.Material>) {
  const all: THREE.Mesh[] = []
  b.group.updateMatrixWorld(true)
  b.group.traverseVisible((o) => {
    const m = o as THREE.Mesh
    if (m.isMesh && !m.children.length && !(m as THREE.InstancedMesh).isInstancedMesh && !(m as THREE.SkinnedMesh).isSkinnedMesh && surfaces.has(m.material as THREE.Material) && rigid(m)) all.push(m)
  })
  const before = all.map((m) => m.matrixWorld.clone())
  for (const t of [1.7, 5.3]) b.update?.(t, 0.4, 1)
  b.group.updateMatrixWorld(true)
  const seen = new Set<THREE.Object3D>()
  b.group.traverseVisible((o) => void seen.add(o))
  return all.filter((m, i) => seen.has(m) && m.matrixWorld.equals(before[i]))
}

/**
 * Copy triples into place through the mesh's transform; `w` is 1 for points, 0
 * for directions. Buildings are only ever turned and moved, never stretched,
 * so directions need no more than the rotation. A million vertices go through
 * here while someone is watching a loading bar, hence the plain arithmetic.
 */
function write(m: THREE.Mesh, from: ArrayLike<number>, to: Float32Array, at: number, w: 0 | 1) {
  const e = m.matrixWorld.elements
  const ix = m.geometry.index?.array
  const s = w ? 1 : 1 / Math.hypot(e[0], e[1], e[2])
  for (let i = 0, n = count(m); i < n; i++, at += 3) {
    const k = (ix ? ix[i] : i) * 3
    const x = from[k]
    const y = from[k + 1]
    const z = from[k + 2]
    to[at] = (e[0] * x + e[4] * y + e[8] * z) * s + e[12] * w
    to[at + 1] = (e[1] * x + e[5] * y + e[9] * z) * s + e[13] * w
    to[at + 2] = (e[2] * x + e[6] * y + e[10] * z) * s + e[14] * w
  }
}

function silhouette(meshes: THREE.Mesh[]) {
  const pos = new Float32Array(meshes.reduce((s, m) => s + count(m), 0) * 3)
  let w = 0
  for (const m of meshes) {
    write(m, m.geometry.attributes.position.array, pos, w, 1)
    w += count(m) * 3
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
  g.computeBoundingSphere()
  return shadowOnly(new THREE.Mesh(g, unseen()))
}

/** Slices of the city, like a cake with the middle cut out, so what is behind you is not drawn. */
const SLICES = 9
const slice = (x: number, z: number) => (x * x + z * z < 484 ? 0 : 1 + Math.min(SLICES - 1, Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * SLICES)))

/** One buffer for the whole surface, sorted into slices; each slice is a mesh that draws its own run of it. */
function sliced(from: Record<string, [Float32Array, number]>, n: number, mat: THREE.Material, receive: boolean) {
  const p = from.position[0]
  const tris = n / 3
  const where = new Uint8Array(tris)
  const size = new Uint32Array(SLICES + 2)
  for (let t = 0, i = 0; t < tris; t++, i += 9) size[(where[t] = slice((p[i] + p[i + 3] + p[i + 6]) / 3, (p[i + 2] + p[i + 5] + p[i + 8]) / 3)) + 1]++
  for (let k = 1; k < size.length; k++) size[k] += size[k - 1]
  const next = size.slice()
  const to = new Uint32Array(tris)
  for (let t = 0; t < tris; t++) to[t] = next[where[t]]++
  const shared: Record<string, THREE.BufferAttribute> = {}
  for (const [k, [a, w]] of Object.entries(from)) {
    const out = new Float32Array(a.length)
    const run = w * 3
    for (let t = 0; t < tris; t++) for (let q = 0, i = t * run, j = to[t] * run; q < run; q++) out[j + q] = a[i + q]
    shared[k] = new THREE.BufferAttribute(out, w)
  }
  const sorted = shared.position.array
  const meshes: THREE.Mesh[] = []
  for (let k = 0; k <= SLICES; k++) {
    const [a, b] = [size[k], size[k + 1]]
    if (a === b) continue
    const g = new THREE.BufferGeometry()
    for (const [name, attr] of Object.entries(shared)) g.setAttribute(name, attr)
    g.setDrawRange(a * 3, (b - a) * 3)
    const box = new THREE.Box3()
    for (let i = a * 9; i < b * 9; i += 3) box.expandByPoint(v.set(sorted[i], sorted[i + 1], sorted[i + 2]))
    g.boundingBox = box
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere())
    const m = new THREE.Mesh(g, mat)
    m.receiveShadow = receive
    meshes.push(m)
  }
  return meshes
}
const v = new THREE.Vector3()

function fuse(meshes: THREE.Mesh[], mat: THREE.Material) {
  const n = meshes.reduce((s, m) => s + count(m), 0)
  const textured = Boolean((mat as THREE.MeshStandardMaterial).normalMap)
  const pos = new Float32Array(n * 3)
  const nor = new Float32Array(n * 3)
  const col = new Float32Array(n * 3).fill(1)
  const uv = textured ? new Float32Array(n * 2) : null
  let w = 0
  for (const m of meshes) {
    const a = m.geometry.attributes
    const ix = m.geometry.index?.array
    write(m, a.position.array, pos, w * 3, 1)
    write(m, a.normal.array, nor, w * 3, 0)
    for (let i = 0; i < count(m); i++, w++) {
      const k = ix ? ix[i] : i
      if (a.color) for (let q = 0; q < 3; q++) col[w * 3 + q] = a.color.array[k * 3 + q]
      if (uv && a.uv) for (let q = 0; q < 2; q++) uv[w * 2 + q] = a.uv.array[k * 2 + q]
    }
  }
  return sliced({ position: [pos, 3], normal: [nor, 3], color: [col, 3], ...(uv ? { uv: [uv, 2] as [Float32Array, number] } : {}) }, n, mat, meshes[0].receiveShadow)
}

export function settle(parts: Built[], surfaces: Set<THREE.Material>, skip: Set<THREE.Object3D>) {
  const city = new THREE.Group()
  const shades: THREE.Mesh[] = []
  const bins = new Map<THREE.Material, THREE.Mesh[]>()
  let merged = 0
  for (const b of parts) {
    const still = findStill(b, surfaces).filter((m) => {
      for (let o: THREE.Object3D | null = m; o; o = o.parent) if (skip.has(o)) return false
      return true
    })
    const casters = still.filter((m) => m.castShadow)
    if (casters.length) shades.push(silhouette(casters))
    for (const m of still) {
      const mat = m.material as THREE.Material
      bins.set(mat, [...(bins.get(mat) ?? []), m])
      merged++
    }
  }
  for (const [mat, meshes] of bins) {
    city.add(...fuse(meshes, mat))
    meshes.forEach((m) => m.removeFromParent())
  }
  city.add(...shades)
  city.children.forEach((m) => (m.matrixAutoUpdate = false))
  return { city, shades, merged }
}
