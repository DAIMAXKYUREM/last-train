'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { useFrame } from '@react-three/fiber'
import { Outlines } from '@react-three/drei'
import * as THREE from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { VRM, VRMLoaderPlugin, VRMUtils, type VRMHumanBoneName } from '@pixiv/three-vrm'
import { PALETTE, toonMat, SWAY } from '@/lib/toon'
import { AVATAR_SEAT } from '@/lib/layout'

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
      try {
        // Probe first: a 404 here is the expected case while the avatar is
        // still being made, and GLTFLoader would turn it into a console error.
        const probe = await fetch(url, { method: 'HEAD' })
        if (!probe.ok) {
          if (!cancelled) setChecked(true)
          return
        }

        const loader = new GLTFLoader()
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

/** Breathing, head drift, and blinking — layered on top of the static pose. */
function useSeatedIdle(vrm: VRM | null) {
  useFrame((state, dt) => {
    if (!vrm) return
    const t = state.clock.elapsedTime
    const bone = (n: VRMHumanBoneName) => vrm.humanoid.getNormalizedBoneNode(n)

    const chest = bone('chest') ?? bone('upperChest')
    const spine = bone('spine')
    const head = bone('head')
    const neck = bone('neck')

    if (chest) chest.rotation.x = Math.sin(t * 0.9) * 0.022
    if (head) {
      head.rotation.y = Math.sin(t * 0.31) * 0.13
      head.rotation.x = Math.sin(t * 0.47) * 0.05
    }
    if (neck) neck.rotation.z = Math.sin(t * 0.23) * 0.03

    // The body answers the car's roll a beat late, the way a passenger's does.
    // Sharing SWAY.rollHz is what makes the character feel like it is in the
    // vehicle rather than composited into it.
    if (spine) spine.rotation.z = Math.sin(t * SWAY.rollHz - 0.45) * 0.018

    // Sharp, occasional blink: near zero almost always, a brief spike now and then.
    const blink = Math.max(0, Math.pow(Math.sin(t * 1.7), 64))
    vrm.expressionManager?.setValue('blink', blink)

    vrm.update(Math.min(dt, 0.05))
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

export function Avatar() {
  const { vrm, checked } = useVRM(AVATAR_URL)
  useSeatedIdle(vrm)

  if (!checked) return null

  return (
    <group position={AVATAR_SEAT.position} rotation={[0, AVATAR_SEAT.facing, 0]}>
      {vrm ? <primitive object={vrm.scene} /> : <Placeholder />}
    </group>
  )
}
