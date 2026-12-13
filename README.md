# Fernando OS · World Tour

My portfolio as a real-time 3D world: a small low-poly night planet you drive around in a red muscle car, with Sky (my husky) running alongside. Each landmark is a project. Drive up to it, press **Enter** and its card opens: what it is, my role, the stack, and links to the live site and the code.

Built from scratch with Three.js, WebGL2 and custom GLSL shaders. Everything is procedural: there are no 3D models, textures or audio files. It started as my project for the Computer Graphics course (Universidade Aberta, 2026) and is now my official portfolio.

**Classic site:** [iamfernando.dev](https://iamfernando.dev) · **English by default**. Press `L`, use the EN/PT button or add `?lang=pt` for Portuguese.

## Run it
Requirements: Node 20+ and a current browser with WebGL2 (Chrome, Edge, Firefox).

**One command** (installs, builds and serves everything on one server, on any OS):

```bash
npm run go                   # → http://localhost:3001
```

For development, with hot reload (front end + API separately):

```bash
npm install
npm run dev                  # front end on http://localhost:5173, API on :3001
```
Local production build (one server): `npm start` → http://localhost:3001. The front end also works without the API (it falls back to `content/zones.json`).

On a phone or tablet (no keyboard) the start screen suggests the classic site. You can still explore the planet in orbit mode by dragging with your finger.

**Lab (dev only):** with `npm run dev` running, `http://localhost:5173/lab.html` shows one object at a time (Sky, car, portal, landmarks) with sliders, a transform gizmo and PNG / JSON / .glb export. Tuned values are pasted back into the code.

## Controls
| Key | Action |
|---|---|
| W A S D / arrows | drive (Shift = boost) |
| Enter | open the project card at a landmark (and get its passport stamp) |
| 1 – 8 | travel to a landmark through the portal |
| H | back to the start (the garage) |
| P | passport (stamps from the places you visited) |
| I | about me |
| O / V | free orbit (whole planet) / orbit view above the car |
| C | Sky's camera |
| Q | quality (high / low / minimum; automatic by default) |
| M | sound (procedural, Web Audio) |
| L | English ↔ Portuguese |
| mouse | drag to rotate the camera, wheel to zoom |

## Technical highlights
1. **Driving on a sphere.** The car's state is a direction and a forward vector on the unit sphere. Moving rotates both about their cross product, and Gram-Schmidt keeps them orthogonal.
2. **Teleport portal.** A custom shader (polar swirl + fBm noise) plus a screen-space radial warp on a half-float MSAA render target.
3. **Sky's fur.** Shell texturing: one instanced draw per body part. The tips bend with wind, inertia and radial gravity (h² falloff).

There's more under the hood:
- **Planet:** procedural, with continents, biomes and value-noise relief.
- **Roads:** great-circle roads with bridges (max-plus dilation for the ramps).
- **Road signs:** their destinations come from Dijkstra on the road graph; one texture atlas means 2 draw calls for 30 signs.
- **Minimap:** an azimuthal equidistant projection.
- **Quality:** three levels with automatic quality.

The technical notes (in Portuguese) are in [`docs/notas/`](docs/notas/).

## Tests
```bash
npm test          # unit tests (node:test, no browser): geometry, world, roads, signs, car, quality
npm run test:e2e  # build + end-to-end run in the system Chrome/Edge + benchmark (GPU and SwiftShader)
```
The e2e test writes `docs/perf/e2e-report.json`. Diagnostic URL parameters: `?q=alta|baixa|minima`, `?off=lights,fur,water,props`, `?shells=N`, `?portal=hold`, `?cam=…`, `?at=lat,lon,heading`, `?autostart=1`, `?lang=en|pt`, `?touch=1`.

## Structure
```
apps/web   Vite + Three.js: all the graphics (planet, car, camera, HUD), i18n.js (EN/PT)
apps/api   minimal Express: serves /api/zones and the production build
content/   zones.json (projects) and about.json (profile): single source, English + "pt" overrides
docs/      PROCESS.md (dev diary), technical notes, screenshots, CREDITS.md (in Portuguese)
```

## Credits
Three.js, Vite and Express (all MIT); Playwright for the end-to-end tests (Apache-2.0). Everything else is procedural and written for this project. Third-party tools and AI assistance (Claude) are declared in [`docs/CREDITS.md`](docs/CREDITS.md).

---
<sub>PT: portefólio 3D em tempo real feito para a unidade de Computação Gráfica (Universidade Aberta, e-fólio B). O site abre em inglês; carrega em `L` ou usa `?lang=pt` para português. O diário de desenvolvimento, as notas técnicas e os créditos estão em português em `docs/`.</sub>
