'use client'

import { useRef, type ReactNode } from 'react'
import { useFrame } from '@react-three/fiber'
import type * as THREE from 'three'
import { SWAY } from '@/lib/toon'
import { motion } from '@/lib/motion'

/**
 * Rocks everything inside it as though the car were moving.
 *
 * The amplitudes are deliberately tiny — at these values you do not
 * consciously see the motion, you just stop believing the train is parked.
 * Turn them up and it reads as seasickness rather than travel.
 *
 * Three incommensurate frequencies (1.6 / 5.2 / 0.9 Hz) means the combined
 * motion has no visible period, so it never settles into a loop the eye can
 * latch onto.
 */
export function CarSway({ children, damp = 1 }: { children: ReactNode; damp?: number }) {
  const ref = useRef<THREE.Group>(null!)

  useFrame(({ clock }) => {
    const t = clock.elapsedTime

    // Chatter is wheels on rail, so it tracks speed directly and dies at a
    // platform. Roll and drift keep a residue — a stopped carriage still shifts
    // slightly as people move about in it, and killing all motion at a station
    // makes the scene feel paused rather than stationary.
    const body = (0.18 + 0.82 * motion.speed) * damp
    const rail = motion.speed * damp

    ref.current.rotation.z = Math.sin(t * SWAY.rollHz) * SWAY.rollAmp * body
    ref.current.position.y = Math.sin(t * SWAY.chatterHz) * SWAY.chatterAmp * rail
    ref.current.position.x = Math.sin(t * SWAY.driftHz) * SWAY.driftAmp * body
  })

  return <group ref={ref}>{children}</group>
}
