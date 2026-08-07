'use client'

import { useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { PALETTE, toonMat, glowMat } from '@/lib/toon'
import { ALL_SECTIONS, type Section } from '@/lib/content'
import { CAR, posterSlot } from '@/lib/layout'
import { makePosterTexture, makeSignTexture } from '@/lib/textTexture'

/**
 * The overhead advertising rack — and the site's entire navigation.
 *
 * Japanese commuter cars carry a row of framed posters above the windows,
 * facing the bench opposite. That is already the shape of a project card, so
 * the content lives there rather than in UI bolted over the canvas.
 */

const POSTER_W = 0.44
const POSTER_H = 0.64

function Poster({
  section,
  index,
  active,
  onSelect,
}: {
  section: Section
  index: number
  active: boolean
  onSelect: (id: string) => void
}) {
  const [hovered, setHovered] = useState(false)
  const ref = useRef<THREE.Group>(null!)
  const slot = posterSlot(index)

  const texture = useMemo(() => makePosterTexture(section, index), [section, index])
  const paperMat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
    [texture],
  )

  useFrame((_, dt) => {
    // Lean out of the wall a touch on hover — cheap, and it makes the whole
    // rack feel like a set of physical objects rather than decals.
    //
    // The tilt is hover-only. On the active poster it fought the focus camera:
    // you are parked in front of the thing trying to read it, and a 12° skew
    // makes that harder for no gain. Active gets the lift, not the lean.
    const targetTilt = hovered && !active ? -0.2 : 0
    const targetOut = hovered || active ? 0.09 : 0
    const k = 1 - Math.pow(0.001, Math.min(dt, 0.05))
    ref.current.rotation.z += (targetTilt - ref.current.rotation.z) * k
    ref.current.position.x += (slot.x + targetOut - ref.current.position.x) * k
  })

  return (
    <group
      ref={ref}
      position={[slot.x, slot.y, slot.z]}
      rotation={[0, Math.PI / 2, 0]}
      onClick={(e) => {
        e.stopPropagation()
        onSelect(section.id)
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
      {/* Frame */}
      <mesh position={[0, 0, -0.012]} material={toonMat(PALETTE.posterFrame)}>
        <boxGeometry args={[POSTER_W + 0.05, POSTER_H + 0.05, 0.02]} />
      </mesh>

      {/* Paper */}
      <mesh material={paperMat}>
        <planeGeometry args={[POSTER_W, POSTER_H]} />
      </mesh>

      {/* Accent glow strip, brighter when this poster is the active one */}
      <mesh position={[0, -POSTER_H / 2 - 0.045, 0]} material={glowMat(section.accent, active || hovered ? 1 : 0.35)}>
        <boxGeometry args={[POSTER_W, 0.012, 0.012]} />
      </mesh>
    </group>
  )
}

/**
 * Amber dot-matrix destination board above each gangway door.
 *
 * Reads the current stop, so the board is doing the same job it does on a real
 * train: telling you where you are without you having to look outside.
 */
function DestinationSign({
  z,
  facing,
  activeId,
}: {
  z: number
  facing: -1 | 1
  activeId: string | null
}) {
  const texture = useMemo(() => {
    const section = ALL_SECTIONS.find((s) => s.id === activeId)
    return section
      ? makeSignTexture(section.label.toUpperCase(), `ただいま停車中 — NOW STOPPING`)
      : makeSignTexture('終電  LAST TRAIN', '各駅停車 — ALL STOPS')
  }, [activeId])

  const mat = useMemo(
    () => new THREE.MeshBasicMaterial({ map: texture, toneMapped: false }),
    [texture],
  )

  return (
    <mesh position={[0, 2.06, z - facing * 0.09]} rotation={[0, facing < 0 ? 0 : Math.PI, 0]} material={mat}>
      <planeGeometry args={[0.92, 0.17]} />
    </mesh>
  )
}

export function AdRack({
  activeId,
  onSelect,
}: {
  activeId: string | null
  onSelect: (id: string) => void
}) {
  return (
    <group>
      {ALL_SECTIONS.map((section, i) => (
        <Poster
          key={section.id}
          section={section}
          index={i}
          active={activeId === section.id}
          onSelect={onSelect}
        />
      ))}

      <DestinationSign z={CAR.zStart} facing={-1} activeId={activeId} />
      <DestinationSign z={CAR.zEnd} facing={1} activeId={activeId} />
    </group>
  )
}
