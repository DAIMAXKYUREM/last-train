import * as THREE from 'three'
import { BOUND, PLACES } from '../places'
import { patchPBR } from './pbr'
import { rng } from './shared'

/**
 * The skyline: a few hundred instanced volumes sharing one shader that draws
 * their facades.
 *
 * Each lit window is a small room, not a yellow rectangle: the fragment shader
 * traces the view ray into a box behind the glass, so walls, ceiling light and
 * floor shift with parallax as you move. Beyond the distance where a window is
 * smaller than a pixel the pattern fades to its own average, or it would crawl.
 */

export type Tower = { x: number; z: number; y: number; w: number; d: number; h: number; rot: number; seed: number; twist: number; taper: number; tint: number }

const FACADE = /* glsl */ `
  float h21(vec2 p) { p = fract(p * vec2(234.34, 435.345)); p += dot(p, p + 34.23); return fract(p.x * p.y); }
  vec3 h23(vec2 p) { return vec3(h21(p), h21(p + 11.7), h21(p + 37.1)); }
  // Ray into a unit room, one per tenant rather than one per pane: ceiling
  // strips, a back wall, a dark floor, and a row of desks halfway in.
  vec3 room(vec2 uv, vec3 rd, float bays, float h, vec3 lamp) {
    vec3 ro = vec3(uv, 0.0);
    rd.z = max(rd.z, 1e-3);
    vec3 inv = 1.0 / rd;
    vec3 t = max((vec3(0.0) - ro) * inv, (vec3(1.0) - ro) * inv);
    float m = min(t.x, min(t.y, t.z));
    vec3 hit = ro + rd * m;
    vec3 c = lamp * 0.34;
    if (m == t.y) {
      if (rd.y > 0.0) {
        float strip = smoothstep(0.30, 0.22, abs(fract(hit.z * 3.0) - 0.5)) * smoothstep(0.46, 0.40, abs(fract(hit.x * bays * 0.5) - 0.5));
        c = lamp * (0.30 + 2.6 * strip);
      } else c = lamp * 0.13;
    } else if (m == t.z) c = lamp * (0.26 + 0.26 * hit.y);
    else c = lamp * (0.20 + 0.18 * hit.y);
    float z = 0.42 + 0.2 * h;
    if (m * rd.z > z) {
      vec2 k = ro.xy + rd.xy * (z / rd.z);
      float top = 0.20 + 0.16 * step(0.55, h21(vec2(floor(k.x * bays * 1.7), h * 91.0)));
      c *= mix(1.0, 0.22, step(k.y, top));
    }
    return c;
  }`

