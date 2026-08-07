'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { Html, Outlines } from '@react-three/drei'
import * as THREE from 'three'
import { PALETTE, toonMat, glowMat } from '@/lib/toon'
import { CAR } from '@/lib/layout'
import { makeAdTexture } from '@/lib/textTexture'

/**
 * The things left lying around the carriage.
 *
 * All procedural. Downloaded props would each be a licence entry and a
 * download, and at this scale — a can, a bag, a magazine — primitives under a
 * cel shader are indistinguishable from a modelled asset anyway. What sells
 * these is not detail, it is placement: objects positioned like someone put
 * them down, rather than arranged.
 */

const O = ({ t = 0.007 }: { t?: number }) => <Outlines thickness={t} color={PALETTE.ink} />

/** Wraps a prop with hover highlight and a small caption. */
function Hoverable({
  children,
  label,
  position,
  rotation,
}: {
  children: ReactNode
  label: string
  position: [number, number, number]
  rotation?: [number, number, number]
}) {
  const [hovered, setHovered] = useState(false)

  return (
    <group
      position={position}
      rotation={rotation}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
        document.body.style.cursor = 'help'
      }}
      onPointerOut={() => {
        setHovered(false)
        document.body.style.cursor = 'auto'
      }}
    >
      <group scale={hovered ? 1.06 : 1}>{children}</group>

      {hovered && (
        <Html center position={[0, 0.22, 0]} distanceFactor={3.4} zIndexRange={[10, 0]}>
          <span className="pointer-events-none select-none whitespace-nowrap rounded-full border border-white/15 bg-black/75 px-3 py-1 font-mono text-[10px] tracking-[0.14em] text-white/80 backdrop-blur">
            {label}
          </span>
        </Html>
      )}
    </group>
  )
}

function CoffeeCan() {
  return (
    <group>
      <mesh material={toonMat('#3f5f4a')}>
        <cylinderGeometry args={[0.032, 0.032, 0.12, 14]} />
        <O />
      </mesh>
      <mesh position={[0, 0.062, 0]} material={toonMat('#b9c0c8')}>
        <cylinderGeometry args={[0.031, 0.031, 0.008, 14]} />
      </mesh>
      {/* Label band */}
      <mesh position={[0, -0.01, 0]} material={toonMat('#d9b271')}>
        <cylinderGeometry args={[0.0325, 0.0325, 0.04, 14]} />
      </mesh>
    </group>
  )
}

function Bag() {
  return (
    <group>
      <mesh material={toonMat('#4a3f38')}>
        <boxGeometry args={[0.34, 0.24, 0.15]} />
        <O />
      </mesh>
      {/* Flap */}
      <mesh position={[0, 0.055, 0.079]} material={toonMat('#3d342e')}>
        <boxGeometry args={[0.345, 0.14, 0.012]} />
      </mesh>
      {/* Strap, slumped over the side */}
      <mesh position={[0.185, 0.02, 0]} rotation={[0, 0, 0.35]} material={toonMat('#2f2825')}>
        <boxGeometry args={[0.03, 0.26, 0.05]} />
      </mesh>
      <mesh position={[-0.185, 0.02, 0]} rotation={[0, 0, -0.35]} material={toonMat('#2f2825')}>
        <boxGeometry args={[0.03, 0.26, 0.05]} />
      </mesh>
      {/* Buckle */}
      <mesh position={[0, -0.02, 0.082]} material={toonMat('#a9905f')}>
        <boxGeometry args={[0.05, 0.035, 0.012]} />
      </mesh>
    </group>
  )
}

function Umbrella() {
  return (
    <group>
      <mesh material={toonMat('#2c3a4e')}>
        <cylinderGeometry args={[0.026, 0.019, 0.62, 10]} />
        <O />
      </mesh>
      {/* Ferrule */}
      <mesh position={[0, -0.34, 0]} material={toonMat('#8d949e')}>
        <cylinderGeometry args={[0.007, 0.007, 0.07, 8]} />
      </mesh>
      {/* Crook handle */}
      <mesh position={[0.035, 0.335, 0]} rotation={[Math.PI / 2, 0, 0]} material={toonMat('#6b4a33')}>
        <torusGeometry args={[0.038, 0.011, 6, 14, Math.PI]} />
      </mesh>
      {/* Strap */}
      <mesh position={[0, 0.13, 0]} material={toonMat('#1f2937')}>
        <cylinderGeometry args={[0.028, 0.028, 0.03, 10]} />
      </mesh>
    </group>
  )
}

