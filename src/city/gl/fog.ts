import * as THREE from 'three'
import { SUN_DIR } from './shared'

/**
 * Atmosphere.
 *
 * three's fog is a flat colour by camera depth. This replaces it, for every
 * material at once, with a thin haze that pools at street level and clears with height
 * (integrated along the view ray, so tower tops stay crisp above it), and that
 * scatters the city's own neon back: magenta over the bright districts, indigo away
 * from them, the way low cloud over Tokyo never quite goes dark.
 *
 * It works by swapping the shared shader chunks, so it must run before any
 * material compiles.
 */

const v3 = (v: THREE.Vector3) => `vec3(${v.x.toFixed(4)}, ${v.y.toFixed(4)}, ${v.z.toFixed(4)})`

export const FOG_GLSL = /* glsl */ `
  vec3 citySky(vec3 rd) {
    float s = max(dot(normalize(vec3(rd.x, 0.0, rd.z) + 1e-5), normalize(vec3(${SUN_DIR.x.toFixed(4)}, 0.0, ${SUN_DIR.z.toFixed(4)}))), 0.0);
    vec3 cool = vec3(0.016, 0.034, 0.072);
    vec3 mauve = vec3(0.031, 0.045, 0.096);
    vec3 ember = vec3(0.120, 0.066, 0.158);
    vec3 c = mix(cool, mauve, smoothstep(0.0, 0.75, s));
    return mix(c, ember, pow(s, 7.0) * 0.72);
  }
  vec4 cityFog(vec3 world, vec3 cam) {
    vec3 d = world - cam;
    float t = length(d);
    vec3 rd = d / max(t, 1e-4);
    // Enough to set the far towers back, not enough to wash out what you are looking at.
    const float density = 0.0017;
    const float falloff = 0.021;
    float ky = falloff * rd.y;
    float k = abs(ky) < 1e-4 ? t : (1.0 - exp(-ky * t)) / ky;
    float a = 1.0 - exp(-density * exp(-falloff * max(cam.y, 0.0)) * k);
    return vec4(citySky(rd), clamp(a, 0.0, 0.985));
  }
`

let installed = false

export function installFog() {
  if (installed) return
  installed = true
  THREE.ShaderChunk.fog_pars_vertex = /* glsl */ `
    #ifdef USE_FOG
      varying vec3 vFogWorld;
    #endif`
  THREE.ShaderChunk.fog_vertex = /* glsl */ `
    #ifdef USE_FOG
      vFogWorld = (inverse(viewMatrix) * mvPosition).xyz;
    #endif`
  THREE.ShaderChunk.fog_pars_fragment = /* glsl */ `
    #ifdef USE_FOG
      uniform vec3 fogColor;
      varying vec3 vFogWorld;
      #ifdef FOG_EXP2
        uniform float fogDensity;
      #else
        uniform float fogNear;
        uniform float fogFar;
      #endif
      ${FOG_GLSL}
    #endif`
  THREE.ShaderChunk.fog_fragment = /* glsl */ `
    #ifdef USE_FOG
      // However bright a lamp is, its edge has to be able to fade. Past this it is a hard white step.
      float peak = max(gl_FragColor.r, max(gl_FragColor.g, gl_FragColor.b));
      gl_FragColor.rgb *= min(1.0, (1.5 + 0.12 * peak) / max(peak, 1e-4));
      vec4 cityFogV = cityFog(vFogWorld, cameraPosition);
      gl_FragColor.rgb = mix(gl_FragColor.rgb, cityFogV.rgb, cityFogV.a);
      #ifdef MOVER
        gl_FragColor.a = 0.5; // for crisp.ts
      #endif
    #endif`
}

export const SUN_GLSL = v3(SUN_DIR)
