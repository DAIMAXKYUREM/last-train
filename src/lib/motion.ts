import * as THREE from 'three'

/**
 * Shared, mutable motion state for the carriage.
 *
 * Deliberately a plain module object rather than React state or context: it is
 * written and read every frame by several components inside the Canvas, and
 * routing per-frame values through React would re-render the whole tree sixty
 * times a second to move a number. `MotionController` is the only writer.
 */

export type TrainPhase = 'travelling' | 'arriving' | 'stopped' | 'departing'

/** Where the platform sits when it is offstage, in metres along z. */
export const PLATFORM_OFFSTAGE = -70
export const PLATFORM_PASSED = 70

export const motion = {
  phase: 'travelling' as TrainPhase,

  /** 0 = stopped at a platform, 1 = line speed. Scales city scroll and sway. */
  speed: 1,

  /** Platform slide position: approaches from ahead, rests at 0, recedes behind. */
  platformZ: PLATFORM_OFFSTAGE as number,

  /** 0..1 presence of the platform — fades its lights and signage in. */
  platformMix: 0,

  /** Current section accent, eased. Tints the interior and the platform. */
  tint: new THREE.Color('#fff2d6'),
}

/** Neutral interior colour when the train is between stations. */
export const NEUTRAL_TINT = new THREE.Color('#fff2d6')

/** Frame-rate independent easing factor. `per` is the fraction remaining after 1s. */
export function ease(dt: number, per = 0.002): number {
  return 1 - Math.pow(per, Math.min(dt, 0.05))
}
