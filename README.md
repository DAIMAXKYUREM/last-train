# The Last Train — 23:47

An interactive portfolio set in a Japanese commuter carriage at night. Drag to
look around; click a poster in the overhead rack to read a section.

Next.js · React Three Fiber · cel shading · VRM avatar.

```bash
npm run dev
```

---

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

## Deploy

Push to GitHub, then import at [vercel.com/new](https://vercel.com/new). Zero
config — it's a stock Next.js app. Every push to `main` redeploys.
