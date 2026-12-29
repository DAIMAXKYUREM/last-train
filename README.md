# Shreyas Changder: a portfolio you can walk around

You step off the last train into a blue-hour city of the future. Each
building holds one part of the résumé. Walk, take the hoverbike, drive, or fly;
four small games come from the research.

Short of time? **Fly the 90-second tour** from the opening screen (or press `T`):
the car takes you past every building with a caption at each. `R` takes off and
lands, `P` is photo mode, and the vending machines give out results.

| Route | What it is |
|---|---|
| `/` | The city |
| `/read` | The same content as a plain page. Also what you get without WebGL 2 |
| `/train` | The earlier portfolio, a cel-shaded night train |

```bash
npm install
npm run dev
```

The guide you can talk to needs `GEMINI_API_KEY` in `.env.local`, and in the
project settings on Vercel.

## Editing

**`src/lib/resume.ts`** holds everything the city, `/read` and the guide say.
**`src/city/places.ts`** says where each building stands.
The train reads `src/lib/content.ts`.

## How the city works

`src/city/` is a plain three.js engine; React (`src/components/city/`) draws only
the interface. They talk through `src/city/store.ts`, and per-frame values go
through `City.frame` so nothing re-renders 60 times a second.

| File in `src/city/gl/` | What it does |
|---|---|
| `ground.ts` | Streets: puddles that come and go with the rain, and a planar reflection in them |
| `crisp.ts` | Smooth edges and full screen resolution, gathered over several frames |
| `pbr.ts`, `lightmap.ts`, `fog.ts` | Shared surfaces, baked street light, a thin haze far away, and a limit on how bright anything gets |
| `neon.ts` | Japanese signs, paper lanterns and vending machines. Every sign is one draw |
| `expressway.ts` | Raised road on floodlit piers, long-exposure light trails, rooftop beacons |
| `landmarks.ts`, `towers.ts`, `street.ts` | The buildings |
| `boids.ts` | Flying cars. Each steers by its neighbours; the traffic is what comes out |
| `dust.ts` | Particles integrated on the GPU: wind, gravity, wakes, shockwaves, the reactor's pull |
| `physics.ts` | Rigid bodies (Rapier): crates, cones, orbs |
| `car.ts`, `player.ts` | Driving, riding and walking, all with real momentum |
| `garage.ts` | Cars drawn in code: a side outline, a skin stretched over it, and how wide it is at each height |
| `bike.ts` | The hoverbike, where its rider's hands and feet go, and its light trail |
| `orbit.ts` | The skills round the reactor. They always face you, in one draw |
| `flight.ts` | How low a car may fly over each building, and where it can take off or land |
| `tour.ts` | The guided flight: its route, its pace and its camera |
| `scatter.ts` | Instancing with culling and level of detail per copy |
| `still.ts` | Merges everything that never moves into one mesh per surface, in ten slices so what is behind you is skipped |

**If you add to it, watch draw calls, not triangles.** The frame is limited by
how many things the CPU has to submit. Reuse the surfaces in `pbr.ts`, build
with `Batch`, and put anything repeated through `Scatter`.

**Never change how many lights are in the scene.** Every material is compiled
for an exact count, so hiding an object that carries a light rebuilds them all.
Dim it instead. This once added ten seconds to a first visit.

**Anything solid needs a collider as well as a shape.** What you see and what
stops you are separate lists: return a `colliders` entry with whatever you build.
If it is tall, give it a cylinder in `MASS` in `flight.ts` too.

**In shaders, `pow()` needs a base that cannot go below zero.** On some chips a
hair under zero is not a number, and bloom spreads one such pixel over the whole
screen as a black frame. Resizing also wipes the canvas, so it only happens at
the start of a frame that will redraw it.

**Files in `public/city/` are cached by visitors for a year.** Their addresses
carry a fingerprint made at build time (`next.config.ts`), so replacing one is
enough: load it with `cityFile()` and everybody gets the new version. Restart
`npm run dev` after changing one.

**Anything that moves by itself has to say so.** `crisp.ts` builds each picture
partly from the ones before it. Pass a moving object to `movers()` or it will
come out blocky. After a camera jump, call `crisp.cut()`. Moving text goes in
`over` instead, which draws it on the finished picture at full resolution.

