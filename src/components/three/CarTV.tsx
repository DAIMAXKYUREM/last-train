'use client'

import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Outlines } from '@react-three/drei'
import * as THREE from 'three'
import { PALETTE, toonMat, glowMat } from '@/lib/toon'
import { makeTVTexture } from '@/lib/textTexture'

/**
 * A monitor hung from the ceiling in the aisle.
 *
 * Real carriages hang displays exactly here, and it is the one spot the default
 * camera looks straight at — the poster rack is on the left wall, the platform
 * is beyond it, and the aisle centre is otherwise empty air.
 *
 * The screen is a texture and the body is a click target, which is the whole
 * reason it is built this way: swapping the now-playing card for a
 * conversational agent later is a change to what gets drawn, not to any of
 * this geometry.
 */

/**
 * Hung square in the aisle, down the car past the nearest ceiling panel.
 *
 * Mounted straight — no yaw, no pitch — because that is how these are actually
 * fitted, facing down the length of the carriage. Angling it at the camera made
 * it look propped rather than installed.
 *
 * Note it will not read as *exactly* centred: the home camera sits on the
 * right-hand bench looking diagonally across, so anything on the centreline
 * drifts right of frame the further down the car it goes. That is geometry, not
 * a bug — a centre-hung display genuinely looks off-centre from a side seat.
 */
const POS: [number, number, number] = [0, 1.86, -1.9]
const ROT: [number, number, number] = [0, 0, 0]

export function CarTV({
  title,
  subtitle,
  playing,
  onOpen,
}: {
  title: string | null
  subtitle: string
  playing: boolean
  onOpen: () => void
}) {
  const [hovered, setHovered] = useState(false)
  const glow = useRef<THREE.Mesh>(null!)

  const texture = useMemo(
    () => makeTVTexture(title, subtitle, playing),
    [title, subtitle, playing],
  )

  const screenMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
    [texture],
  )

  useFrame(({ clock }) => {
    // Faint flicker while playing. A perfectly steady panel reads as a printed
    // sign; a slightly unstable one reads as a screen.
    const t = clock.elapsedTime
    const base = playing ? 0.5 : 0.28
    const flicker = playing ? Math.sin(t * 21) * 0.03 + Math.sin(t * 3.3) * 0.04 : 0
    const mat = glow.current.material as THREE.MeshBasicMaterial
    mat.opacity = base + flicker + (hovered ? 0.18 : 0)
  })

  return (
    <group
      position={POS}
      rotation={ROT}
      onClick={(e) => {
        e.stopPropagation()
        onOpen()
      }}
      onPointerOver={(e) => {
        e.stopPropagation()
        setHovered(true)
        document.body.style.cursor = 'pointer'
      }}
      onPointerOut={() => {
        setHovered(false)
        document.body.style.cursor = 'auto'
      }}
    >
      {/* Ceiling bracket */}
      <mesh position={[0, 0.42, 0]} material={toonMat(PALETTE.pole)}>
        <boxGeometry args={[0.05, 0.56, 0.05]} />
      </mesh>

      {/* Casing. Smaller again — it sits closer to the camera here. */}
      <mesh material={toonMat('#22262e')}>
        <boxGeometry args={[0.6, 0.37, 0.05]} />
        <Outlines thickness={0.008} color={PALETTE.ink} />
      </mesh>

      {/* Screen */}
      <mesh position={[0, 0.012, 0.027]} material={screenMat}>
        <planeGeometry args={[0.53, 0.3]} />
      </mesh>

      {/* Bloom-catching wash in front of the glass */}
      <mesh
        ref={glow}
        position={[0, 0.012, 0.032]}
        material={glowMat(playing ? '#8fd4ff' : '#cfd6e0', 0.4)}
      >
        <planeGeometry args={[0.53, 0.3]} />
      </mesh>

      {/* Power LED */}
      <mesh position={[0.24, -0.15, 0.03]} material={glowMat(playing ? '#6ee7a0' : '#e05a4a', 0.95)}>
        <circleGeometry args={[0.008, 12]} />
      </mesh>
    </group>
  )
}
