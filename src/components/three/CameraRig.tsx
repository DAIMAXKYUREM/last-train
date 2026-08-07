'use client'

import { useEffect, useRef } from 'react'
import { OrbitControls } from '@react-three/drei'
import { useFrame, useThree } from '@react-three/fiber'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { HOME_VIEW, CAMERA_BOUNDS } from '@/lib/layout'

export type View = { position: [number, number, number]; target: [number, number, number] }

const BOUND_MIN = new THREE.Vector3(CAMERA_BOUNDS.minX, CAMERA_BOUNDS.minY, CAMERA_BOUNDS.minZ)
const BOUND_MAX = new THREE.Vector3(CAMERA_BOUNDS.maxX, CAMERA_BOUNDS.maxY, CAMERA_BOUNDS.maxZ)

/**
 * Orbit controls, a fly-to, and a hard cage around the camera.
 *
 * Flight state lives in a ref rather than React state: it starts and ends every
 * time a poster opens or closes, and routing that through a render just to flip
 * a boolean is wasted work.
 *
 * The flight does not disable the controls. It does not need to — OrbitControls
 * re-derives its orbit from the live camera position on every update and, with
 * no pointer input, leaves the position alone. drei registers its update at
 * priority −1, so this callback runs afterwards and gets the last word. A drag
 * mid-flight simply cancels the flight, which is the behaviour you want anyway.
 */
export function CameraRig({ view }: { view: View | null }) {
  const controls = useRef<OrbitControlsImpl>(null)
  const camera = useThree((s) => s.camera)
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

  // Taking hold of the camera cancels whatever it was doing.
  useEffect(() => {
    const c = controls.current
    if (!c) return
    const cancel = () => {
      flying.current = false
    }
    c.addEventListener('start', cancel)
    return () => c.removeEventListener('start', cancel)
  }, [])

  useFrame((_, dt) => {
    if (flying.current) {
      // Frame-rate independent easing.
      const k = 1 - Math.pow(0.0022, Math.min(dt, 0.05))
      camera.position.lerp(destPos.current, k)
      liveTarget.current.lerp(destTarget.current, k)

      // Carry the controls' target along with the camera, every frame.
      //
      // This is load-bearing, not tidiness. OrbitControls checks its distance
      // and angle limits against `target`, so leaving it parked at the old
      // view means that mid-flight it measures an offset spanning half the
      // carriage, decides the orbit is illegal, and hauls the camera back —
      // against the lerp, sixty times a second. The result is a violent shake,
      // and it gets worse the further down the car you are flying, because the
      // stale offset gets longer.
      //
      // Moving both endpoints together keeps the offset a lerp between two
      // legal offsets, so the limits stay satisfied the whole way.
      controls.current?.target.copy(liveTarget.current)
      camera.lookAt(liveTarget.current)

      if (
        camera.position.distanceTo(destPos.current) < 0.015 &&
        liveTarget.current.distanceTo(destTarget.current) < 0.015
      ) {
        camera.position.copy(destPos.current)
        liveTarget.current.copy(destTarget.current)
        // Re-seat the controls at the new target so the next drag starts from
        // where the user is actually looking.
        controls.current?.target.copy(destTarget.current)
        controls.current?.update()
        flying.current = false
      }
      return
    }

    // Last word on where the camera is. Distance and angle limits cannot
    // express "inside the carriage" — a target near the left wall plus a few
    // metres of orbit radius still lands you outside, looking back in through a
    // culled wall. Clamping the position itself has no escape, and it does not
    // fight the controls, which re-derive the orbit from wherever the camera is.
    camera.position.clamp(BOUND_MIN, BOUND_MAX)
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
