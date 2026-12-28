import * as THREE from 'three'
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'

/**
 * Instancing, with each copy judged on its own.
 *
 * A plain InstancedMesh is all or nothing: one fern in view draws every fern in
 * the city, each at full detail. Here every copy is tested against the view
 * and its reflection, given a level of detail by distance, and packed into the
 * front of a buffer that all of its parts share. Nothing is uploaded on a
 * frame where the answer has not changed.
 */

export type Part = { geo: THREE.BufferGeometry; mat: THREE.Material; cast: boolean }
/** Drawn from `from` metres outward, until the next level takes over. */
export type Level = { from: number; parts: Part[] }

const m = new THREE.Matrix4()
const s = new THREE.Sphere()

/** What the camera can see this frame, directly or in the wet street. */
export class View {
  private frustum = new THREE.Frustum()
  readonly at = new THREE.Vector3()

  set(cam: THREE.PerspectiveCamera) {
    cam.updateMatrixWorld()
    this.at.setFromMatrixPosition(cam.matrixWorld)
    this.frustum.setFromProjectionMatrix(m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse))
    return this
  }

  /** Mirroring the object about the street is the same test as mirroring the camera. */
  sees(x: number, y: number, z: number, r: number) {
    s.center.set(x, y, z)
    s.radius = r
    if (this.frustum.intersectsSphere(s)) return true
    s.center.y = -y
    return this.frustum.intersectsSphere(s)
  }
}

export const simplifierReady = () => MeshoptSimplifier.ready

/** The same surface in roughly `keep` of the triangles. */
export function simplify(g: THREE.BufferGeometry, keep: number, error = 0.08) {
  const p = g.attributes.position
  const count = g.index ? g.index.count : p.count
  if (!MeshoptSimplifier.supported || count < 600) return g
  const index = g.index ? new Uint32Array(g.index.array) : Uint32Array.from({ length: count }, (_, i) => i)
  const pos = p.array instanceof Float32Array && p.itemSize === 3 && !(p as unknown as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute ? p.array : null
  if (!pos) return g
  const [out] = MeshoptSimplifier.simplify(index, pos, 3, Math.floor((count * keep) / 3) * 3, error, ['Prune'])
  const far = new THREE.BufferGeometry()
  // The vertices stay where they are; only the list of triangles is new.
  for (const k of Object.keys(g.attributes)) far.setAttribute(k, g.attributes[k])
  far.setIndex(new THREE.BufferAttribute(out, 1))
  far.boundingBox = g.boundingBox
  far.boundingSphere = g.boundingSphere
  return far
}

export class Scatter {
  readonly group = new THREE.Group()
  private levels: { from: number; meshes: THREE.InstancedMesh[]; matrix: THREE.InstancedBufferAttribute; n: number }[]
  private balls: Float32Array
  private was: Int8Array
  private now: Int8Array
  private reach: number

  constructor(
    private xf: THREE.Matrix4[],
    levels: Level[],
    /** Not drawn at all beyond this many metres. */
    private max = Infinity,
  ) {
    const box = new THREE.Box3()
    for (const p of levels[0].parts) {
      p.geo.computeBoundingBox()
      box.union(p.geo.boundingBox!)
    }
    const ball = box.getBoundingSphere(new THREE.Sphere())
    this.balls = new Float32Array(xf.length * 4)
    xf.forEach((x, i) => {
      const b = ball.clone().applyMatrix4(x)
      this.balls.set([b.center.x, b.center.y, b.center.z, b.radius], i * 4)
    })
    // A caster just out of frame can still throw its shadow into it.
    this.reach = levels[0].parts.some((p) => p.cast) ? (box.max.y - box.min.y) * 0.85 : 0
    this.was = new Int8Array(xf.length).fill(0)
    this.now = new Int8Array(xf.length)
    this.levels = levels.map((l, k) => {
      const matrix = new THREE.InstancedBufferAttribute(new Float32Array(xf.length * 16), 16).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute
      const meshes = l.parts.map(({ geo, mat, cast }) => {
        const im = new THREE.InstancedMesh(geo, mat, 1)
        im.instanceMatrix = matrix
        im.castShadow = cast
        im.receiveShadow = true
        im.frustumCulled = false
        im.visible = k === 0
        this.group.add(im)
        return im
      })
      return { from: l.from, meshes, matrix, n: 0 }
    })
    // Until the first real frame, everything is on show: the sky probe needs it.
    this.pack(this.was)
  }

  private pack(level: Int8Array) {
    for (const l of this.levels) l.n = 0
    for (let i = 0; i < level.length; i++) {
      if (level[i] < 0) continue
      const l = this.levels[level[i]]
      this.xf[i].toArray(l.matrix.array, l.n++ * 16)
    }
    for (const l of this.levels) {
      l.matrix.clearUpdateRanges()
      l.matrix.addUpdateRange(0, l.n * 16)
      l.matrix.needsUpdate = l.n > 0
      for (const im of l.meshes) {
        im.count = l.n
        im.visible = l.n > 0
      }
    }
  }

  update(view: View) {
    const { balls, was, now, levels } = this
    let same = true
    for (let i = 0; i < now.length; i++) {
      const j = i * 4
      const d = Math.hypot(balls[j] - view.at.x, balls[j + 1] - view.at.y, balls[j + 2] - view.at.z)
      let k = -1
      if (d < this.max && view.sees(balls[j], balls[j + 1], balls[j + 2], balls[j + 3] + this.reach)) {
        k = 0
        // A metre of give either way, so nothing flickers on a boundary.
        while (k + 1 < levels.length && d > levels[k + 1].from + (was[i] > k ? -1 : 1)) k++
      }
      now[i] = k
      if (k !== was[i]) same = false
    }
    if (same) return
    this.pack(now)
    this.now = was
    this.was = now
  }

  get drawn() {
    return this.levels.map((l) => l.n)
  }

  get size() {
    return this.xf.length
  }
}
