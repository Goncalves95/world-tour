# Fernando OS · World Tour

<p align="center">
  <a href="https://www.iamfernando.dev/"><img src="docs/screenshots/2026-12-08-v3.6-entrada-ingles.png" alt="World Tour start screen: a low-poly night planet next to the intro text" width="100%"></a>
</p>

<p align="center">
  <b>My portfolio as a real-time 3D world.</b><br>
  <a href="https://www.iamfernando.dev/">Play it live → iamfernando.dev</a> · <a href="#run-it">Run it</a> · <a href="#controls">Controls</a> · <a href="#technical-highlights">Technical highlights</a>
</p>

A small low-poly night planet you drive around in a red muscle car, with Sky (my husky) running alongside. Each landmark is a project. Drive up to it, press **Enter** and its card opens: what it is, my role, the stack, and links to the live site and the code.

Built from scratch with Three.js, WebGL2 and custom GLSL shaders. Everything is procedural: there are no 3D models, textures or audio files. It started as my project for the Computer Graphics course (Universidade Aberta, 2026) and is now my official portfolio.

**English by default.** Press `L`, use the EN/PT button or add `?lang=pt` for Portuguese. My previous classic portfolio is one click away with the "Classic" button on the start screen.

## Screenshots

<table>
  <tr>
    <td width="33%"><img src="docs/screenshots/2026-12-08-v3.8-sky-escala.png" alt="Sky the husky next to the car, with road signs"><br><sub><b>Sky and the car.</b> Fur is shell texturing; the signs show the next destinations.</sub></td>
    <td width="33%"><img src="docs/screenshots/2026-12-08-v3.6-cartao-ingles.png" alt="Project card for Elite InsurTech"><br><sub><b>Project card</b> (Enter at a landmark): role, stack and links.</sub></td>
    <td width="33%"><img src="docs/screenshots/2026-12-08-v4.1-volta-unica-orbita.png" alt="Free orbit view of the whole planet with minimap and next stop"><br><sub><b>Free orbit</b> (O): the whole planet, with minimap and GPS to the next stop.</sub></td>
  </tr>
  <tr>
    <td width="33%"><img src="docs/screenshots/2026-12-03-v1.0-portal.png" alt="Teleport portal on the horizon"><br><sub><b>Teleport portal</b> (keys 1–8): swirl shader plus a lens warp of the horizon. <i>(UI in Portuguese)</i></sub></td>
    <td width="33%"><img src="docs/screenshots/2026-12-03-v2.4-passaporte.png" alt="Passport with stamps from visited destinations"><br><sub><b>Passport</b> (P): one stamp per visited project. <i>(UI in Portuguese)</i></sub></td>
    <td width="33%"><img src="docs/screenshots/2026-12-03-v2.7-cozinha-16x9.png" alt="Chef's Kitchen landmark with the tech stack as a recipe"><br><sub><b>Chef's Kitchen:</b> my stack as a recipe (I was a chef before coding). <i>(UI in Portuguese)</i></sub></td>
  </tr>
</table>

More screenshots, one set per version, are in [`docs/screenshots/`](docs/screenshots/) and in the dev diary [`docs/PROCESS.md`](docs/PROCESS.md).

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

Where to find each one and what makes it distinct: [`docs/DESTAQUES.md`](docs/DESTAQUES.md) (in Portuguese).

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