**A reflection gets a plainer city.** Put a costly object on layer `SEEN` and a
simple stand-in on `MIRRORED` (`shared.ts`), as the cars do.

Quality picks itself (high, medium, low) and adjusts as it runs. Quality and
weather can be changed in the map. By default it is dry, with a shower of about
40 seconds every five minutes.

## Deploy

Push to GitHub; Vercel builds `master` with no configuration. If a build fails
on a Google font, the build cache is stale: redeploy without it.

---

# The train (`/train`)

## The one file you'll actually edit

**`src/lib/content.ts`** holds everything the site says — sections, entries,
contact links, credits. The 3D poster rack and the 2D fallback both read from
it, so they can never drift apart. Edit that, not the components.

Adding a section adds a poster. Slots are spaced by `POSTER_PITCH` from
`POSTER_Z0` in `src/lib/layout.ts`; if you add enough that the last one falls
past `CAR.zStart`, lengthen the carriage or tighten the pitch.

## Almost everything is procedural

The carriage, seats, straps, grab poles, poster frames, props, and the entire
city outside are generated in code — no downloaded models. That is why the
whole scene is a few hundred KB before the avatar. It was also forced: three
independent asset searches found no free tsurikawa strap or train poster frame
under a licence that permits serving geometry over HTTP. See
[ASSETS.md](./ASSETS.md).

```
src/
  lib/
    content.ts      ← your portfolio content. Start here.
    layout.ts       ← carriage dimensions, poster slots, camera views
    toon.ts         ← palette, cel-shading ramp, shared materials, sway constants
    cityTexture.ts  ← procedural skyline + trackside canvas generation
    textTexture.ts  ← poster / signage / ad canvas generation
    useDeviceTier.ts
  components/
    Scene.tsx       ← the Canvas, lights, post-processing
    Hud.tsx  Panel.tsx  Loader.tsx  Fallback2D.tsx
    three/
      TrainCar.tsx  Fittings.tsx  NightCity.tsx
      AdRack.tsx    Props.tsx     Avatar.tsx    CameraRig.tsx
```

## The avatar

Drop a VRM at `public/avatar.vrm` and it is picked up automatically — no code
change. If the file is missing, a cel-shaded stand-in sits in the seat instead,
so the scene is always presentable.

Made in [VRoid Studio](https://vroid.com/en/studio). On export, the settings
that matter for web are **Delete Transparent Meshes**, **Edit Hair
Cross-Section**, material reduction to 2, and **Texture Quality 2048**. Aim
under ~30k polygons.

The seated pose and idle are procedural (`Avatar.tsx`) — free seated `.vrma`
animations effectively do not exist. Two things worth knowing if you touch it:

- The model is re-grounded on its **hip bone** after posing. A VRM's origin
  sits on the floor between the feet, so seating it by the origin leaves the
  body hovering a seat's height above the bench.
- In the VRM rest pose the arms extend along ±X, so `rotation.x` on an arm bone
  only *twists* it. Lowering the arm is Z; swinging it forward and bending the
  elbow are both Y.

## Motion

`SWAY` in `toon.ts` drives the carriage roll. Three incommensurate frequencies
(1.6 / 5.2 / 0.9 Hz) so the motion never visibly loops, at amplitudes small
enough that you feel it rather than see it. The straps swing on the same base
frequency with per-strap phase offsets, and the avatar's torso answers the roll
on a lag — that shared frequency is what makes everything feel like it is in
the same vehicle. Turn the amplitudes up and it reads as seasickness.

The city's four layers sit at 220 m, 90 m, 30 m and 3.4 m, with every scroll
rate derived from one train speed. Real distances are the point: parallax is a
function of distance, so layers bunched near the glass can only ever scroll at
the same apparent rate no matter what speeds you give them.

## Accessibility & fallback

`prefers-reduced-motion`, no WebGL, or a weak device drops to `Fallback2D` — a
flat page reading the same content. Low-power devices that *can* run WebGL get
a `lite` tier: reduced pixel ratio, no post-processing.
