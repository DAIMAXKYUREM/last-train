'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Outlines } from '@react-three/drei'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { VRM, VRMLoaderPlugin, VRMUtils, type VRMHumanBoneName } from '@pixiv/three-vrm'
import { PALETTE, toonMat, SWAY } from '@/lib/toon'
import { AVATAR_SEATS } from '@/lib/layout'

const AVATAR_URL = '/avatar.vrm'

/**
 * Puts a VRM in the seat opposite, or a stand-in until one exists.
 *
 * Loading is done by hand rather than through `useLoader` so a missing file
 * degrades to the placeholder instead of throwing into a Suspense boundary —
 * the scene has to be presentable before the avatar is finished.
 */

/** Static seated pose, applied once on load. */
function poseSeated(vrm: VRM) {
  const bone = (n: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(n)

  const set = (n: VRMHumanBoneName, axis: 'x' | 'y' | 'z', v: number) => {
    const b = bone(n)
    if (b) b.rotation[axis] = v
  }

  set('leftUpperLeg', 'x', -Math.PI / 2)
  set('rightUpperLeg', 'x', -Math.PI / 2)
  set('leftLowerLeg', 'x', Math.PI / 2)
  set('rightLowerLeg', 'x', Math.PI / 2)

  // Arms.
  //
  // Axis note, because it is easy to get wrong: in the VRM rest pose the arms
  // extend along ±X, so rotating an arm bone about X only *twists* it along its
  // own length. Lowering the arm is Z; swinging it forward, and bending the
  // elbow, are both Y. Signs mirror between sides because the two arms point
  // opposite ways down the X axis.
  set('leftUpperArm', 'z', -1.3)
  set('rightUpperArm', 'z', 1.3)
  set('leftUpperArm', 'y', -0.16) // slightly forward of the torso
  set('rightUpperArm', 'y', 0.16)

  set('leftLowerArm', 'y', -0.6) // elbow bend, hands toward the lap
  set('rightLowerArm', 'y', 0.6)
}

function useVRM(url: string) {
  const [vrm, setVrm] = useState<VRM | null>(null)
  const [checked, setChecked] = useState(false)

  useEffect(() => {
    let cancelled = false
    let loaded: VRM | null = null

    async function run() {
      // An empty url means "not wanted yet" — the caller is deferring this
      // model until something asks for it. Report checked so the stand-in
      // renders rather than leaving an empty seat.
      if (!url) {
        setChecked(true)
        return
      }

      try {
        // Probe first: a 404 here is the expected case while the avatar is
        // still being made, and GLTFLoader would turn it into a console error.
        const probe = await fetch(url, { method: 'HEAD' })
        if (!probe.ok) {
          if (!cancelled) setChecked(true)
          return
        }

        const loader = new GLTFLoader()
        loader.setMeshoptDecoder(MeshoptDecoder)
        loader.register((parser) => new VRMLoaderPlugin(parser))
        const gltf = await loader.loadAsync(url)
        const model = gltf.userData.vrm as VRM | undefined
        if (!model) {
          if (!cancelled) setChecked(true)
          return
        }

        VRMUtils.removeUnnecessaryVertices(gltf.scene)
        VRMUtils.combineSkeletons(gltf.scene)
        VRMUtils.rotateVRM0(model) // no-op on VRM 1.0; fixes VRM 0.0 facing -Z

        model.scene.traverse((o) => {
          o.frustumCulled = false
        })

        poseSeated(model)

        // Re-seat the model on its hips.
        //
        // A VRM's origin sits on the floor between the feet, so parenting it
        // at seat height leaves the entire body hovering a seat's worth above
        // the bench. Measure where the hips actually land after posing and
        // shift the model down by that much, so the group position means
        // "where the hips go" rather than "where the feet go". Measured rather
        // than hard-coded, so this holds for any VRM regardless of height.
        model.update(0)
        model.scene.updateMatrixWorld(true)
        const hips = model.humanoid.getRawBoneNode('hips')
        if (hips) {
          const hipY = new THREE.Vector3().setFromMatrixPosition(hips.matrixWorld).y
          model.scene.position.y = -hipY
        }

        if (cancelled) {
          VRMUtils.deepDispose(model.scene)
          return
        }
        loaded = model
        setVrm(model)
        setChecked(true)
      } catch {
        if (!cancelled) setChecked(true)
      }
    }

    run()
    return () => {
      cancelled = true
      if (loaded) VRMUtils.deepDispose(loaded.scene)
    }
  }, [url])

  return { vrm, checked }
}

/**
 * Expressions the character drifts through while sitting there.
 *
 * Weighted toward the quiet ones — a face that cycles evenly through happy,
 * sad and surprised reads as a demo reel, not a person on a late train.
 */
const MOODS = ['relaxed', 'relaxed', 'happy', 'relaxed', 'sad', 'happy', 'surprised'] as const

const HEAD_WORLD = new THREE.Vector3()
const TO_TARGET = new THREE.Vector3()

/** Shortest signed angle between two headings. */
function wrapAngle(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a))
}

