'use client'

import { useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PALETTE, toonMat, SWAY } from '@/lib/toon'
import { CAR, CAR_LENGTH, strapPositions, polePositions } from '@/lib/layout'

/**
 * Straps, rails, and grab poles.
 *
 * All procedural — three independent asset searches turned up no free
 * tsurikawa model under a licence that permits serving the geometry over
 * HTTP, and generating them is better anyway: they land exactly on the car's
 * grid, and they can be phase-locked to the sway.
 */

function Strap({
  x,
  z,
  phase,
  bandGeo,
  ringGeo,
}: {
  x: number
  z: number
  phase: number
  bandGeo: THREE.BoxGeometry
  ringGeo: THREE.TorusGeometry
}) {
  const ref = useRef<THREE.Group>(null!)

  useFrame(({ clock }) => {
    // Same base frequency as the car's roll, offset per strap. Everything in
    // the car swings together without anything swinging in lockstep.
    ref.current.rotation.z = Math.sin(clock.elapsedTime * SWAY.rollHz + phase) * 0.075
    ref.current.rotation.x = Math.sin(clock.elapsedTime * 0.7 + phase * 1.7) * 0.03
  })

  return (
    <group ref={ref} position={[x, CAR.strapRailY, z]}>
      <mesh geometry={bandGeo} position={[0, -0.14, 0]} material={toonMat(PALETTE.strapBand)} />
      <mesh geometry={ringGeo} position={[0, -0.34, 0]} material={toonMat(PALETTE.strapRing)} />
    </group>
  )
}

// Layout and geometry are pure functions of the carriage constants, so they are
// computed once at module scope rather than memoised per mount. Twenty-odd
// straps, four geometries between them.
const STRAPS = strapPositions()
const POLES = polePositions()

const BAND_GEO = new THREE.BoxGeometry(0.034, 0.28, 0.012)
const RING_GEO = new THREE.TorusGeometry(0.055, 0.013, 6, 18)
const POLE_GEO = new THREE.CylinderGeometry(0.021, 0.021, CAR.ceiling, 8)
const RAIL_GEO = new THREE.CylinderGeometry(0.023, 0.023, CAR_LENGTH - 1.4, 6)

export function Fittings() {
  const metal = toonMat(PALETTE.pole)
  const zMid = (CAR.zStart + CAR.zEnd) / 2

  return (
    <group>
      {/* Horizontal rails the straps hang from. Without these the straps float. */}
      {[-CAR.strapRailX, CAR.strapRailX].map((x, i) => (
        <mesh
          key={`rail-${i}`}
          geometry={RAIL_GEO}
          position={[x, CAR.strapRailY, zMid]}
          rotation={[Math.PI / 2, 0, 0]}
          material={metal}
        />
      ))}

      {STRAPS.map((s, i) => (
        <Strap key={`strap-${i}`} {...s} bandGeo={BAND_GEO} ringGeo={RING_GEO} />
      ))}

      {POLES.map((p, i) => (
        <mesh
          key={`pole-${i}`}
          geometry={POLE_GEO}
          position={[p.x, CAR.ceiling / 2, p.z]}
          material={metal}
        />
      ))}
    </group>
  )
}
