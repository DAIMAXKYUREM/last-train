'use client'

import { useEffect, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import * as THREE from 'three'
import { motion, ease, NEUTRAL_TINT, PLATFORM_OFFSTAGE, PLATFORM_PASSED } from '@/lib/motion'
import { ALL_SECTIONS } from '@/lib/content'

/**
 * Turns "a section was opened" into "the train pulls into a station".
 *
 * Opening a poster decelerates the carriage and slides a platform alongside;
 * closing it pulls away again. Nothing else in the scene knows about sections —
 * the city, the sway and the interior tint all just read `motion`, so the whole
 * arrival reads as one physical event rather than several coordinated effects.
 *
 * Switching directly between sections keeps the train stopped and only swaps
 * the station identity, which is what you want: you are changing which board
 * you are reading, not travelling anywhere.
 */

const STOPPED_SPEED = 0.05 // never fully zero — a stationary train still breathes

export function MotionController({ activeId }: { activeId: string | null }) {
  const target = useRef(new THREE.Color(NEUTRAL_TINT))

  useEffect(() => {
    const section = ALL_SECTIONS.find((s) => s.id === activeId)
    target.current.set(section ? section.accent : NEUTRAL_TINT)

    if (activeId) {
      // Arriving, or already stopped and simply changing station.
      if (motion.phase !== 'stopped') motion.phase = 'arriving'
      if (motion.platformZ > PLATFORM_OFFSTAGE / 2) motion.platformZ = PLATFORM_OFFSTAGE
    } else if (motion.phase === 'arriving' || motion.phase === 'stopped') {
      motion.phase = 'departing'
    }
  }, [activeId])

  useFrame((_, dt) => {
    const k = ease(dt, 0.004)

    switch (motion.phase) {
      case 'arriving': {
        motion.speed += (STOPPED_SPEED - motion.speed) * k
        motion.platformZ += (0 - motion.platformZ) * k
        motion.platformMix += (1 - motion.platformMix) * k
        if (Math.abs(motion.platformZ) < 0.4) {
          motion.platformZ = 0
          motion.phase = 'stopped'
        }
        break
      }

      case 'stopped': {
        motion.speed += (STOPPED_SPEED - motion.speed) * k
        motion.platformZ = 0
        motion.platformMix = 1
        break
      }

      case 'departing': {
        motion.speed += (1 - motion.speed) * ease(dt, 0.05) // pull away gently
        motion.platformZ += (PLATFORM_PASSED - motion.platformZ) * ease(dt, 0.03)
        motion.platformMix += (0 - motion.platformMix) * k
        if (motion.platformZ > PLATFORM_PASSED * 0.85) {
          // Offstage. Reset ahead of the train, ready for the next stop.
          motion.platformZ = PLATFORM_OFFSTAGE
          motion.platformMix = 0
          motion.phase = 'travelling'
        }
        break
      }

      default: {
        motion.speed += (1 - motion.speed) * k
        motion.platformZ = PLATFORM_OFFSTAGE
        motion.platformMix = 0
      }
    }

    motion.tint.lerp(target.current, ease(dt, 0.02))
  })

  return null
}
