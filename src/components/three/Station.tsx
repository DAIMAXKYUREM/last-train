'use client'

import { useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PALETTE, toonMat, glowMat } from '@/lib/toon'
import { motion } from '@/lib/motion'
import { CAR } from '@/lib/layout'
import { ALL_SECTIONS } from '@/lib/content'
import { makeStationSign } from '@/lib/textTexture'

/**
 * The platform the train pulls into.
 *
 * On the same side as the poster rack. That is the whole point: the focus
 * camera turns to face the left wall to read a poster, so a platform on the
 * right would mean you never once saw the station you had just arrived at.
 * The posters sit above the window line and the platform is below it, so they
 * stack in the same view instead of competing.
 *
 * Flip SIDE to +1 to put it back on the opposite wall.
 */

const SIDE = -1

const P = {
  inner: 1.5, // distances from the centreline, unsigned
  outer: 7.0,
  top: -0.02, // level with the carriage floor, as real platforms are
  length: 38,
  roofY: 3.3,
}

const innerX = SIDE * P.inner
const outerX = SIDE * P.outer
const midX = (innerX + outerX) / 2
const depth = P.outer - P.inner

/** Distance out from the centreline, signed. */
const at = (d: number) => SIDE * d

const COL = {
  slab: '#5b606b',
  slabEdge: '#4a4f59',
  tactile: '#c9a227',
  face: '#3a3e46',
  roof: '#464b55',
  pillar: '#6d737d',
  bench: '#3f5568',
  vendor: '#b8443c',
}

function StationBoard({ z, index }: { z: number; index: number }) {
  const section = ALL_SECTIONS[index] ?? ALL_SECTIONS[0]
  const prev = ALL_SECTIONS[index - 1]?.label ?? ''
  const next = ALL_SECTIONS[index + 1]?.label ?? ''

  const tex = useMemo(
    () => makeStationSign(section.label, section.labelJa, section.accent, prev, next),
    [section, prev, next],
  )

  return (
    <group position={[at(2.75), 1.42, z]} rotation={[0, -SIDE * (Math.PI / 2), 0]}>
      <mesh position={[0, 0, -0.03]} material={toonMat('#2c3038')}>
        <boxGeometry args={[1.72, 0.46, 0.04]} />
      </mesh>
      <mesh>
        <planeGeometry args={[1.64, 0.4]} />
        <meshBasicMaterial map={tex} toneMapped={false} fog={false} />
      </mesh>
      {[-0.6, 0.6].map((x) => (
        <mesh key={x} position={[x, 0.75, -0.03]} material={toonMat(COL.pillar)}>
          <boxGeometry args={[0.035, 1.1, 0.035]} />
        </mesh>
      ))}
    </group>
  )
}

function Bench({ z }: { z: number }) {
  return (
    <group position={[at(5.4), 0.22, z]}>
      <mesh material={toonMat(COL.bench)}>
        <boxGeometry args={[0.5, 0.07, 1.5]} />
      </mesh>
      <mesh position={[at(-0.2), 0.28, 0]} material={toonMat(COL.bench)}>
        <boxGeometry args={[0.08, 0.5, 1.5]} />
      </mesh>
      {[-0.6, 0.6].map((dz) => (
        <mesh key={dz} position={[0, -0.13, dz]} material={toonMat(COL.slabEdge)}>
          <boxGeometry args={[0.4, 0.2, 0.06]} />
        </mesh>
      ))}
    </group>
  )
}

function VendingMachine({ z }: { z: number }) {
  return (
    <group position={[at(6.3), 0.88, z]}>
      <mesh material={toonMat(COL.vendor)}>
        <boxGeometry args={[0.7, 1.8, 1.05]} />
      </mesh>
      {/* Lit front, turned to face the train — one of the few platform details
          that lands inside the window band and actually gets seen. */}
      <mesh
        position={[at(-0.36), 0.28, 0]}
        rotation={[0, -SIDE * (Math.PI / 2), 0]}
        material={glowMat('#ffe9b0', 0.9)}
      >
        <planeGeometry args={[0.86, 0.9]} />
      </mesh>
      <mesh
        position={[at(-0.36), -0.45, 0]}
        rotation={[0, -SIDE * (Math.PI / 2), 0]}
        material={glowMat('#7fd4ff', 0.55)}
      >
        <planeGeometry args={[0.7, 0.16]} />
      </mesh>
    </group>
  )
}