function Magazine() {
  return (
    <group rotation={[0, 0.4, 0]}>
      <mesh material={toonMat('#e8e2d4')}>
        <boxGeometry args={[0.2, 0.012, 0.27]} />
        <O />
      </mesh>
      <mesh position={[0, 0.007, 0]} material={toonMat('#c8524a')}>
        <boxGeometry args={[0.2, 0.002, 0.075]} />
      </mesh>
      {/* A second one, slipped half off the first */}
      <mesh position={[0.045, -0.012, 0.03]} rotation={[0, 0.22, 0]} material={toonMat('#d8d2c4')}>
        <boxGeometry args={[0.19, 0.01, 0.26]} />
        <O />
      </mesh>
    </group>
  )
}

/** Ceiling air-conditioning grilles down the centre panel. */
function Vents() {
  const geo = useMemo(() => new THREE.BoxGeometry(0.5, 0.02, 0.16), [])
  const mat = toonMat('#8d959f')
  const out: number[] = []
  for (let z = CAR.zStart + 2; z <= CAR.zEnd - 1.4; z += 2.6) out.push(z)

  return (
    <group>
      {out.map((z, i) => (
        <mesh key={i} geometry={geo} position={[0, CAR.ceiling - 0.085, z]} material={mat} />
      ))}
    </group>
  )
}

/** Decorative ad panels on the wall the camera does not navigate. */
function OppositeWallAds() {
  const ads = useMemo(() => {
    const slots: { z: number; tex: THREE.CanvasTexture }[] = []
    let i = 0
    for (let z = CAR.zStart + 2.4; z <= CAR.zEnd - 1.6; z += 2.9) {
      slots.push({ z, tex: makeAdTexture(9001 + i * 7919) })
      i++
    }
    return slots
  }, [])

  return (
    <group>
      {ads.map(({ z, tex }, i) => (
        <group key={i} position={[CAR.halfWidth - 0.06, CAR.adRackY, z]} rotation={[0, -Math.PI / 2, 0]}>
          <mesh position={[0, 0, -0.012]} material={toonMat(PALETTE.posterFrame)}>
            <boxGeometry args={[0.49, 0.4, 0.02]} />
          </mesh>
          <mesh>
            <planeGeometry args={[0.45, 0.36]} />
            <meshBasicMaterial map={tex} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </group>
  )
}

/** Priority-seat marker: a coloured seat panel and a small wall plate. */
function PrioritySeat() {
  const z = CAR.zStart + 1.9
  return (
    <group>
      <mesh position={[-1.14, CAR.seatTop - 0.04, z]} material={toonMat('#5b4a7a')}>
        <boxGeometry args={[0.5, 0.03, 1.1]} />
      </mesh>
      <mesh position={[-CAR.halfWidth + 0.055, 1.86, z]} rotation={[0, Math.PI / 2, 0]} material={glowMat('#8f7ad6', 0.85)}>
        <planeGeometry args={[0.26, 0.1]} />
      </mesh>
    </group>
  )
}

export function Props() {
  return (
    <group>
      <Vents />
      <OppositeWallAds />
      <PrioritySeat />

      {/* Left bench. Both of these have to clear two volumes, not one: the
          seated avatar around z = -0.28, and the empty seat at z = 0.52 held
          for the second character. Anything between them reads as intersecting
          somebody even when it technically is not. */}
      <Hoverable position={[-1.16, CAR.seatTop + 0.065, -1.62]} label="STILL WARM">
        <CoffeeCan />
      </Hoverable>

      {/* On the floor by the bench rather than on the seat — a bag at lap
          height next to a seated figure overlaps him from almost every angle. */}
      <Hoverable
        position={[-0.94, 0.125, 1.18]}
        label="HEAVIER THAN IT LOOKS"
        rotation={[0, 0.34, 0]}
      >
        <Bag />
      </Hoverable>

      {/* Leaning into the corner where the bench meets the end wall. */}
      <Hoverable
        position={[-1.3, CAR.seatTop + 0.32, CAR.zStart + 0.75]}
        rotation={[0.12, 0, 0.16]}
        label="IT WASN'T RAINING THIS MORNING"
      >
        <Umbrella />
      </Hoverable>

      {/* Right bench — someone got off and left these. */}
      <Hoverable position={[1.1, CAR.seatTop + 0.02, -1.4]} label="SOMEONE LEFT THESE">
        <Magazine />
      </Hoverable>
    </group>
  )
}