/**
 * Breathing, head drift, blinking, expression drift — and, when `focus` is set,
 * turning to face whoever is being spoken to.
 *
 * The head turn is what makes a seated figure read as *in conversation*. Two
 * people on a bench both staring across the aisle look like strangers sharing a
 * carriage no matter what text appears on screen. VRM's own `lookAt` drives the
 * eyes; the head yaw on top of it is what you actually notice.
 */
function useSeatedIdle(vrm: VRM | null, facing: number, focus: boolean) {
  const mood = useRef({ name: '', weight: 0, target: 0, timer: 5, holding: false })
  const turn = useRef(0)

  useFrame((state, dt) => {
    if (!vrm) return
    const t = state.clock.elapsedTime
    const step = Math.min(dt, 0.05)
    const bone = (n: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(n)

    const chest = bone('chest') ?? bone('upperChest')
    const spine = bone('spine')
    const head = bone('head')
    const neck = bone('neck')

    if (chest) chest.rotation.x = Math.sin(t * 0.9) * 0.022

    // How far the head should be turned from straight ahead, eased.
    let want = 0
    if (focus && head) {
      head.getWorldPosition(HEAD_WORLD)
      TO_TARGET.copy(state.camera.position).sub(HEAD_WORLD)
      // The model faces +Z in its own frame and the group is yawed by `facing`,
      // so subtract that to get the turn relative to where it already looks.
      want = THREE.MathUtils.clamp(
        wrapAngle(Math.atan2(TO_TARGET.x, TO_TARGET.z) - facing),
        -0.7,
        0.7,
      )
    }
    turn.current += (want - turn.current) * (1 - Math.pow(0.008, step))

    if (head) {
      // Idle drift shrinks as the turn grows — someone paying attention to you
      // stops glancing around the carriage.
      const idle = 1 - Math.min(1, Math.abs(turn.current) / 0.7)
      head.rotation.y = turn.current + Math.sin(t * 0.31) * 0.13 * idle
      head.rotation.x = Math.sin(t * 0.47) * 0.05 * idle
    }
    if (neck) neck.rotation.z = Math.sin(t * 0.23) * 0.03

    // The body answers the car's roll a beat late, the way a passenger's does.
    // Sharing SWAY.rollHz is what makes the character feel like it is in the
    // vehicle rather than composited into it.
    if (spine) spine.rotation.z = Math.sin(t * SWAY.rollHz - 0.45) * 0.018

    // Sharp, occasional blink: near zero almost always, a brief spike now and then.
    const blink = Math.max(0, Math.pow(Math.sin(t * 1.7), 64))
    vrm.expressionManager?.setValue('blink', blink)

    // Expression drift. Holds a mood for a couple of seconds, then returns to
    // neutral for a longer stretch — the gaps matter more than the moods do.
    const m = mood.current
    m.timer -= step
    if (m.timer <= 0) {
      if (m.holding) {
        m.target = 0
        m.holding = false
        m.timer = 7 + Math.random() * 8
      } else {
        if (m.name) vrm.expressionManager?.setValue(m.name, 0) // release the last one
        m.name = MOODS[Math.floor(Math.random() * MOODS.length)]
        m.target = 0.5 + Math.random() * 0.32
        m.holding = true
        m.timer = 1.8 + Math.random() * 2.4
      }
    }
    m.weight += (m.target - m.weight) * (1 - Math.pow(0.015, step))
    if (m.name) vrm.expressionManager?.setValue(m.name, m.weight)

    vrm.update(step)
  })
}

/**
 * Stand-in figure, built from primitives.
 *
 * Styled to look like a deliberate mannequin rather than a broken load, so the
 * scene is presentable with no avatar file present at all.
 */
const O = () => <Outlines thickness={0.008} color={PALETTE.ink} />

function Placeholder() {
  const ref = useRef<THREE.Group>(null!)
  const skin = useMemo(() => toonMat('#8d93a3'), [])
  const cloth = useMemo(() => toonMat('#4a5468'), [])

  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    ref.current.rotation.x = Math.sin(t * 0.9) * 0.015
    ref.current.rotation.z = Math.sin(t * SWAY.rollHz - 0.45) * 0.02
  })

  return (
    <group ref={ref}>
      {/* torso */}
      <mesh position={[0, 0.72, 0]} material={cloth}>
        <capsuleGeometry args={[0.16, 0.3, 4, 12]} />
        <O />
      </mesh>
      {/* head */}
      <mesh position={[0, 1.09, 0]} material={skin}>
        <sphereGeometry args={[0.125, 20, 16]} />
        <O />
      </mesh>
      {/* thighs, forward and horizontal */}
      {[-0.09, 0.09].map((x) => (
        <mesh key={`th-${x}`} position={[x, 0.44, 0.2]} material={cloth}>
          <boxGeometry args={[0.13, 0.13, 0.42]} />
          <O />
        </mesh>
      ))}
      {/* shins, dropping to the floor */}
      {[-0.09, 0.09].map((x) => (
        <mesh key={`sh-${x}`} position={[x, 0.2, 0.38]} material={cloth}>
          <boxGeometry args={[0.11, 0.44, 0.12]} />
          <O />
        </mesh>
      ))}
      {/* arms resting in the lap */}
      {[-0.21, 0.21].map((x) => (
        <mesh key={`ar-${x}`} position={[x, 0.68, 0.09]} rotation={[0.5, 0, 0]} material={cloth}>
          <capsuleGeometry args={[0.052, 0.3, 4, 8]} />
          <O />
        </mesh>
      ))}
    </group>
  )
}

