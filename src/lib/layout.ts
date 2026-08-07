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

/**
 * Where the camera sits when reading poster `index`, and what it looks at.
 *
 * Two things this has to get right. It sits across the aisle and back, rather
 * than pressed up against the poster — close enough to read, far enough that
 * the carriage is still visible around it.
 *
 * And it aims *past* the poster, further down the car. Looking at the left wall
 * puts screen-right toward −Z, so targeting behind the poster pushes it into
 * the left of frame and leaves the right side clear for the reading panel,
 * which covers about 40% of a desktop viewport.
 */
export function posterView(index: number, narrow = false) {
  const slot = posterSlot(index)

  if (narrow) {
    // Portrait: aim straight at it, and back off.
    //
    // The offset below is what puts the poster left of centre for the desktop
    // side panel. On a tall screen the horizontal field is already about a
    // third of the desktop one, so that same offset pushes half the poster off
    // frame. There is no right-hand column to protect here anyway — the panel
    // is a bottom sheet and the stages are full screen.
    return {
      position: [1.05, slot.y - 0.16, slot.z + 0.04] as [number, number, number],
      target: [slot.x, slot.y - 0.02, slot.z] as [number, number, number],
    }
  }

  return {
    position: [0.95, slot.y - 0.22, slot.z + 0.15] as [number, number, number],
    target: [slot.x, slot.y - 0.05, slot.z - 0.62] as [number, number, number],
  }
}

/**
 * Default seated viewpoint: on the right-hand bench, looking across and
 * forward. Close and low enough that the person opposite has presence — pulled
 * back any further and the poster rack dominates and the character becomes set
 * dressing.
 */
export const HOME_VIEW = {
  position: [0.95, 1.18, 2.05] as [number, number, number],
  target: [-0.72, 1.24, -0.25] as [number, number, number],
}

/**
 * Hard bounds on where the camera may ever be, in metres.
 *
 * Orbit distance and angle limits are not enough on their own: a target near
 * the left wall plus a few metres of orbit radius puts the camera outside the
 * carriage looking back in through a culled wall. This is enforced every frame
 * on the camera position itself, so there is no combination of inputs that
 * escapes.
 */
export const CAMERA_BOUNDS = {
  minX: -CAR.halfWidth + 0.28,
  maxX: CAR.halfWidth - 0.28,
  minY: 0.78,
  maxY: CAR.ceiling - 0.3,
  minZ: CAR.zStart + 0.9,
  maxZ: CAR.zEnd - 0.7,
}

/**
 * Where the avatar sits: left bench, facing across the aisle.
 *
 * `position` is where the HIPS go, not the feet — Avatar.tsx re-grounds the
 * model on its hip bone after posing. Y is a little above the cushion so the
 * horizontal thighs rest on it rather than intersecting it; X sits the pelvis
 * back toward the backrest so the shins reach the floor at the aisle edge.
 */
export const AVATAR_SEATS: { position: [number, number, number]; facing: number }[] = [
  // Seat A — centred in the default view.
  { position: [-1.18, CAR.seatTop + 0.06, -0.28], facing: Math.PI / 2 },
  // Seat B — the agent, further down the bench, between seat A and the coffee
  // can at z = -1.62. Roughly 0.77 m apart: close enough to be talking, far
  // enough not to be crowding.
  { position: [-1.18, CAR.seatTop + 0.06, -1.05], facing: Math.PI / 2 },
]

/** @deprecated use AVATAR_SEATS */
export const AVATAR_SEAT = AVATAR_SEATS[0]
