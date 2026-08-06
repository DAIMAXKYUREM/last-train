'use client'

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PALETTE } from '@/lib/toon'
import { CITY_LAYERS, makeCityTexture } from '@/lib/cityTexture'
import { CAR } from '@/lib/layout'
import { motion } from '@/lib/motion'

/**
 * What you see out the windows.
 *
 * The layers are placed at genuinely different distances — 220 m down to 3 m —
 * rather than all bunched just outside the glass. That matters: parallax is a
 * function of distance, so layers a few metres apart can only ever scroll at
 * roughly the same apparent rate no matter what speeds you give them, which is
 * exactly what makes a fake skyline look like sliding wallpaper.
 *
 * With real distances the scroll rates fall out of one train speed, and the
 * angular rates then differ by ~65× between the far skyline and the trackside
 * masts. That spread is the effect.
 *
 * Both sides share each texture and material. Because the two planes face
 * opposite directions, one UV offset scrolls the left and right windows
 * opposite ways — which is what a train does, and it comes free from the
 * geometry.
 */

/** Metres per second the train is notionally doing. All scroll rates derive from this. */
const TRAIN_SPEED = 22 // ~80 km/h

type Placement = {
  /** Metres from the centreline. */
  distance: number
  /** Plane dimensions in metres. */
  width: number
  height: number
  /** Metres of world spanned by one texture tile. Sets apparent building size. */
  tileMetres: number
}

const PLACEMENT: Placement[] = [
  { distance: 220, width: 700, height: 180, tileMetres: 500 }, // far skyline
  { distance: 90, width: 320, height: 92, tileMetres: 267 }, //  mid
  { distance: 30, width: 130, height: 36, tileMetres: 118 }, //  near
  { distance: 3.4, width: 48, height: 7, tileMetres: 80 }, //    trackside
]

function backdropTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 8
  canvas.height = 256
  const ctx = canvas.getContext('2d')!

  const g = ctx.createLinearGradient(0, 0, 0, 256)
  g.addColorStop(0, '#05070f')
  g.addColorStop(0.45, PALETTE.sky)
  g.addColorStop(0.82, '#2a3350')
  g.addColorStop(1, '#3d4666') // light pollution piling up at the horizon
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 8, 256)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.needsUpdate = true
  return tex
}

function Layer({ index }: { index: number }) {
  const spec = CITY_LAYERS[index]
  const place = PLACEMENT[index]

  const texture = useMemo(() => {
    const t = makeCityTexture(spec)
    t.repeat.x = place.width / place.tileMetres
    return t
  }, [spec, place])

  // Both planes share one texture, so scrolling it once moves both windows.
  // Reached through a material ref rather than the memoised texture directly:
  // per-frame mutation is the whole point here, and a ref is the honest way to
  // say so.
  const matRef = useRef<THREE.MeshBasicMaterial>(null)
  const uvPerSecond = TRAIN_SPEED / place.tileMetres
  const isTrackside = spec.kind === 'nearfield'

  useFrame((_, dt) => {
    const mat = matRef.current
    if (!mat) return

    // Clamp the delta: a backgrounded tab hands back a huge dt on return and
    // would snap the city sideways.
    if (mat.map) mat.map.offset.x += uvPerSecond * motion.speed * Math.min(dt, 0.05)

    // The trackside masts occupy the same space the platform slides into, so
    // fade them out as the train slows. Convenient, and also true: you do not
    // pull up alongside catenary supports at a station.
    if (isTrackside) mat.opacity = motion.speed
  })

  const zMid = (CAR.zStart + CAR.zEnd) / 2
  // Sit the base of each plane just below track level.
  const cy = place.height / 2 - 1.2

  return (
    <>
      {([-1, 1] as const).map((side) => (
        <mesh
          key={side}
          position={[side * place.distance, cy, zMid]}
          rotation={[0, side * Math.PI * 0.5, 0]}
          renderOrder={-10 + index}
        >
          <planeGeometry args={[place.width, place.height]} />
          <meshBasicMaterial
            ref={matRef}
            map={texture}
            transparent
            depthWrite={false}
            toneMapped={false} // window lights stay at full intensity for bloom
            // The interior fog gives the car depth. Applying it to a backdrop
            // 220 m away would erase the city entirely.
            fog={false}
            side={THREE.DoubleSide}
          />
        </mesh>
      ))}
    </>
  )
}

export function NightCity() {
  const backdrop = useMemo(() => backdropTexture(), [])
  const zMid = (CAR.zStart + CAR.zEnd) / 2

  const backdropMat = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        map: backdrop,
        toneMapped: false,
        fog: false,
        side: THREE.DoubleSide,
      }),
    [backdrop],
  )

  const moonMat = useMemo(
    () => new THREE.MeshBasicMaterial({ color: '#f4f1e4', toneMapped: false, fog: false }),
    [],
  )

  const haloMat = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 128
    const ctx = c.getContext('2d')!
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64)
    g.addColorStop(0, 'rgba(226,232,240,0.45)')
    g.addColorStop(0.35, 'rgba(190,205,235,0.14)')
    g.addColorStop(1, 'rgba(190,205,235,0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 128, 128)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    return new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
      fog: false,
    })
  }, [])

  return (
    <group>
      {([-1, 1] as const).map((side) => (
        <mesh
          key={`bd-${side}`}
          position={[side * 300, 60, zMid]}
          rotation={[0, side * Math.PI * 0.5, 0]}
          material={backdropMat}
          renderOrder={-20}
        >
          <planeGeometry args={[900, 260]} />
        </mesh>
      ))}

      {/* A moon out the left side. Something fixed for the eye to hold, so the
          scrolling layers read as travel rather than as a broken loop. */}
      <group position={[-290, 96, -30]} rotation={[0, Math.PI * 0.5, 0]}>
        <mesh material={haloMat} renderOrder={-19}>
          <planeGeometry args={[120, 120]} />
        </mesh>
        <mesh material={moonMat} renderOrder={-18}>
          <circleGeometry args={[11, 48]} />
        </mesh>
      </group>

      {CITY_LAYERS.map((_, i) => (
        <Layer key={i} index={i} />
      ))}
    </group>
  )
}
