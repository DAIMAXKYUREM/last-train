'use client'

import { Outlines } from '@react-three/drei'
import { PALETTE, toonMat, glowMat } from '@/lib/toon'
import {
  AVATAR_SEATS,
  CAR,
  CAR_LENGTH,
  WINDOW_WIDTH,
  windowCentres,
} from '@/lib/layout'

type Vec3 = [number, number, number]

/**
 * A cel-shaded box. Outlines are opt-in because line art belongs on objects,
 * not on architecture — outlining every wall panel turns the car into a
 * wireframe and buries the things you actually want read as objects.
 */
function Box({
  pos,
  size,
  color,
  outline = false,
  rot,
}: {
  pos: Vec3
  size: Vec3
  color: string
  outline?: boolean
  rot?: Vec3
}) {
  return (
    <mesh position={pos} rotation={rot} material={toonMat(color)}>
      <boxGeometry args={size} />
      {outline && <Outlines thickness={0.008} color={PALETTE.ink} />}
    </mesh>
  )
}

/** Solid stretches of wall inside the window band — pillars plus the two end caps. */
function windowBandSegments() {
  const segments: { z0: number; z1: number }[] = []
  let cursor: number = CAR.zStart

  for (const c of windowCentres()) {
    const w0 = c - WINDOW_WIDTH / 2
    const w1 = c + WINDOW_WIDTH / 2
    if (w0 > cursor) segments.push({ z0: cursor, z1: w0 })
    cursor = w1
  }
  if (cursor < CAR.zEnd) segments.push({ z0: cursor, z1: CAR.zEnd })

  return segments
}

// Pure functions of the carriage constants — computed once, not per mount.
const SEGMENTS = windowBandSegments()
const CENTRES = windowCentres()

function Wall({ side }: { side: -1 | 1 }) {
  const x = side * CAR.halfWidth
  const bandH = CAR.windowTop - CAR.sill
  const bandY = (CAR.sill + CAR.windowTop) / 2
  const zMid = (CAR.zStart + CAR.zEnd) / 2

  return (
    <group>
      {/* Below the sill — mostly hidden by the bench, but it closes the box. */}
      <Box
        pos={[x, CAR.sill / 2, zMid]}
        size={[0.08, CAR.sill, CAR_LENGTH]}
        color={PALETTE.wallLower}
      />

      {/* Above the windows, up to the ceiling. This is what the posters mount on. */}
      <Box
        pos={[x, (CAR.windowTop + CAR.ceiling) / 2, zMid]}
        size={[0.08, CAR.ceiling - CAR.windowTop, CAR_LENGTH]}
        color={PALETTE.wall}
      />

      {/* Pillars between the window openings. */}
      {SEGMENTS.map((s, i) => (
        <Box
          key={`pil-${i}`}
          pos={[x, bandY, (s.z0 + s.z1) / 2]}
          size={[0.08, bandH, s.z1 - s.z0]}
          color={PALETTE.wall}
        />
      ))}

      {/* Glass. Dark and slightly transparent so the city reads through it. */}
      {CENTRES.map((z, i) => (
        <mesh
          key={`glass-${i}`}
          position={[x - side * 0.005, bandY, z]}
          rotation={[0, side * Math.PI * 0.5, 0]}
          material={toonMat(PALETTE.glass, { transparent: true, opacity: 0.28 })}
        >
          <planeGeometry args={[WINDOW_WIDTH, bandH]} />
        </mesh>
      ))}

      {/* Window frames — a thin lip around each opening reads as metalwork. */}
      {CENTRES.map((z, i) => (
        <group key={`frame-${i}`}>
          <Box
            pos={[x - side * 0.03, CAR.sill + 0.02, z]}
            size={[0.06, 0.05, WINDOW_WIDTH + 0.06]}
            color={PALETTE.windowFrame}
          />
          <Box
            pos={[x - side * 0.03, CAR.windowTop - 0.02, z]}
            size={[0.06, 0.05, WINDOW_WIDTH + 0.06]}
            color={PALETTE.windowFrame}
          />
        </group>
      ))}
    </group>
  )
}

