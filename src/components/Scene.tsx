'use client'

import { Suspense, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Preload } from '@react-three/drei'
import { EffectComposer, Bloom, Vignette } from '@react-three/postprocessing'
import * as THREE from 'three'
import { PALETTE } from '@/lib/toon'
import { HOME_VIEW, posterView, CAR } from '@/lib/layout'
import { ALL_SECTIONS } from '@/lib/content'
import { motion } from '@/lib/motion'
import { useIsNarrow, type DeviceTier } from '@/lib/useDeviceTier'

import { CarSway } from './three/CarSway'
import { TrainCar } from './three/TrainCar'
import { Fittings } from './three/Fittings'
import { NightCity } from './three/NightCity'
import { AdRack } from './three/AdRack'
import { Props } from './three/Props'
import { CarTV } from './three/CarTV'
import { Avatar } from './three/Avatar'
import { CameraRig } from './three/CameraRig'
import { Station } from './three/Station'
import { MotionController } from './three/MotionController'

/** `far` has to clear the backdrop plane 300 m out, not just the carriage. */
const CAMERA = { position: HOME_VIEW.position, fov: 50, near: 0.1, far: 900 }

const BASE_FOV = 50
const DESIGN_ASPECT = 16 / 9

/**
 * Vertical FOV that preserves the horizontal one across aspect ratios.
 *
 * three's `fov` is vertical, so a portrait phone does not see a taller version
 * of the desktop shot — it sees a much *narrower* one. At 9:16 the horizontal
 * field collapses to roughly a third of what the scene was composed for, which
 * turns the carriage into a sliver. Widening the vertical FOV on tall screens
 * keeps the same width of car in frame.
 */
function fovFor(aspect: number): number {
  if (aspect >= DESIGN_ASPECT) return BASE_FOV
  const hHalf = Math.atan(Math.tan((BASE_FOV * Math.PI) / 360) * DESIGN_ASPECT)
  const v = (2 * Math.atan(Math.tan(hHalf) / aspect) * 180) / Math.PI
  // Capped: past ~86° the perspective distortion at the frame edges is worse
  // than the cropping it is fixing.
  return Math.min(v, 86)
}

function ResponsiveFov() {
  const camera = useThree((s) => s.camera)
  const size = useThree((s) => s.size)

  useFrame(() => {
    const want = fovFor(size.width / Math.max(1, size.height))
    if (Math.abs((camera as THREE.PerspectiveCamera).fov - want) < 0.05) return
    // `Object.assign` rather than `camera.fov = …`: the compiler's immutability
    // rule rejects direct property assignment on a hook value, and three
    // exposes no setter for this.
    Object.assign(camera, { fov: want })
    camera.updateProjectionMatrix()
  })

  return null
}

const LAMP_BASE = new THREE.Color('#fff2d6')

function Lights() {
  const lamps = useRef<(THREE.PointLight | null)[]>([])
  const scratch = useMemo(() => new THREE.Color(), [])

  useFrame(() => {
    // Each station pushes the interior toward that section's accent, so the
    // carriage itself changes mood rather than only the panel over it. Halfway
    // is about the limit — past that the cel bands stop reading as light.
    scratch.copy(LAMP_BASE).lerp(motion.tint, 0.5)
    for (const lamp of lamps.current) lamp?.color.copy(scratch)
  })

  return (
    <>
      {/* Kept low: with too much ambient the toon ramp flattens to one band
          and the whole cel-shaded look disappears. */}
      <ambientLight intensity={0.36} color="#8fa4c4" />

      {/* Key light down the car — this is what produces the visible bands. */}
      <directionalLight position={[2.5, 5, 3]} intensity={1.25} color="#e8f0ff" />

      {/* Bounce from the far side so the shadow band does not go dead flat. */}
      <directionalLight position={[-3, 2, -4]} intensity={0.35} color="#5f7bb0" />

      {/* Warm spill from the fluorescent strips, one per third of the carriage.
          Kept dim: the avatar's MToon materials are far more light-sensitive
          than the car's toon materials, and brighter washes it to flat white. */}
      {[0.5, -5, -10].map((z, i) => (
        <pointLight
          key={z}
          ref={(el) => {
            lamps.current[i] = el
          }}
          position={[0, CAR.ceiling - 0.3, z]}
          intensity={i === 0 ? 1.3 : 1}
          distance={7}
        />
      ))}
    </>
  )
}

