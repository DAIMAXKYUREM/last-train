import * as THREE from 'three'
import { LIGHT_EXTENT, U } from './shared'

/**
 * Physically based materials with a baked light map.
 *
 * A street has a hundred-odd lamps and signs. As real point lights that is a
 * hundred lighting loops per pixel, so instead every fixed light is splatted
 * into one top-down irradiance map at load, and every surface near the ground
 * samples it by world position. Cost is one texture read however many lamps.
 */

type Hook = (shader: THREE.WebGLProgramParametersWithUniforms) => void

export const WORLD_VARYING_VERT = /* glsl */ `
  #include <project_vertex>
  {
    vec4 wp = vec4(transformed, 1.0);
    #ifdef USE_INSTANCING
      wp = instanceMatrix * wp;
    #endif
    vWP = (modelMatrix * wp).xyz;
  }`

export const CITY_LIGHT_GLSL = /* glsl */ `
  uniform sampler2D uLightMap;
  vec3 cityLight(vec3 wp, vec3 wn) {
    vec2 uv = wp.xz / ${LIGHT_EXTENT.toFixed(1)} + 0.5;
    vec3 l = texture2D(uLightMap, uv).rgb;
    float h = exp(-max(wp.y - 3.0, 0.0) * 0.16);
    return l * h * (0.62 + 0.38 * wn.y);
  }`

export function patchPBR(mat: THREE.MeshStandardMaterial, key: string, hook?: Hook) {
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uLightMap = U.uLightMap
    shader.uniforms.uTime = U.uTime
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWP;')
      .replace('#include <project_vertex>', WORLD_VARYING_VERT)
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vWP;\nuniform float uTime;\n${CITY_LIGHT_GLSL}`)
      .replace(
        '#include <lights_fragment_maps>',
        /* glsl */ `#include <lights_fragment_maps>
        irradiance += cityLight(vWP, inverseTransformDirection(normal, viewMatrix));`,
      )
    hook?.(shader)
  }
  mat.customProgramCacheKey = () => `city-${key}`
  return mat
}

export function pbr(params: THREE.MeshStandardMaterialParameters, key = 'std', hook?: Hook) {
  return patchPBR(new THREE.MeshStandardMaterial(params), key, hook)
}

/** The shared palette of surfaces. Built once textures are in. */
export type Mats = ReturnType<typeof makeMats>

export type SurfaceMaps = { d: THREE.Texture; n: THREE.Texture; arm: THREE.Texture }

export function makeMats(tex: { panel: SurfaceMaps; concrete: SurfaceMaps }) {
  const arm = (t: THREE.Texture) => ({ roughnessMap: t, metalnessMap: t, aoMap: null })
  return {
    /** Dark graphite cladding with panel seams. Most of the city. */
    hull: pbr({ color: '#39414d', metalness: 1, roughness: 0.95, normalMap: tex.panel.n, normalScale: new THREE.Vector2(1.4, 1.4), ...arm(tex.panel.arm), vertexColors: true }),
    /** Pale ceramic shell, for the pieces meant to catch the eye. */
    ceramic: pbr({ color: '#c9cfd8', metalness: 0.05, roughness: 0.34, vertexColors: true }),
    /** Bare brushed metal: struts, rails, frames. */
    metal: pbr({ color: '#a9b2bf', metalness: 1, roughness: 0.28, vertexColors: true }),
    /** Cast concrete: plinths, planters, bases. */
    concrete: pbr({ color: '#8b8f98', map: tex.concrete.d, normalMap: tex.concrete.n, roughnessMap: tex.concrete.arm, metalness: 0, roughness: 1, vertexColors: true }),
    /** Polished black stone. */
    stone: pbr({ color: '#0d1016', metalness: 0.2, roughness: 0.12, vertexColors: true }),
    gold: pbr({ color: '#ffc766', metalness: 1, roughness: 0.2, vertexColors: true }),
    /** Anything lit from within. Colour and power live in the vertex colour. */
    neon: new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }),
    glass: patchPBR(
      new THREE.MeshPhysicalMaterial({
        color: '#9fc4da',
        metalness: 0,
        roughness: 0.04,
        transparent: true,
        opacity: 0.16,
        side: THREE.DoubleSide,
        // Two passes would look the program up afresh for every pane, every frame.
        forceSinglePass: true,
        depthWrite: false,
        envMapIntensity: 2.4,
      }),
      'std',
    ),
  }
}
