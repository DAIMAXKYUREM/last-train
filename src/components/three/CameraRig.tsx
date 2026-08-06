'use client'

import { useEffect, useRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { HOME_VIEW } from '@/lib/layout'

export type View = { position: [number, number, number]; target: [number, number, number] }

/**
 * Orbit controls plus a fly-to.
 *
 * Controls are switched off for the duration of a flight rather than being
 * driven through: OrbitControls derives the camera position from its own
 * spherical state on every update, so lerping the camera underneath it just
 * gets overwritten. Disable, fly, hand back — and re-seat the controls at the
 * new target on arrival so the next drag starts from where the user is
 * actually looking.
 */
export function CameraRig({ view }: { view: View | null }) {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree((s) => s.camera)

  // Flight state lives in a ref, not React state. A flight starts and ends
  // every time a poster is opened or closed; routing that through a render
  // just to flip one boolean on the controls is wasted work.
  const flying = useRef(false)

  const destPos = useRef(new THREE.Vector3(...HOME_VIEW.position))
  const destTarget = useRef(new THREE.Vector3(...HOME_VIEW.target))
  const liveTarget = useRef(new THREE.Vector3(...HOME_VIEW.target))

  useEffect(() => {
    const v = view ?? HOME_VIEW
    destPos.current.set(...v.position)
    destTarget.current.set(...v.target)
    if (controls.current) liveTarget.current.copy(controls.current.target)
    flying.current = true
  }, [view])

  useFrame((_, dt) => {
    const c = controls.current
    if (!c) return

    c.enabled = !flying.current
    if (!flying.current) return

    // Frame-rate independent easing.
    const k = 1 - Math.pow(0.0022, Math.min(dt, 0.05))
    camera.position.lerp(destPos.current, k)
    liveTarget.current.lerp(destTarget.current, k)
    camera.lookAt(liveTarget.current)

    if (
      camera.position.distanceTo(destPos.current) < 0.015 &&
      liveTarget.current.distanceTo(destTarget.current) < 0.015
    ) {
      camera.position.copy(destPos.current)
      liveTarget.current.copy(destTarget.current)
      // Re-seat the controls at the new target so the next drag starts from
      // where the user is actually looking. `update()` re-derives the orbit
      // from the live camera position, so this does not snap.
      c.target.copy(destTarget.current)
      c.update()
      flying.current = false
    }
  })

  return (
    <OrbitControls
      ref={controls}
      makeDefault
      enableDamping
      dampingFactor={0.075}
      enablePan={false}
      rotateSpeed={0.42}
      zoomSpeed={0.6}
      // Keep the camera inside the carriage. The limits are tight on purpose:
      // this is an interior, and an unconstrained orbit lets you back out
      // through a wall and stare at the scene from angles it was never
      // composed for. Being seated is what justifies a restricted camera.
      minDistance={1.0}
      maxDistance={4.0}
      minPolarAngle={Math.PI * 0.34}
      maxPolarAngle={Math.PI * 0.6}
      // Roughly ±60° around the default heading — enough to look up and down
      // the car, not enough to end up behind the bench you are sitting on.
      minAzimuthAngle={-0.35}
      maxAzimuthAngle={1.75}
    />
  )
}