function Bench({ side }: { side: -1 | 1 }) {
  const outerX = side * CAR.halfWidth
  const innerX = side * CAR.seatInner
  const midX = (outerX + innerX) / 2
  const depth = Math.abs(outerX - innerX)
  const zMid = (CAR.zStart + CAR.zEnd) / 2

  return (
    <group>
      {/* Seat pan */}
      <mesh position={[midX, CAR.seatTop - 0.05, zMid]} material={toonMat(PALETTE.seat)}>
        <boxGeometry args={[depth, 0.1, CAR_LENGTH - 0.6]} />
        <Outlines thickness={0.01} color={PALETTE.ink} />
      </mesh>

      {/* Backrest, leaned back a touch */}
      <mesh
        position={[outerX - side * 0.1, (CAR.seatTop + CAR.backTop) / 2, zMid]}
        rotation={[0, 0, side * 0.06]}
        material={toonMat(PALETTE.seat)}
      >
        <boxGeometry args={[0.12, CAR.backTop - CAR.seatTop, CAR_LENGTH - 0.6]} />
        <Outlines thickness={0.01} color={PALETTE.ink} />
      </mesh>

      {/* Front edge trim — catches the light and separates seat from floor */}
      <Box
        pos={[innerX, CAR.seatTop - 0.12, zMid]}
        size={[0.05, 0.16, CAR_LENGTH - 0.6]}
        color={PALETTE.seatEdge}
      />

      {/* Dividers every three seats, as in a real car. Generated from the car
          length so they keep pace if the carriage is resized — and filtered
          against the occupied seats, because the armrest at z = -0.2 was
          landing inside the avatar's lap. Invisible in the round, obvious the
          moment you orbit close. */}
      {Array.from(
        { length: Math.floor((CAR_LENGTH - 2.8) / 2.6) + 1 },
        (_, i) => CAR.zStart + 1.4 + i * 2.6,
      )
        .filter(
          (z) =>
            side !== -1 || AVATAR_SEATS.every((seat) => Math.abs(seat.position[2] - z) > 0.5),
        )
        .map((z, i) => (
          <Box
            key={`div-${i}`}
            pos={[midX, CAR.seatTop + 0.12, z]}
            size={[depth * 0.8, 0.24, 0.05]}
            color={PALETTE.seatEdge}
            outline
          />
        ))}
    </group>
  )
}

function Ceiling() {
  const zMid = (CAR.zStart + CAR.zEnd) / 2

  return (
    <group>
      <Box
        pos={[0, CAR.ceiling, zMid]}
        size={[CAR.halfWidth * 2, 0.06, CAR_LENGTH]}
        color={PALETTE.ceiling}
      />

      {/* Raised centre panel */}
      <Box
        pos={[0, CAR.ceiling - 0.05, zMid]}
        size={[1.1, 0.05, CAR_LENGTH]}
        color={PALETTE.ceilingPanel}
      />

      {/* Fluorescent strips. Unlit material at full intensity so bloom grabs them. */}
      {[-0.42, 0.42].map((x, i) => (
        <mesh key={i} position={[x, CAR.ceiling - 0.07, zMid]} material={glowMat(PALETTE.fluoro)}>
          <boxGeometry args={[0.13, 0.03, CAR_LENGTH - 1.2]} />
        </mesh>
      ))}
    </group>
  )
}

function EndWall({ z, facing }: { z: number; facing: -1 | 1 }) {
  return (
    <group>
      <Box
        pos={[0, CAR.ceiling / 2, z]}
        size={[CAR.halfWidth * 2, CAR.ceiling, 0.08]}
        color={PALETTE.wallLower}
      />
      {/* Gangway door with a window — gives the car depth at both ends */}
      <Box pos={[0, 0.95, z - facing * 0.06]} size={[0.78, 1.9, 0.05]} color={PALETTE.doorTrim} outline />
      <mesh
        position={[0, 1.42, z - facing * 0.09]}
        material={toonMat(PALETTE.glass, { transparent: true, opacity: 0.42 })}
      >
        <planeGeometry args={[0.52, 0.66]} />
      </mesh>
    </group>
  )
}

export function TrainCar() {
  const zMid = (CAR.zStart + CAR.zEnd) / 2

  return (
    <group>
      <Box pos={[0, -0.03, zMid]} size={[CAR.halfWidth * 2, 0.06, CAR_LENGTH]} color={PALETTE.floor} />

      {/* Aisle runner — a slightly lighter strip stops the floor reading as a void */}
      <Box pos={[0, 0.005, zMid]} size={[1.5, 0.01, CAR_LENGTH - 0.4]} color={PALETTE.wallLower} />

      <Wall side={-1} />
      <Wall side={1} />
      <Bench side={-1} />
      <Bench side={1} />
      <Ceiling />
      <EndWall z={CAR.zStart} facing={-1} />
      <EndWall z={CAR.zEnd} facing={1} />
    </group>
  )
}
