# TOKYO DRIFT GT

Real-time 3D browser driving game built with Three.js, TypeScript, and Vite — featuring 7 Japanese stages, 4 selectable vehicles (including the Type-10 MBT tank with a 120mm cannon), Police Chase Mode, and 3D airborne stunts.

## Stages (`1`–`7`)
1. **東京・丸の内** — Tokyo urban avenues & skyscrapers
2. **箱根・峠** — Alpine winding mountain pass & Lake Ashi suspension bridge
3. **湘南・海 R134** — Sagami Bay oceanfront straight & Enoshima causeway
4. **銀座・ナイト** — Neon twilight metropolis
5. **湾岸・サイバースカイライン** — Elevated Tokyo Bay highway, Cyber Light-Arch Tunnel, Boost Pads & Sky-Ring jumps
6. **富士・雪氷ドリフト峠** — Low-grip snow/ice touge with Vermilion Torii Gates & Mt. Fuji
7. **お台場・メガスタントパーク** — Open stunt arena with 10 mega ramps, 8 boost pads, floating stunt rings & Ferris wheel

## Vehicles (`G`)
- **Ferrari 458 GT** — 500+ km/h hypercar
- **10式戦車 Type-10 MBT** — 360° rotating turret (`Q`/`E`), fireable 120mm cannon (`F` or Left-Click), 15m blast radius
- **Apex F1 Hyper-Racer** — 600 km/h open-wheel downforce racer
- **Giga Monster Crusher** — Lifted monster truck with massive tires

## Controls
| Key | Action |
| --- | --- |
| `W A S D` / Arrows | Drive, brake, steer |
| `Space` | Drift / Handbrake |
| `Shift` | Nitrous Boost |
| `G` | Cycle vehicle |
| `Q` / `E` | Rotate tank turret |
| `F` / Left-Click | Fire 120mm tank cannon |
| `X` | Toggle Police Chase Mode |
| `V` / `C` | Driver view / Cycle cameras |
| `1`–`7` | Switch stage |
| `T` / `P` / `L` / `M` / `R` | Weather / Paint / Lights / Audio / Reset |

## Personal Bests / 自己ベスト

Open 自己ベスト from the title screen or driving HUD to compare each road vehicle's top speed and best banked drift combo by stage. Records are saved in this browser during free roam; Police Chase runs do not count. The dialog pauses the game, and Escape returns you to the same view.

## Graphics quality / 画質

Use the **画質** selector on the title screen or in the HUD. **Performance (軽量)** lowers render resolution and shadow cost; **High (高精細)** is the desktop default, with SMAA edge smoothing; **Ultra (最高画質)** raises the render and shadow resolution with a GPU-size and pixel-budget cap. The setting applies immediately and is saved in the browser. The reworked asphalt and city facade materials are used in every mode.

## City architecture

Tokyo and Ginza share the same road layout and collisions as before, but the buildings now vary by district: brick station frontage, stepped offices, corner department stores, quieter low-rise blocks and planted courtyards. Shopfronts, overhangs, window arches, bollards and lane arrows use original, reusable geometry. Repeated pieces are instanced by material; this update does not use assets from the games that inspired it.

## Ginza showcase: street surfaces, storefronts and rain

Choose **銀座**, then use **T** to compare twilight, midnight rain and noon. The wet-reflection pass runs at the first Ginza intersection only when **最高画質** is selected during rain. It samples a mirrored camera through uneven road puddles, not a global mirror. Other modes keep the material and pavement details without paying the cost of the second pass.

- Road cars have individual soft tire-contact masks; they fade out when the car leaves the ground.
- Ginza shops have real recesses, glass, doors and display objects. Street markings, inspection covers and patches are visual only and do not change the road physics.
- The original sidewalk planters were modeled in Blender. Regenerate the GLB with `blender -b -t 2 --python tools/build-ginza-street-furniture.py`.

## Sharp drift and detailed street fleet

- Turn and hold **Space** (handbrake) together to start the drift more quickly. Holding Space in a straight line does not add yaw. The extra steering response fades as the slip angle builds and does not change regular cornering.
- The Tokyo and Ginza sidewalks add original Blender shelters, bicycles, postboxes, drink kiosks, tactile paving, wayfinding and service equipment. They are decorative and do not alter the road/collision geometry.
- NPC traffic uses original Blender sedan and van silhouettes with a taxi variant, modeled windows, wheel faces and lamps. Nearby cars use the detailed geometry; traffic farther away switches to simpler meshes. The AI routes and collision shapes are unchanged.

To regenerate the original assets, run Blender in background mode with one of `tools/build-city-kit.py`, `tools/build-city-service-kit.py`, or `tools/build-traffic.py`. The repository GLBs are Draco-compressed with glTF Transform. The game uses its bundled decoder; no npm runtime dependency was added.

## Blender asset inventory

See the [live Blender asset checklist](docs/BLENDER-ASSET-CHECKLIST.md) for what's modeled, placed, and still pending on each stage. Update `docs/asset-inventory.json` and run `node tools/render-asset-checklist.mjs` when adding a reusable model or changing placement status. Keep original sources, metric origins, and export names intact. The standalone GLBs in the reusable asset pack can be checked in Godot with `godot --headless --script tools/verify-portable-assets.gd -- /path/to/GLB`. This checks mesh import, not integration or gameplay.

## Local Development

```bash
npm install
npm run dev
npm run build
```
