import * as THREE from 'three'
import type { GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { BOUND, PLACES, RING, ROAD_HALF } from '../places'
import { Batch, sweep, unpack } from './batch'
import { canvasTex, screenMat, textCanvas } from './holo'
import { hang } from './flight'
import type { Built, Collider, Zone } from './kit'
import type { FixedLight } from './lightmap'
import { lanterns, type Neon } from './neon'
import { patchPBR, type Mats } from './pbr'
import { Scatter, simplify, type Part } from './scatter'
import { glow, rng } from './shared'

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

const spokes = PLACES.filter((p) => p.id !== 'reactor')

function distToSpokes(x: number, z: number) {
  let d = 1e9
  for (const p of spokes) {
    const l2 = p.x * p.x + p.z * p.z
    const t = Math.max(0, Math.min(1, (x * p.x + z * p.z) / l2))
    d = Math.min(d, Math.hypot(x - p.x * t, z - p.z * t))
  }
  return d
}

const free = (x: number, z: number, pad: number) =>
  distToSpokes(x, z) > ROAD_HALF + pad &&
  Math.abs(Math.hypot(x, z) - RING.r) > RING.half + pad &&
  Math.hypot(x, z) > 17.5 + pad &&
  PLACES.every((p) => p.id === 'reactor' || Math.hypot(p.x - x, p.z - z) > p.court + pad)

const parts = (g: THREE.Group): Part[] => (g.children as THREE.Mesh[]).map((m) => ({ geo: m.geometry, mat: m.material as THREE.Material, cast: m.castShadow }))

/** A six-sided block with its corners and edges eased, as poured concrete has. */
function eased(rad: number, y0: number, y1: number, bevel: number) {
  const s = new THREE.Shape()
  const at = (i: number) => new THREE.Vector2(Math.sin((i / 6) * Math.PI * 2), Math.cos((i / 6) * Math.PI * 2)).multiplyScalar(rad - bevel)
  for (let i = 0; i < 6; i++) {
    const [a, b, c] = [at(i), at(i + 1), at(i + 2)]
    const from = b.clone().lerp(a, 0.14)
    const to = b.clone().lerp(c, 0.14)
    if (i) s.lineTo(from.x, from.y)
    else s.moveTo(from.x, from.y)
    s.quadraticCurveTo(b.x, b.y, to.x, to.y)
  }
  s.closePath()
  const g = new THREE.ExtrudeGeometry(s, { depth: y1 - y0 - bevel * 2, bevelEnabled: true, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3, curveSegments: 5 })
  return toCreasedNormals(g.translate(0, 0, y0 + bevel).rotateX(-Math.PI / 2), 0.7)
}

export function buildStreet(mats: Mats, models: { tree: GLTF | null; fern: GLTF | null }, detail: number, neon: Neon, keepClear: [number, number, number][]): Built {
  const group = new THREE.Group()
  const scatter: Scatter[] = []
  const put = (s: Scatter) => {
    scatter.push(s)
    group.add(s.group)
    return s
  }
  const colliders: Collider[] = []
  const lights: FixedLight[] = []
  const r = rng(99)
  const xf = (x: number, y: number, z: number, rot: number, s = 1) =>
    new THREE.Matrix4().compose(V(x, y, z), new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), rot), V(s, s, s))

  /* Lamps: a mast that bends over the road and becomes the light. */
  const lampB = new Batch()
  const mast = new THREE.CatmullRomCurve3([V(0, 0, 0), V(0, 2.6, 0), V(0, 5, 0.12), V(0, 6.15, 0.95), V(0, 6.42, 2.5)])
  lampB.add('hull', sweep(mast, 0.17, 0.26, 60, false, V(1, 0, 0)))
  lampB.cyl('hull', 0.2, 0.3, 0.5, [0, 0.25, 0], { seg: 32 })
  lampB.torus('metal', 0.205, 0.02, [0, 0.52, 0], { seg: 48 })
  lampB.box('neon', [0.13, 0.025, 1.7], [0, 6.27, 1.65], { rot: [-0.2, 0, 0], color: glow('#eaf1ff', 8) })
  lampB.box('neon', [0.012, 2.3, 0.012], [0, 2, 0.14], { color: glow('#8fd8ff', 2.2) })
  const lampG = lampB.build(mats)
  const lampXf: THREE.Matrix4[] = []
  const extras = new Batch()
  let masts = 0
  const lamp = (x: number, z: number, tx: number, tz: number) => {
    const rot = Math.atan2(tx - x, tz - z)
    lampXf.push(xf(x, 0, z, rot))
    colliders.push({ t: 'circle', x, z, r: 0.34, h: 6 })
    lights.push({ x: x + Math.sin(rot) * 1.8, z: z + Math.cos(rot) * 1.8, h: 6.2, color: new THREE.Color('#dfe7ff'), power: 8 })
    const top = new THREE.Vector3(x + Math.sin(rot) * 0.12, 5.15, z + Math.cos(rot) * 0.12)
    // A lit sign on every third mast, square to the road so you read them as you go.
    if (masts++ % 3) return top
    const c = neon.pick('tall')
    const y = 3.95
    const px = x + Math.sin(rot) * 0.66
    const pz = z + Math.cos(rot) * 0.66
    neon.sign(extras, c, new THREE.Matrix4().makeRotationY(rot + Math.PI / 2).setPosition(px, y, pz), 0.74, 2.96, true)
    for (const k of [-1, 1]) extras.add('metal', new THREE.BoxGeometry(0.03, 0.03, 0.36), { matrix: xf(x + Math.sin(rot) * 0.2, y + k * 1.2, z + Math.cos(rot) * 0.2, rot) })
    neon.light(c, px, pz, 3, 5)
    return top
  }
  const spans: [THREE.Vector3, THREE.Vector3][] = []
  for (const p of spokes) {
    const len = Math.hypot(p.x, p.z)
    const ux = p.x / len
    const uz = p.z / len
    let side = 1
    let from: THREE.Vector3 | null = null
    for (let s = 23; s < len - p.court - 1; s += 10.5) {
      if (Math.abs(s - RING.r) < RING.half + 2) continue
      side *= -1
      const o = ROAD_HALF + 0.85
      const x = ux * s - uz * o * side
      const z = uz * s + ux * o * side
      if (!PLACES.every((q) => Math.hypot(q.x - x, q.z - z) > q.court + 0.4)) continue
      // Lanterns zigzag down the avenue from one mast to the next.
      const top = lamp(x, z, ux * s, uz * s)
      if (from && from.distanceTo(top) < 24) spans.push([from, top])
      from = top
    }
  }
  for (let i = 0; i < 20; i++) {
    const a = (i / 20) * Math.PI * 2 + 0.1
    const o = i % 2 ? RING.r + RING.half + 0.85 : RING.r - RING.half - 0.85
    const x = Math.cos(a) * o
    const z = Math.sin(a) * o
    if (distToSpokes(x, z) > ROAD_HALF + 1 && PLACES.every((q) => q.id === 'reactor' || Math.hypot(q.x - x, q.z - z) > q.court + 0.4)) lamp(x, z, Math.cos(a) * RING.r, Math.sin(a) * RING.r)
  }
  put(new Scatter(lampXf, [{ from: 0, parts: parts(lampG) }]))
  put(lanterns(mats, extras, spans, detail > 0.5 ? 2.1 : 2.8))
  hang(spans)

  /* Planters: hexagonal, lit under the lip, real trees and ferns inside. */
  const potB = new Batch()
  const hex = (rad: number, y0: number, y1: number, mat: 'concrete' | 'hull' | 'stone') => potB.cyl(mat, rad, rad * 0.94, y1 - y0, [0, (y0 + y1) / 2, 0], { seg: 6 })
  potB.add('concrete', eased(1.72, 0.1, 0.63, 0.05))
  hex(1.46, 0.6, 0.63, 'stone')
  hex(1.5, 0, 0.12, 'hull')
  potB.torus('neon', 1.6, 0.018, [0, 0.085, 0], { seg: 6, tube: 5, rot: [Math.PI / 2, 0, Math.PI / 6], color: glow('#ffd2a0', 5) })
  const potG = potB.build(mats)
  const pots: { x: number; z: number; s: number; rot: number }[] = []
  for (let tries = 0; tries < 2600 && pots.length < Math.round(34 * (0.5 + 0.5 * detail)); tries++) {
    const a = r() * Math.PI * 2
    const rad = 22 + r() * 58
    const x = Math.cos(a) * rad
    const z = Math.sin(a) * rad
    if (!free(x, z, 2.4) || pots.some((p) => Math.hypot(p.x - x, p.z - z) < 8.2)) continue
    const s = 0.95 + r() * 0.35
    pots.push({ x, z, s, rot: r() * 6 })
    // As wide as the planter really is, and too tall to clear even on the bike: there is a tree in it.
    colliders.push({ t: 'circle', x, z, r: 1.7 * s, h: 1.5 })
    lights.push({ x, z, h: 1.8, color: new THREE.Color('#ffc78e'), power: 3.6 })
  }
  put(new Scatter(pots.map((p) => xf(p.x, 0, p.z, p.rot, p.s)), [{ from: 0, parts: parts(potG) }]))

  /* Vending machines, in pairs, facing the avenues. They stay clear of anything parked or stacked there. */
  const shells = ['#c4202a', '#e9edf3', '#1b4f9c', '#e9edf3']
  const zones: Zone[] = []
  let machines = 0
  spokes.forEach((p, si) => {
    const len = Math.hypot(p.x, p.z)
    const ux = p.x / len
    const uz = p.z / len
    for (const side of si % 2 ? [1, -1] : [-1, 1])
      for (let s = 27; s < len - p.court - 2; s += 1.5) {
        const o = (ROAD_HALF + 2.5) * side
        const x = ux * s - uz * o
        const z = uz * s + ux * o
        if (Math.abs(s - RING.r) < RING.half + 2 || !PLACES.every((q) => q.id === 'reactor' || Math.hypot(q.x - x, q.z - z) > q.court + 2)) continue
        if (colliders.some((c) => Math.hypot(c.x - x, c.z - z) < (c.t === 'circle' ? c.r + 1.7 : 3)) || keepClear.some(([kx, kz, kr]) => Math.hypot(kx - x, kz - z) < kr)) continue
        const rot = Math.atan2(uz * side, -ux * side)
        for (const k of [-0.56, 0.56]) neon.vending(extras, x + Math.cos(rot) * k, z - Math.sin(rot) * k, rot, shells[(machines + (k > 0 ? 1 : 0)) % 4])
        colliders.push({ t: 'box', x, z, hw: 1.12, hd: 0.42, rot, h: 2 })
        zones.push({ id: `vend-${machines}`, x: x + Math.sin(rot) * 1.1, z: z + Math.cos(rot) * 1.1, r: 1.9, label: 'Vending machine', kind: 'vend', target: '' })
        machines++
        return
      }
  })

  const noMirror: THREE.Object3D[] = []
  const plant = (gltf: GLTF, height: number, small: boolean, where: (variant: number, count: number) => THREE.Matrix4[]) => {
    gltf.scene.updateMatrixWorld(true)
    const byVariant = new Map<string, THREE.Mesh[]>()
    gltf.scene.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const k = (m.parent?.name.match(/_([a-z])$/) ?? m.name.match(/_([a-z])(?:_\d+)?$/))?.[1] ?? 'a'
      byVariant.set(k, [...(byVariant.get(k) ?? []), m])
    })
    const variants = [...byVariant.values()]
    variants.forEach((meshes, vi) => {
      const spots = where(vi, variants.length)
      if (!spots.length) return
      const box = new THREE.Box3()
      const geos = meshes.map((m) => {
        const g = unpack(m.geometry).applyMatrix4(m.matrixWorld)
        g.computeBoundingBox()
        box.union(g.boundingBox!)
        return g
      })
      const c = box.getCenter(V(0, 0, 0))
      const k = height / Math.max(0.01, box.max.y - box.min.y)
      const norm = new THREE.Matrix4().makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z))
      const full = geos.map((g, gi): Part => {
        g.applyMatrix4(norm)
        const src = meshes[gi].material as THREE.MeshStandardMaterial
        const mat = src.clone()
        if (mat.alphaMap || mat.transparent || mat.alphaTest > 0) {
          mat.transparent = false
          mat.alphaTest = 0.45
          mat.side = THREE.DoubleSide
        }
        mat.envMapIntensity = 0.8
        patchPBR(mat, 'std')
        return { geo: g, mat, cast: !small }
      })
      const thin = (keep: number, error: number) => full.map((f) => ({ ...f, geo: simplify(f.geo, keep, error) }))
      const [near, mid, far] = small ? [0.42, 0.12, 0.03] : [1, 0.4, 0.13]
      const at = small ? [6, 17] : detail > 0.9 ? [17, 38] : [10, 24]
      const s = put(
        new Scatter(
          spots,
          [
            { from: 0, parts: near < 1 ? thin(near, 0.02) : full },
            { from: at[0], parts: thin(mid, 0.06) },
            { from: at[1], parts: thin(far, 0.2) },
          ],
          small ? 78 : Infinity,
        ),
      )
      if (small) noMirror.push(s.group)
    })
  }
  if (models.tree) plant(models.tree, 5.2, false, (v, n) => pots.filter((_, i) => i % n === v).map((p) => xf(p.x, 0.58 * p.s, p.z, p.rot * 3, p.s * (0.85 + ((p.rot * 7) % 1) * 0.5))))
  if (models.fern)
    plant(models.fern, 0.66, true, (v, n) =>
      pots.flatMap((p, i) =>
        Array.from({ length: detail > 0.6 ? 5 : 3 }, (_, k) => ({ p, k, id: i * 6 + k }))
          .filter((q) => q.id % n === v)
          .map(({ p: q, k }) => xf(q.x + Math.cos(k * 1.05 + q.rot) * 0.95 * q.s, 0.58 * q.s, q.z + Math.sin(k * 1.05 + q.rot) * 0.95 * q.s, k * 2 + q.rot, 0.8 + ((k * 0.37) % 0.5))),
      ),
    )

  /* Benches: a cantilevered slab with light beneath. */
  const benchB = new Batch()
  benchB.box('concrete', [2.6, 0.13, 0.62], [0, 0.46, 0], { r: 0.05 })
  benchB.box('hull', [1.2, 0.4, 0.34], [0, 0.2, 0], { r: 0.03 })
  benchB.box('neon', [2.4, 0.014, 0.02], [0, 0.385, 0.24], { color: glow('#ffe0bb', 4) })
  benchB.box('neon', [2.4, 0.014, 0.02], [0, 0.385, -0.24], { color: glow('#ffe0bb', 4) })
  const benchG = benchB.build(mats)
  const benchXf: THREE.Matrix4[] = []
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * Math.PI * 2
    const x = Math.cos(a) * 14.6
    const z = Math.sin(a) * 14.6
    if (distToSpokes(x, z) < ROAD_HALF + 1.5) continue
    const rot = Math.atan2(-x, -z)
    benchXf.push(xf(x, 0, z, rot))
    colliders.push({ t: 'box', x, z, hw: 1.35, hd: 0.36, rot, h: 0.5 })
  }
  put(new Scatter(benchXf, [{ from: 0, parts: parts(benchG) }]))

  /* Billboards on the street wall. Every line is a finding from the résumé. */
  const ads: [string, string, string][] = [
    ['Fluent is not the same as correct.', 'HANA Health, speech research', '#ff7d92'],
    ['Trained on images that never existed.', '90.1% on a hospital it had never seen', '#5b9dff'],
    ['Same FID. 64 points apart.', 'Why C1X stopped trusting one number', '#5b9dff'],
    ['It was handed an eraser. It never used it.', '96 runs, 0 corrections', '#ff7d92'],
    ['Name the animal you were never shown.', '65.5% top-1 on AwA2', '#b9f06a'],
    ['Only forgetting protects.', 'CODS 2026, Main Track', '#ffe0a3'],
    ['27.7M parameters. Nine tissues.', '45,000 images, all of them synthetic', '#5b9dff'],
    ['The best recogniser told the best lies.', 'CODS 2026, Main Track', '#ff7d92'],
  ]
  const adB = new Batch()
  ads.forEach(([head, sub, color], i) => {
    const a = ((i + 0.5) / ads.length) * Math.PI * 2 + 0.16
    const R = BOUND + 1
    const c = textCanvas(
      [
        { text: head, size: 118, weight: 600, color: '#ffffff' },
        { text: sub, size: 46, weight: 400, color, gap: 26 },
      ],
      {
        w: 900,
        h: 1200,
        align: 'left',
        pad: 70,
        valign: 'bottom',
        bg: '#05070c',
        draw(ctx, w, h) {
          const rr = rng(i * 17 + 5)
          ctx.fillStyle = color
          for (let k = 0; k < 74; k++) {
            const amp = Math.abs(Math.sin(k * 0.31 + i) * Math.sin(k * 0.083 + i * 2)) * 300 + 10 + rr() * 26
            ctx.globalAlpha = 0.28 + 0.72 * (amp / 340)
            if (i % 3 === 0) ctx.fillRect(70 + k * 10.4, 340 - amp / 2, 5, amp)
            else if (i % 3 === 1) {
              ctx.beginPath()
              ctx.arc(w / 2, 330, 14 + k * 3.7, rr() * 6.28, rr() * 6.28 + 1.9)
              ctx.lineWidth = 2.4
              ctx.strokeStyle = color
              ctx.stroke()
            } else for (let q = 0; q < 26; q++) ctx.fillRect(70 + k * 10.4, 90 + q * 19, 4.4, rr() * 13 * (0.2 + 0.8 * Math.abs(Math.sin(k * 0.09 + q * 0.21 + i))))
          }
          ctx.globalAlpha = 1
          ctx.fillRect(70, h - 60, 90, 6)
        },
      },
    )
    const s = 13
    const m = new THREE.Mesh(new THREE.PlaneGeometry(s, (s * 1200) / 900), screenMat(canvasTex(c), 1.25))
    const y = 17.5 + (i % 3) * 3.4
    const x = Math.cos(a) * R
    const z = Math.sin(a) * R
    const rot = Math.atan2(-x, -z)
    m.position.set(x, y, z)
    m.rotation.y = rot
    group.add(m)
    const back = xf(x, y, z, rot)
    adB.add('hull', new THREE.BoxGeometry(s + 0.7, s * 1.333 + 0.7, 0.5), { matrix: back.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0, -0.32)) })
    for (const k of [-1, 1]) adB.add('hull', new THREE.BoxGeometry(0.55, y, 0.55), { matrix: xf(x, 0, z, rot).multiply(new THREE.Matrix4().makeTranslation(k * 4.6, y / 2, -0.6)) })
    adB.add('neon', new THREE.BoxGeometry(s + 0.72, 0.06, 0.06), { matrix: back.clone().multiply(new THREE.Matrix4().makeTranslation(0, -s * 0.666 - 0.33, 0)), color: glow(color, 5) })
    lights.push({ x: x * 0.94, z: z * 0.94, h: 9, color: new THREE.Color(color), power: 9 })
  })
  /* The edge of the walkable city: a low kerb of light. */
  adB.torus('hull', BOUND + 0.4, 0.22, [0, 0.12, 0], { seg: 300 })
  adB.torus('neon', BOUND + 0.18, 0.03, [0, 0.3, 0], { seg: 300, tube: 5, color: glow('#ff3f9a', 3) })
  group.add(adB.build(mats, { cast: false }), extras.build(mats))

  return { group, colliders, zones, lights, noMirror, scatter }
}
