import * as THREE from 'three'
import { FOG_GLSL } from './fog'
import { U } from './shared'

/**
 * A photographed dusk sky (Poly Haven, CC0), graded down to blue hour, with
 * stars where it is dark enough and an orbital ring overhead.
 */
export function makeSky(tex: THREE.Texture) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uSky: { value: tex }, uTime: U.uTime },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = position;
        vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform sampler2D uSky;
      uniform float uTime;
      ${FOG_GLSL}
      float h3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      void main() {
        vec3 d = normalize(vDir);
        // Rotate so the photograph's afterglow sits on our sun direction.
        float a = atan(d.z, d.x) + 2.02;
        float v = acos(clamp(d.y, -1.0, 1.0)) / 3.14159265;
        vec2 uv = vec2(fract(a / 6.2831853 + 0.5), 1.0 - v * (2048.0 / 1152.0));
        vec3 c = textureLod(uSky, uv, 0.0).rgb;
        float lum = dot(c, vec3(0.3, 0.59, 0.11));
        c = mix(vec3(lum), c, 1.35);
        c = pow(max(c, 0.0), vec3(1.55)) * vec3(0.46, 0.45, 0.66);
        float up = smoothstep(0.0, 0.75, d.y);
        c *= mix(1.0, 0.24, up);
        // Stars
        vec3 sp = d * 190.0; vec3 id = floor(sp); vec3 fr = fract(sp) - 0.5;
        float s = h3(id); float tw = 0.7 + 0.3 * sin(uTime * (1.0 + s * 3.0) + s * 40.0);
        c += vec3(0.8, 0.9, 1.0) * step(0.9965, s) * smoothstep(0.32, 0.0, length(fr)) * tw * smoothstep(0.18, 0.6, d.y) * 1.6;
        // The orbital ring: a thin lit structure arcing over the whole sky.
        vec3 n = normalize(vec3(0.36, 0.42, 0.83));
        float rd = dot(d, n) - 0.10;
        float band = smoothstep(0.0075, 0.0055, abs(rd));
        float along = atan(dot(d, normalize(cross(n, vec3(0, 1, 0)))), dot(d, normalize(cross(n, cross(n, vec3(0, 1, 0))))));
        float seg = step(0.06, fract(along * 46.0)) * (0.55 + 0.45 * step(0.5, h3(vec3(floor(along * 46.0), 1.0, 2.0))));
        float lights = smoothstep(0.35, 0.0, abs(fract(along * 160.0) - 0.5)) * smoothstep(0.0012, 0.0004, abs(rd));
        float vis = smoothstep(0.02, 0.35, d.y);
        c = mix(c, vec3(0.30, 0.32, 0.42) * (0.35 + 0.65 * smoothstep(-0.007, 0.007, rd)) * seg, band * vis * 0.55);
        c += vec3(1.0, 0.86, 0.62) * lights * vis * 1.7;
        // Haze: the horizon is whatever colour the fog is in that direction.
        float haze = exp(-max(d.y, 0.0) * 7.5);
        c = mix(c, citySky(d), clamp(haze * 0.93, 0.0, 1.0));
        c += (h3(gl_FragCoord.xyz * 0.713) - 0.5) / 255.0;
        gl_FragColor = vec4(c, 1.0);
      }`,
  })
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), mat)
  mesh.frustumCulled = false
  mesh.renderOrder = -10
  return mesh
}