/**
 * Signals once the renderer has actually put frames on screen.
 *
 * Waits three frames rather than one: `useFrame` callbacks run before the
 * draw, and the first couple of frames are where shader compilation stalls.
 * Dismissing the loader on frame one uncovers a blank canvas.
 */
function FirstFrame({ onReady }: { onReady: () => void }) {
  const count = useRef(0)
  useFrame(() => {
    if (count.current > 3) return
    count.current += 1
    if (count.current === 3) onReady()
  })
  return null
}

export type TvProps = {
  title: string | null
  subtitle: string
  playing: boolean
  onOpen: () => void
}

export type AgentProps = {
  url: string
  /** Turns to face the camera while the conversation panel is open. */
  focus: boolean
  onSelect: () => void
}

export function Scene({
  tier,
  activeId,
  onSelect,
  onReady,
  tv,
  agent,
}: {
  tier: DeviceTier
  activeId: string | null
  onSelect: (id: string) => void
  onReady: () => void
  tv: TvProps
  agent: AgentProps
}) {
  const index = useMemo(
    () => (activeId ? ALL_SECTIONS.findIndex((s) => s.id === activeId) : -1),
    [activeId],
  )

  const narrow = useIsNarrow()
  const view = useMemo(() => (index < 0 ? null : posterView(index, narrow)), [index, narrow])

  // Held at the last station rather than cleared, so the platform boards still
  // read correctly while the train is pulling out of it.
  const [lastIndex, setLastIndex] = useState(0)
  if (index >= 0 && index !== lastIndex) setLastIndex(index)

  const lite = tier === 'lite'

  return (
    <Canvas
      dpr={lite ? [1, 1.25] : [1, 1.75]}
      gl={{
        antialias: !lite,
        powerPreference: 'high-performance',
        toneMapping: THREE.ACESFilmicToneMapping,
      }}
      camera={CAMERA}
      onPointerMissed={() => onSelect('')}
    >
      {/* Fog tinted to the night sky pulls the far end of the car into haze,
          which is most of what sells the length of it. */}
      <fog attach="fog" args={[PALETTE.sky, 7, 26]} />
      <color attach="background" args={[PALETTE.sky]} />

      <Lights />

      {/* Registered first so the frame's motion values are settled before the
          city, the sway and the lights read them. */}
      <MotionController activeId={activeId} />

      <Suspense fallback={null}>
        {/* Outside the sway: the world holds still, the car moves. */}
        <NightCity />

        {/* Also outside the sway — a platform is infrastructure; it does not
            rock along with the carriage parked next to it. */}
        <Station sectionIndex={lastIndex} />

        <CarSway>
          <TrainCar />
          <Fittings />
          <AdRack activeId={activeId} onSelect={onSelect} />
          <Props />
          <CarTV {...tv} />

          {/* One passenger, in the seat the default camera is composed around.
              `public/avatar.vrm` is still there if the second figure comes
              back — add <Avatar seat={1} /> and it returns. */}
          <Avatar
            seat={0}
            url={agent.url}
            focus={agent.focus}
            placeholder={false}
            onSelect={agent.onSelect}
          />
        </CarSway>

        <Preload all />
      </Suspense>

      <CameraRig view={view} />
      <ResponsiveFov />
      <FirstFrame onReady={onReady} />

      {!lite && (
        <EffectComposer enableNormalPass={false}>
          <Bloom
            intensity={0.42}
            luminanceThreshold={0.65}
            luminanceSmoothing={0.25}
            mipmapBlur
          />
          <Vignette eskil={false} offset={0.22} darkness={0.72} />
        </EffectComposer>
      )}
    </Canvas>
  )
}
