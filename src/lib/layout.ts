/**
 * Physical layout of the car, in metres.
 *
 * Every component reads these rather than hard-coding positions, so the car
 * can be resized in one place. Dimensions are roughly those of a Japanese
 * commuter car: ~2.8 m interior width, ~2.35 m ceiling, longitudinal bench
 * seating along both walls with an aisle between.
 */

export const CAR = {
  halfWidth: 1.4,
  ceiling: 2.35,
  // 16 m of carriage. Real Japanese commuter cars run ~20 m, and the length is
  // needed anyway: eight poster slots at POSTER_PITCH have to fit inside it.
  zStart: -12,
  zEnd: 4,

  // Bench
  seatTop: 0.43,
  seatInner: 0.88, // aisle-side edge of the seat
  backTop: 1.02,

  // Window band
  sill: 0.95,
  windowTop: 1.78,

  // Overhead
  adRackY: 2.02,
  strapRailY: 2.12,
  strapRailX: 0.78,
} as const

export const CAR_LENGTH = CAR.zEnd - CAR.zStart

/** Window openings along each wall: centres and width. */
export const WINDOW_WIDTH = 1.66
export const WINDOW_PITCH = 2.0

export function windowCentres(): number[] {
  const out: number[] = []
  for (let z = CAR.zStart + 1.2; z <= CAR.zEnd - 1.0; z += WINDOW_PITCH) out.push(z)
  return out
}

/** Solid pillars sit between the window openings. */
export function pillarCentres(): number[] {
  const centres = windowCentres()
  const out: number[] = []
  for (let i = 0; i < centres.length - 1; i++) out.push((centres[i] + centres[i + 1]) / 2)
  return out
}

/** Hanging strap positions, both sides of the aisle. */
export function strapPositions(): { x: number; z: number; phase: number }[] {
  const out: { x: number; z: number; phase: number }[] = []
  let i = 0
  for (let z = CAR.zStart + 1.6; z <= CAR.zEnd - 1.2; z += 0.95) {
    for (const x of [-CAR.strapRailX, CAR.strapRailX]) {
      // Irrational-ish phase step so no two straps ever line up.
      out.push({ x, z, phase: i * 1.111 })
      i++
    }
  }
  return out
}

/** Vertical grab poles at the aisle edge of the benches. */
export function polePositions(): { x: number; z: number }[] {
  const out: { x: number; z: number }[] = []
  for (let z = CAR.zStart + 2.2; z <= CAR.zEnd - 1.6; z += 3.4) {
    out.push({ x: -CAR.seatInner, z })
    out.push({ x: CAR.seatInner, z })
  }
  return out
}

/**
 * Poster slots on the left wall, above the windows, facing the camera side.
 * Index 0 is nearest the default camera; sections are assigned in order.
 */
export const POSTER_PITCH = 1.7
export const POSTER_Z0 = 1.2

export function posterSlot(index: number) {
  return {
    x: -CAR.halfWidth + 0.06,
    y: CAR.adRackY,
    z: POSTER_Z0 - index * POSTER_PITCH,
  }
}

/** Where the camera sits when reading poster `index`, and what it looks at. */
export function posterView(index: number) {
  const slot = posterSlot(index)
  return {
    position: [0.42, slot.y - 0.06, slot.z + 0.05] as [number, number, number],
    target: [slot.x, slot.y, slot.z] as [number, number, number],
  }
}

/**
 * Default seated viewpoint: on the right-hand bench, looking across and
 * forward. Close and low enough that the person opposite has presence — pulled
 * back any further and the poster rack dominates and the character becomes set
 * dressing.
 */
export const HOME_VIEW = {
  position: [0.88, 1.15, 2.15] as [number, number, number],
  target: [-0.7, 1.35, -1.0] as [number, number, number],
}

/**
 * Where the avatar sits: left bench, facing across the aisle.
 *
 * `position` is where the HIPS go, not the feet — Avatar.tsx re-grounds the
 * model on its hip bone after posing. Y is a little above the cushion so the
 * horizontal thighs rest on it rather than intersecting it; X sits the pelvis
 * back toward the backrest so the shins reach the floor at the aisle edge.
 */
export const AVATAR_SEAT = {
  position: [-1.18, CAR.seatTop + 0.06, 0.35] as [number, number, number],
  facing: Math.PI / 2, // rotate a +Z-facing VRM 1.0 model to look toward +X
}