/** Waist-height lamp posts — tall canopy lighting sits above the windows and
 *  is never seen from a seat, so the platform gets its own low glow instead. */
function PlatformLamp({ z }: { z: number }) {
  return (
    <group position={[at(4.2), 0, z]}>
      <mesh position={[0, 0.75, 0]} material={toonMat(COL.pillar)}>
        <cylinderGeometry args={[0.05, 0.06, 1.5, 8]} />
      </mesh>
      <mesh position={[0, 1.56, 0]} material={glowMat('#ffeec9', 0.95)}>
        <boxGeometry args={[0.42, 0.14, 0.42]} />
      </mesh>
      <pointLight position={[0, 1.5, 0]} intensity={1.6} distance={6} color="#ffe6b8" />
    </group>
  )
}

/**
 * `sectionIndex` is held at the last opened section rather than cleared, so the
 * boards still read correctly while the train is pulling out of the station.
 */
export function Station({ sectionIndex }: { sectionIndex: number }) {
  const ref = useRef<THREE.Group>(null!)
  const zMid = (CAR.zStart + CAR.zEnd) / 2

  useFrame(() => {
    ref.current.position.z = motion.platformZ
  })

  const boardZ = [zMid + 5.5, zMid - 1, zMid - 7.5]
  const pillarZ = useMemo(() => {
    const out: number[] = []
    for (let z = -P.length / 2 + 3; z <= P.length / 2 - 3; z += 5.5) out.push(z)
    return out
  }, [])

  return (
    <group ref={ref} position={[0, 0, motion.platformZ]}>
      <group position={[0, 0, zMid]}>
        {/* Deck */}
        <mesh position={[midX, P.top - 0.06, 0]} material={toonMat(COL.slab)}>
          <boxGeometry args={[depth, 0.12, P.length]} />
        </mesh>

        {/* The drop to the track, which is what reads as "platform" from a seat */}
        <mesh position={[innerX, -0.6, 0]} material={toonMat(COL.face)}>
          <boxGeometry args={[0.06, 1.1, P.length]} />
        </mesh>

        {/* Tactile paving and the white safety line */}
        <mesh position={[at(P.inner + 0.36), P.top + 0.005, 0]} material={toonMat(COL.tactile)}>
          <boxGeometry args={[0.42, 0.02, P.length]} />
        </mesh>
        <mesh position={[at(P.inner + 0.72), P.top + 0.005, 0]} material={toonMat('#d8dce2')}>
          <boxGeometry args={[0.1, 0.02, P.length]} />
        </mesh>

        {/* Canopy. Above the window line, so mostly inferred rather than seen. */}
        <mesh position={[midX + at(0.3), P.roofY, 0]} material={toonMat(COL.roof)}>
          <boxGeometry args={[depth - 0.4, 0.12, P.length - 4]} />
        </mesh>

        {pillarZ.map((z) => (
          <mesh key={z} position={[at(P.outer - 0.9), P.roofY / 2, z]} material={toonMat(COL.pillar)}>
            <boxGeometry args={[0.16, P.roofY, 0.16]} />
          </mesh>
        ))}

        <PlatformLamp z={7} />
        <PlatformLamp z={-1.5} />
        <PlatformLamp z={-10} />

        <Bench z={4} />
        <Bench z={-9} />
        <VendingMachine z={-3.5} />

        {/* Door marking on the deck */}
        <mesh position={[at(P.inner + 1.5), P.top + 0.005, 0]} material={toonMat(PALETTE.wallLower)}>
          <boxGeometry args={[1.2, 0.02, 2.2]} />
        </mesh>
      </group>

      {/* Every board on a platform names the same station. */}
      {boardZ.map((z) => (
        <StationBoard key={z} z={z} index={sectionIndex} />
      ))}
    </group>
  )
}
