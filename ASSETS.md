# Assets & licences

Every third-party asset used in this project, with its licence and the
attribution it requires. **Do not remove an entry from
`CREDITS` in `src/lib/content.ts` without also removing the asset** — those
entries are the licence obligation, and they are what the Credits poster
renders.

The train's candidates were verified by direct fetch on 2026-08-07; the city's
assets in December 2026.

---

## Currently shipped

### The city (`/`)

Buildings, streets, towers, flying cars, the maglev, crates, cones and the
drone are generated in code. These are downloaded:

| File | Origin | Licence |
|---|---|---|
| `public/city/car.glb` | [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), Eric Chadwick, Darmstadt Graphics Group | **CC BY 4.0, credit required.** Compressed and repainted; licence plate, engine and pedals removed. |
| `public/city/avatar.vrm` | **AvatarSample_C**, pixiv VRoid Project | VRoid sample model terms, see below |
| `public/city/tree.glb`, `fern.glb` | [Poly Haven](https://polyhaven.com): Pachira aquatica 01, Anthurium botany 01 | CC0 |
| `public/city/{asphalt,paving,panel,concrete}_*.webp`, `sky.webp` | [Poly Haven](https://polyhaven.com) | CC0 |

The credit for the car lives in `ASSET_CREDITS` in `src/lib/resume.ts` and is
shown in the map and on `/read`. Keep it while the car ships.

Physics is [Rapier](https://rapier.rs) (`@dimforge/rapier3d`, Apache-2.0).

### The train (`/train`)

The carriage and its city are procedural. The passenger is the city's
`avatar.vrm`. Two more avatars stay in the repository but no page loads them,
so `.vercelignore` keeps them off the site:

| File | Origin | Licence |
|---|---|---|
| `public/avatar.vrm` | Authored by the site owner in VRoid Studio | Owner's own work |
| `public/avatar-agent.vrm` | **AvatarSample_C**, pixiv VRoid Project | VRoid sample model terms, see below |

### AvatarSample_C

It is one of pixiv's stock sample models.
[Their terms](https://vroid.pixiv.help/hc/en-us/articles/4402394424089) let
anyone use, edit and redistribute it, commercially or not, with no credit
required. Two limits: do not charge for the model itself, and do not relabel it
as CC0. The site credits it anyway. (An earlier version of this file said credit
was obligatory, going by a field in the file's metadata.)

The model is widely recognisable. A character authored for this site would read
as more deliberate.

---

## Cleared for use in the train — drop in when wanted

### Car interior

| Asset | Author | Licence | Notes |
|---|---|---|---|
| [Subway_\[interior\]](https://sketchfab.com/3d-models/subway-interior-b7f25426ac674a9291ba092fb9fe8406) | Comicaroid | **CC BY 4.0** | 35,066 faces. Manga-background asset, **untextured** — pure geometry, ideal for cel shading. First choice for replacing the procedural shell. |
| [Semi-Modern Train](https://sketchfab.com/3d-models/semi-modern-train-f2933788134647ae9f98238e00ec97a4) | Yarek212 | **CC BY 4.0** | 252,874 faces — far too heavy whole. Modelled on the JR E231-500. Harvest the seat run, doors, and window frames in Blender. |
| [JR東日本E231系電車](https://sketchfab.com/3d-models/jre231-98d47a9e4aca454d9c02eb2c690fdaee) | own.guest | **CC BY 4.0** | 63,200 faces. A real Chuo-Sobu Line car; the most authentic option. |
| [Train with Interior Low Poly](https://sketchfab.com/3d-models/train-with-interior-low-poly-c59afdd9e83b4eaa805bd3f657ad8803) | 00amza | **CC BY 4.0** | 9,251 faces. Generic rather than Japanese, but the lightest by a wide margin. |
| [Japanese Train Station Bench](https://poly.pizza/m/0lu4tQLuAqL) | Andrew-John Hickman | **CC BY 3.0** | Platform bench, not in-car. OBJ + GLTF. |

### Props

| Asset | Author | Licence | Notes |
|---|---|---|---|
| [Household Props 001](https://poly.pizza/bundle/Household-Props-001-KsNBhP96PT) | CreativeTrio | **CC0** | 77 models. Closed umbrella, headphones, books, trash bin. |
| [Survival Pack](https://poly.pizza/bundle/Survival-Pack-XzvQPP0yWB) | Quaternius | **CC0** | 32 models. Backpack, bottle, can, phone (224 tris). |
| [JPN Vending Machine Drink Cans](https://sketchfab.com/3d-models/jpn-vending-machine-drink-cans-0411cdc46a5d41caa1311168874a1581) | adenotoxin | **CC BY 4.0** | 11 Japanese cans incl. canned coffee. Parody labels, so no trademark exposure. |
| [Modular Sushi Restaurant Kit](https://poly.pizza/bundle/Modular-Sushi-Restaurant-Kit-LJZrZsNPM7) | Quaternius | **CC0** | 86 models. The only genuinely Japanese CC0 kit found. Shoji walls, torii, Japanese doors. |

**Download Quaternius models via Poly Pizza, not quaternius.com** — Poly Pizza
serves a one-click GLTF bundle, the author's own site only offers FBX/OBJ.

---

## Rejected — do not use

| Asset | Reason |
|---|---|
| **kyuukonneko's train interior kit** | Tagged CC Attribution, but **every model description reads "do not use."** The tag and the author's stated intent conflict; respect the author. |
| [V3B4's 京阪3300形 Keihan set](https://sketchfab.com/3d-models/33001-d24f0d71afa444c18b85e3a8e3b0e182) | **CC BY-NC.** Geometrically ideal, but a portfolio exists to attract work — calling it non-commercial is a stretch not worth resting the whole site on. |
| [Urban Study #004: HK MTR interior](https://sketchfab.com/3d-models/urban-study-004-hong-kong-mtr-train-interior-5d8c18bbd81c48489c1d3a89408c6109) | Raw photogrammetry: noisy non-manifold mesh with baked lighting. Cel shading amplifies both. Reference only. Also tagged `noai`. |
| **Anything from BOOTH.pm** | See below. |
| **Poly Haven models, in the train** | CC0, but photoreal PBR scans fight the cel shader. The city is physically based, and uses them. |
| **Quixel Megascans** | The free-for-everyone window closed at the end of 2024. Any tutorial saying otherwise is stale. |
| **KayKit** | Free packs are fantasy/medieval; CC0 claim not verifiable on the itch.io listing. |
| **Quaternius Modular Train Pack** | Misleading name — exteriors only. No interior, seats, or poles. |

### Why BOOTH is excluded

BOOTH imposes **no platform licence**; every shop writes its own 利用規約, and
they are inconsistent. Two specific problems for a web project:

1. **再配布禁止 (no redistribution) is near-universal.** A three.js site serves
   the raw `.glb` to every visitor's browser, where anyone can pull it from the
   network tab. Most of those clauses were written imagining Unity and VRChat,
   where the mesh is baked into a world upload. Serving it over HTTP is
   materially closer to redistribution than what those authors had in mind.
   Draco compression changes nothing legally.
2. **The licence is often not on the item page.** Verified example: a free
   listing whose entire licence text reads *"please check the terms of use
   within the shop"* — terms on a separate Japanese-only page, with the Free
   Download button right there. You can ship something having never seen its
   licence.

Use BOOTH for reference. If a paid interior with legible terms is wanted,
¥1,500–3,900 buys one.

---

## VRM notes

- **`vrm.meta` carries the licence inside the file** — `commercialUsage`,
  `allowRedistribution`, `creditNotation`. Every default is the restrictive
  option, so an unset field means *no*. Readable at runtime; worth asserting on
  in CI if third-party avatars are ever used.

- **Known and accepted:** `public/avatar.vrm` still carries VRoid's default
  metadata — `allowRedistribution: false`, `modification: prohibited`,
  `avatarPermission: onlyAuthor`, `commercialUsage: personalProfit`. The
  character is the site owner's own work, so no third party's rights are
  involved, but the file does declare "do not redistribute" while being served
  publicly from the homepage. Decided on deliberately rather than overlooked.
  To change it later: set the fields on the Information tab of VRoid Studio's
  export dialog and re-export over the same path.

- **Size:** 10.31 MB on disk, ~3.97 MB over the wire once Vercel compresses.
  57 morph targets account for 5.45 MB of that, textures 3.35 MB — of which
  **1.34 MB is an embedded thumbnail that is never rendered**. Stripping it is
  the cheapest available win if the avatar ever needs to get smaller.
- Pixiv's [7 free `.vrma` animations](https://vroid.booth.pm/items/5512385) are
  genuinely free with credit to *pixiv Inc. VRoid Project* — but **none are
  seated**, which is why the idle in `Avatar.tsx` is procedural.

---

## Fonts

| Font | Source | Licence |
|---|---|---|
| Saira | Google Fonts via `next/font` | SIL Open Font License 1.1 |
| Zen Kaku Gothic New | Google Fonts via `next/font` | SIL Open Font License 1.1 |
| JetBrains Mono | Google Fonts via `next/font` | SIL Open Font License 1.1 |
| Dela Gothic One, RocknRoll One, Reggae One, Yusei Magic, Potta One, Shippori Mincho B1, DotGothic16, M PLUS Rounded 1c | Google Fonts, drawn once into `public/city/signs.webp`; the fonts themselves are not shipped | SIL Open Font License 1.1 |

The first three are self-hosted at build time by `next/font` — no runtime request to
Google, and nothing to attribute in the UI.