export function makeTowers(density: number) {
  const rand = rng(20261229)
  const list: Tower[] = []
  const clear = (x: number, z: number, r: number) => PLACES.every((p) => Math.hypot(p.x - x, p.z - z) > p.court + r + 3)

  const stack = (x: number, z: number, size: number, height: number, rot: number) => {
    const seed = rand()
    const style = rand()
    const tint = rand()
    const d = size * (0.7 + rand() * 0.5)
    if (style < 0.26) {
      list.push({ x, z, y: 0, w: size, d: size, h: height, rot, seed, twist: (rand() - 0.5) * 2.4, taper: 0.55 + rand() * 0.3, tint })
      list.push({ x, z, y: 0, w: size * 1.35, d: size * 1.35, h: 7 + rand() * 5, rot, seed: seed + 0.1, twist: 0, taper: 1, tint })
    } else if (style < 0.62) {
      let y = 0
      let w = size
      let dd = d
      const n = 2 + Math.floor(rand() * 3)
      for (let i = 0; i < n; i++) {
        const h = (height * (i === 0 ? 0.52 : 0.48 / (n - 1))) * (0.85 + rand() * 0.3)
        const ox = (rand() - 0.5) * (size - w) * 0.6
        list.push({ x: x + ox, z, y, w, d: dd, h, rot, seed: seed + i * 0.07, twist: 0, taper: 1, tint })
        y += h
        w *= 0.66 + rand() * 0.14
        dd *= 0.68 + rand() * 0.16
      }
      list.push({ x, z, y, w: 0.5, d: 0.5, h: 10 + rand() * 18, rot, seed: 9, twist: 0, taper: 0.3, tint: 2 })
    } else {
      const gap = size * 0.16
      const h2 = height * (0.7 + rand() * 0.24)
      const c = Math.cos(rot)
      const s = Math.sin(rot)
      const o = size * 0.29 + gap
      list.push({ x: x + c * o, z: z - s * o, y: 0, w: size * 0.55, d, h: height, rot, seed, twist: 0, taper: 0.92, tint })
      list.push({ x: x - c * o, z: z + s * o, y: 0, w: size * 0.55, d, h: h2, rot, seed: seed + 0.3, twist: 0, taper: 0.92, tint })
      for (let k = 1; k <= 2; k++) list.push({ x, z, y: h2 * (k * 0.33), w: gap * 3.4, d: d * 0.4, h: 4, rot, seed: seed + 0.5 + k, twist: 0, taper: 1, tint })
    }
  }

  // Street wall just past the walkable edge, then two rings of giants behind.
  const rings = [
    { r: BOUND + 28, n: 28, size: [11, 18], h: [12, 34], jitter: 6, pow: 1.6 },
    { r: BOUND + 62, n: 24, size: [15, 24], h: [34, 96], jitter: 18, pow: 1.9 },
    { r: BOUND + 135, n: 28, size: [20, 34], h: [60, 210], jitter: 36, pow: 2.3 },
    { r: BOUND + 240, n: Math.round(34 * density), size: [26, 46], h: [80, 340], jitter: 70, pow: 2.6 },
  ]
  for (const ring of rings)
    for (let i = 0; i < ring.n; i++) {
      const a = ((i + rand() * 0.55) / ring.n) * Math.PI * 2
      const r = ring.r + (rand() - 0.3) * ring.jitter
      const x = Math.cos(a) * r
      const z = Math.sin(a) * r
      const size = ring.size[0] + rand() * (ring.size[1] - ring.size[0])
      const height = ring.h[0] + Math.pow(rand(), ring.pow) * (ring.h[1] - ring.h[0])
      if (clear(x, z, size * 0.7)) stack(x, z, size, height, -a + Math.PI / 2 + (rand() - 0.5) * 0.24)
    }

  const geo = new THREE.BoxGeometry(1, 1, 1, 1, 14, 1).translate(0, 0.5, 0)
  const n = list.length
  const mesh = new THREE.InstancedMesh(geo, undefined, n)
  const aSize = new Float32Array(n * 3)
  const aMeta = new Float32Array(n * 4)
  const m = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  list.forEach((t, i) => {
    q.setFromAxisAngle(up, t.rot)
    m.compose(new THREE.Vector3(t.x, t.y, t.z), q, new THREE.Vector3(1, 1, 1))
    mesh.setMatrixAt(i, m)
    aSize.set([t.w, t.h, t.d], i * 3)
    aMeta.set([t.seed * 97.13 + i * 1.37, t.twist, t.taper, t.tint], i * 4)
  })
  geo.setAttribute('aSize', new THREE.InstancedBufferAttribute(aSize, 3))
  geo.setAttribute('aMeta', new THREE.InstancedBufferAttribute(aMeta, 4))

  const mat = new THREE.MeshStandardMaterial({ color: '#ffffff', metalness: 0.7, roughness: 0.4 })
  patchPBR(mat, 'tower', (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        'varying vec3 vWP;',
        /* glsl */ `varying vec3 vWP;
        attribute vec3 aSize; attribute vec4 aMeta;
        varying vec3 vL; varying vec3 vNL; varying vec4 vMeta; varying vec3 vS; varying vec3 vEyeL;`,
      )
      .replace(
        '#include <beginnormal_vertex>',
        /* glsl */ `vec3 objectNormal = normal;
        float ta = aMeta.y * position.y; float cs = cos(ta), sn = sin(ta);
        objectNormal.xz = mat2(cs, sn, -sn, cs) * objectNormal.xz;`,
      )
      .replace(
        '#include <begin_vertex>',
        /* glsl */ `vec3 transformed = position * aSize;
        vL = transformed; vNL = normal; vMeta = aMeta; vS = aSize;
        transformed.xz *= mix(1.0, aMeta.z, position.y);
        transformed.xz = mat2(cs, sn, -sn, cs) * transformed.xz;
        vec3 eye = (inverse(modelMatrix * instanceMatrix) * vec4(cameraPosition, 1.0)).xyz;
        vEyeL = transformed - eye;
        vEyeL.xz = mat2(cs, -sn, sn, cs) * vEyeL.xz;`,
      )
    shader.fragmentShader = shader.fragmentShader
      .replace('varying vec3 vWP;', `varying vec3 vWP;\nvarying vec3 vL; varying vec3 vNL; varying vec4 vMeta; varying vec3 vS; varying vec3 vEyeL;\n${FACADE}\nvec3 tEmit; float tRough; float tMetal; vec3 tTilt;`)
      .replace(
        '#include <map_fragment>',
        /* glsl */ `
        float seed = floor(vMeta.x);
        vec3 fs = h23(vec2(seed, 3.1));
        bool side = abs(vNL.y) < 0.5;
        bool xf = abs(vNL.x) > 0.5;
        vec2 fuv = vec2((xf ? vL.z : vL.x) + 200.0, vL.y);
        float along = xf ? vL.z / vS.z : vL.x / vS.x;
        vec3 hull = mix(vec3(0.030, 0.035, 0.045), vec3(0.075, 0.075, 0.085), fs.x);
        diffuseColor.rgb = hull; tEmit = vec3(0.0); tRough = 0.42; tMetal = 0.85; tTilt = vec3(0.0);
        if (vMeta.w > 1.5) { tEmit = vec3(3.0, 0.25, 0.15) * step(0.93, vL.y / vS.y) * (0.5 + 0.5 * sin(uTime * 2.4 + seed)); }
        else if (side) {
          vec2 cell = vec2(mix(1.25, 1.9, fs.y), mix(3.4, 4.1, fs.z));
          vec2 g = fuv / cell; vec2 id = floor(g); vec2 fr = fract(g);
          vec2 fw = fwidth(g); float fine = 1.0 - smoothstep(0.30, 0.95, max(fw.x, fw.y));
          float mull = mix(0.022, 0.05, fs.x), sill = mix(0.07, 0.24, fs.y * fs.x);
          vec2 e0 = smoothstep(vec2(mull, sill) - fw, vec2(mull, sill) + fw, fr) * (1.0 - smoothstep(vec2(1.0 - mull, 0.955) - fw, vec2(1.0 - mull, 0.955) + fw, fr));
          float pane = e0.x * e0.y;
          // Tenancies: runs of bays on one floor that share a lease, a lamp and a bedtime.
          float bays = 3.0 + floor(h21(vec2(id.y, seed + 5.0)) * 5.0);
          float bx = id.x + floor(h21(vec2(id.y, seed + 8.0)) * 7.0);
          vec3 tn = h23(vec2(floor(bx / bays), id.y * 3.1 + seed));
          vec3 h = h23(id + seed);
          // Most offices have gone home: the skyline is a backdrop, and the plaza is what you came to see.
          float late = 0.13 + 0.24 * step(0.68, h21(vec2(id.y, seed)));
          float lit = step(tn.x, late) * step(h.x, 0.94);
          // Mostly office tubes, some homes, and the odd karaoke floor.
          vec3 lamp = mix(vec3(1.0, 0.72, 0.44), vec3(0.86, 0.94, 1.0), smoothstep(0.22, 0.48, tn.y));
          lamp = mix(lamp, tn.x < 0.12 ? vec3(1.0, 0.28, 0.62) : vec3(0.30, 0.78, 1.0), step(0.93, tn.y));
          float power = lit * (0.34 + 0.62 * tn.z * tn.z);
          vec3 rd = normalize(vEyeL);
          vec3 rr = vec3((xf ? rd.z : rd.x) / (bays * cell.x), rd.y / cell.y, abs(xf ? rd.x : rd.z) / 7.0);
          vec3 inside = room(vec2((mod(bx, bays) + fr.x) / bays, (fr.y - sill) / (0.955 - sill)), rr, bays, tn.z, lamp) * power * 1.25;
          // Some blinds are half down.
          float blind = step(1.0 - 0.75 * h.y * h.y * step(0.6, h.z), fr.y);
          inside = mix(inside, lamp * power * 0.16 * (0.75 + 0.25 * sin(fr.y * 150.0) * step(fw.y, 0.012)), blind);
          vec3 flatCol = lamp * power * 0.36;
          vec3 avg = vec3(0.92, 0.88, 1.0) * 0.024;
          tEmit = mix(avg, mix(flatCol, inside, smoothstep(0.5, 0.14, max(fw.x, fw.y))) * pane, fine);
          diffuseColor.rgb = mix(hull, vec3(0.010, 0.014, 0.020), pane * fine);
          tRough = mix(0.40, 0.05, pane * fine + (1.0 - fine) * 0.6);
          tMetal = mix(0.85, 0.55, pane * fine);
          // Panes are never perfectly parallel; the wobble is what makes glass look like glass.
          tTilt = (h - 0.5) * 0.03 * pane * fine;
          // Light bands every so many floors, and lit corners on some towers.
          float every = floor(mix(9.0, 22.0, fs.x));
          float band = step(mod(id.y, every), 0.5) * step(0.80, fs.y);
          vec3 bandCol = fs.z < 0.28 ? vec3(0.25, 0.80, 1.0) : fs.z < 0.52 ? vec3(1.0, 0.16, 0.52) : fs.z < 0.70 ? vec3(1.0, 0.14, 0.10) : fs.z < 0.86 ? vec3(0.62, 0.34, 1.0) : vec3(1.0, 0.72, 0.34);
          tEmit = mix(tEmit, bandCol * 0.9 * smoothstep(0.45, 0.5, fr.y) * (1.0 - smoothstep(0.62, 0.67, fr.y)), band * fine);
          tEmit += bandCol * band * (1.0 - fine) * 0.07;
          float corner = smoothstep(0.490, 0.495, abs(along)) * step(0.91, fs.x);
          tEmit += bandCol * corner * 1.1;
          tEmit += bandCol * smoothstep(0.55, 0.3, vS.y - vL.y) * step(0.86, fs.y) * 0.8;
        } else { tRough = 0.7; diffuseColor.rgb = hull * 0.8; }`,
      )
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = tRough;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = tMetal;')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + tTilt);')
      .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += tEmit;')
  })
  mesh.material = mat
  mesh.frustumCulled = false
  // Last but for the sky: every pixel of it traces a room, and most of it is behind something.
  mesh.renderOrder = 6
  mesh.receiveShadow = false
  mesh.castShadow = false
  return { mesh, count: n, list }
}
