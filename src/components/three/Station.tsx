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
 * Lives outside the right-hand wall — the opposite side from the poster rack,
 * so arriving never occludes the thing you clicked to get here. Slides in from
 * ahead as the train decelerates and recedes behind as it departs, driven
 * entirely by `motion.platformZ`.
 */

const PLATFORM = {
  innerX: 1.5,
  outerX: 7.0,
  top: -0.02, // level with the carriage floor, as real platforms are
  length: 38,
  roofY: 3.3,
}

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
    <group position={[2.75, 1.42, z]} rotation={[0, -Math.PI / 2, 0]}>
      {/* Back panel and the two drop rods it hangs from */}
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
    <group position={[5.4, 0.22, z]}>
      <mesh material={toonMat(COL.bench)}>
        <boxGeometry args={[0.5, 0.07, 1.5]} />
      </mesh>
      <mesh position={[0.2, 0.28, 0]} material={toonMat(COL.bench)}>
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
    <group position={[6.3, 0.88, z]}>
      <mesh material={toonMat(COL.vendor)}>
        <boxGeometry args={[0.7, 1.8, 1.05]} />
      </mesh>
      {/* Lit display front, facing the platform */}
      <mesh position={[-0.36, 0.28, 0]} rotation={[0, -Math.PI / 2, 0]} material={glowMat('#ffe9b0', 0.9)}>
        <planeGeometry args={[0.86, 0.9]} />
      </mesh>
      <mesh position={[-0.36, -0.45, 0]} rotation={[0, -Math.PI / 2, 0]} material={glowMat('#7fd4ff', 0.55)}>
        <planeGeometry args={[0.7, 0.16]} />
      </mesh>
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
    for (let z = -PLATFORM.length / 2 + 3; z <= PLATFORM.length / 2 - 3; z += 5.5) out.push(z)
    return out
  }, [])

  const midX = (PLATFORM.innerX + PLATFORM.outerX) / 2
  const depth = PLATFORM.outerX - PLATFORM.innerX

  return (
    <group ref={ref} position={[0, 0, motion.platformZ]}>
      <group position={[0, 0, zMid]}>
        {/* Deck */}
        <mesh position={[midX, PLATFORM.top - 0.06, 0]} material={toonMat(COL.slab)}>
          <boxGeometry args={[depth, 0.12, PLATFORM.length]} />
        </mesh>

        {/* The drop to the track, which is what reads as "platform" from a seat */}
        <mesh position={[PLATFORM.innerX, -0.6, 0]} material={toonMat(COL.face)}>
          <boxGeometry args={[0.06, 1.1, PLATFORM.length]} />
        </mesh>

        {/* Tactile paving and the white safety line */}
        <mesh position={[PLATFORM.innerX + 0.36, PLATFORM.top + 0.005, 0]} material={toonMat(COL.tactile)}>
          <boxGeometry args={[0.42, 0.02, PLATFORM.length]} />
        </mesh>
        <mesh position={[PLATFORM.innerX + 0.72, PLATFORM.top + 0.005, 0]} material={toonMat('#d8dce2')}>
          <boxGeometry args={[0.1, 0.02, PLATFORM.length]} />
        </mesh>

        {/* Canopy */}
        <mesh position={[midX + 0.3, PLATFORM.roofY, 0]} material={toonMat(COL.roof)}>
          <boxGeometry args={[depth - 0.4, 0.12, PLATFORM.length - 4]} />
        </mesh>

        {pillarZ.map((z) => (
          <mesh key={z} position={[PLATFORM.outerX - 0.9, PLATFORM.roofY / 2, z]} material={toonMat(COL.pillar)}>
            <boxGeometry args={[0.16, PLATFORM.roofY, 0.16]} />
          </mesh>
        ))}

        {/* Strip lighting under the canopy — the warm wash that says "station" */}
        {[-1, 1].map((i) => (
          <mesh
            key={i}
            position={[midX + 0.3 + i * 1.4, PLATFORM.roofY - 0.12, 0]}
            material={glowMat('#fff0cf', 0.95)}
          >
            <boxGeometry args={[0.2, 0.05, PLATFORM.length - 6]} />
          </mesh>
        ))}

        <Bench z={4} />
        <Bench z={-9} />
        <VendingMachine z={-3.5} />

        {/* A yellow line marking where the doors will be */}
        <mesh position={[PLATFORM.innerX + 1.5, PLATFORM.top + 0.005, 0]} material={toonMat(PALETTE.wallLower)}>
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