/**
 * `seat` indexes AVATAR_SEATS. Seat 1 is left empty for now — it is where the
 * second character goes when these two start talking to each other.
 */
/**
 * `seat` indexes AVATAR_SEATS. Pass `onSelect` to make the figure clickable —
 * that is how you start a conversation with the passenger opposite.
 */
export function Avatar({
  seat = 0,
  url = AVATAR_URL,
  focus = false,
  placeholder = true,
  onSelect,
}: {
  seat?: number
  url?: string
  /** Turn to face the camera — set while they are being spoken to. */
  focus?: boolean
  /**
   * Show the cel-shaded stand-in when there is no VRM.
   *
   * Worth turning off for a seat whose model is definitely coming: an empty
   * bench for a couple of seconds reads as an empty bench, whereas a grey
   * mannequin sitting beside a finished character reads as broken.
   */
  placeholder?: boolean
  onSelect?: () => void
}) {
  const spot = AVATAR_SEATS[seat] ?? AVATAR_SEATS[0]
  const { vrm, checked } = useVRM(url)
  useSeatedIdle(vrm, spot.facing, focus)

  if (!checked) return null

  return (
    <group
      position={spot.position}
      rotation={[0, spot.facing, 0]}
      onClick={
        onSelect &&
        ((e) => {
          e.stopPropagation()
          onSelect()
        })
      }
      onPointerOver={
        onSelect &&
        ((e) => {
          e.stopPropagation()
          document.body.style.cursor = 'pointer'
        })
      }
      onPointerOut={onSelect && (() => void (document.body.style.cursor = 'auto'))}
    >
      {vrm ? <primitive object={vrm.scene} /> : placeholder ? <Placeholder /> : null}
    </group>
  )
}
