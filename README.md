# 3d-home-visualizer

# SpacePlanner

Free, browser-based 2D/3D floor plan and interior design tool, built with React, Vite and
TypeScript. **No backend and no accounts:** projects are saved in the browser's IndexedDB.

> **Status: Phase 3 (furniture and 3D) plus extras.** Draw walls, doors and windows on several
> floors inside a set home size; furnish rooms from a 30-item library (plus stairs); choose wall,
> floor and furniture materials; view and walk through the plan in 3D (day or night); build a
> plan from a floor plan image (read in the browser, or by Claude with your own API key); get a
> cost estimate; export the plan as PNG or a true-scale PDF and the 3D view as PNG up to 4K.
> Sharing, the gallery and templates come in Phase 4.

## Requirements

- **Node.js 24 LTS** (minimum 22.22; React Router 8 and Vitest 5 need it). With nvm: `nvm use`
- npm 10+

Nothing else: no environment variables, database or cloud account.

## Getting started

```bash
nvm use        # picks up .nvmrc (24.13.0)
npm install
npm run dev    # http://localhost:5173
```

## Scripts

| Script                    | What it does                                      |
| ------------------------- | ------------------------------------------------- |
| `npm run dev`             | Vite dev server with HMR                          |
| `npm run build`           | Type-check (`tsc -b`) and build to `dist/`        |
| `npm run preview`         | Serve the production build locally                |
| `npm run typecheck`       | TypeScript only                                   |
| `npm run lint`            | ESLint (type-aware, zero warnings allowed)        |
| `npm run format`          | Prettier (with Tailwind class sorting)            |
| `npm test`                | Vitest in watch mode                              |
| `npm run test:run`        | Vitest once                                       |
| `npm run check`           | typecheck + lint + format check + tests (CI gate) |
| `npm run generate:models` | Rebuild `public/models/*.glb` from the catalog    |

## How data is stored

- Everything lives in IndexedDB database `spaceplanner`, object store `projects` (one record per
  project, indexed by `updatedAt`). See `src/lib/storage/db.ts`.
- Data stays in **this browser profile only**. It is not synced between browsers or devices,
  and clearing the browser's site data deletes it. Inspect it in DevTools → Application →
  IndexedDB.
- On the first project, the app asks the browser for persistent storage so data isn't evicted
  under disk pressure (Chrome decides silently; Firefox may ask once).
- Open tabs stay in sync: writes broadcast a change event (`BroadcastChannel`) and every
  dashboard reloads its list.
- With no server to enforce rules, `src/lib/projects/repository.ts` validates every write
  against the schema in `src/lib/projects/schema.ts`, and every record read back is validated
  too (malformed records are skipped, not crashed on).
- Schema changes: bump `DB_VERSION` in `src/lib/storage/db.ts` and add a migration step in
  `upgrade`. Fields added later get schema defaults when older records are read (door
  `hinge`/`side`, the home size `boundary`, the tracing image `underlay`, prices `costs`), and
  plans saved before multi-floor support (one floor's walls etc. at the top level) become a
  single "Ground floor" as they're read, so none of these needed a database migration.
- A project is `{ unit, boundary, floors: [...], costs }`; each floor has its own walls, rooms,
  doors, windows, furniture and tracing image. The home size and unit are shared by all floors.
- An imported floor plan image is stored inside its project record as a compressed data URL
  (at most 2000 px, WebP or JPEG; capped at 6 MB).
- An Anthropic API key entered for reading plans with Claude is kept only in this browser:
  for the tab (sessionStorage) or, if "Remember on this device" is ticked, in localStorage. It's
  sent only to `api.anthropic.com`, and never saved with projects.

## The 2D editor

| Tool       | Key | How it works                                                                                                    |
| ---------- | --- | --------------------------------------------------------------------------------------------------------------- |
| Select     | V   | Click, Shift+click, or drag a box. Drag walls, endpoint handles, doors, windows.                                |
| Draw wall  | W   | Click to start, click for each corner, click the start to close, double-click/Esc to finish. Shift = 15° steps. |
| Door       | D   | Click a wall; the door snaps onto it. Drag it along or onto another wall later.                                 |
| Window     | N   | Same as doors.                                                                                                  |
| Room label | R   | Click inside a closed room to name it (or double-click a room with Select).                                     |
| Measure    | M   | Click two points.                                                                                               |

Other shortcuts: Ctrl+Z / Ctrl+Y (or Ctrl+Shift+Z) undo/redo, Delete, Ctrl+D duplicate,
Ctrl+A select all, arrow keys nudge (Shift = ×10), Q / E rotate the selection 90° (Shift = 15°),
F flips a door to open the other way and Shift+F moves its hinge, Space+drag or middle-drag to
pan, scroll to zoom, `0` fits the plan, `+`/`-` zoom.

### Home size

When an empty project opens, the editor asks for the home's outer size (width × depth). It's
shown on the plan as a dashed outline with its dimensions, and the area outside is shaded:

- Wall points stay inside it (clicks outside land on the edge) and snap to its corners and
  edges; moved, rotated, resized or added walls and furniture can't leave it (moves slide
  along the edge; anything else is refused with a short explanation).
- Change or remove it under **Home size** in the properties panel (with nothing selected). A
  size smaller than what's already drawn is refused. You can skip it and draw anywhere.

### Floors

The floor switcher (next to the project name) lists the floors, top floor first. **Add floor on
top** starts an empty floor; **Copy this floor on top** copies the walls, doors, windows and room
names (not furniture). Floors can be renamed and deleted (with undo). Page Up / Page Down move
between floors.

- In 2D the floor below is shown faintly, and its walls are snap targets, so upper walls line up.
- In 3D floors are stacked; each storey is as tall as its tallest wall. Floors above the one
  being edited are hidden so it can be seen; **Show floors above** in the 3D toolbar shows the
  whole building. Clicking something on another floor switches to it. The walkthrough is on the
  active floor.
- Undo and redo return to the floor where the change was made.
- PDF export can include every floor, one page each, at the same scale and position.
- The library has a **Straight staircase** (Stairs), one storey tall.

### Cost estimate

**Cost** (toolbar) or **Cost estimate** in the properties panel prices the plan:

- Walls by built area (doors and windows taken out), wall finishes on both sides by material
  (paint when none is set), flooring by room area and material, doors by type, windows by area,
  and each piece of furniture. Prices are per m² or per item.
- The default prices are rough examples in US dollars. Change any unit price, the currency and
  the contingency (10% by default); custom prices are saved with the project (undoable), and
  **Reset prices** brings back the defaults. The currency changes the label only, not the
  numbers.
- All floors or just the active one; **Download CSV** for a spreadsheet.

### Importing a floor plan image

**Import** (toolbar, or from the home size dialog) reads a floor plan picture (PNG, JPG, WebP).
By default it's read in the browser and nothing is uploaded anywhere:

1. Walls, doors and windows are detected and drawn over the image for review.
2. Enter the real outer size written on the plan (the depth is estimated from the width).
3. **Create plan** replaces the plan with the detected walls (thickness included), doors (width,
   hinge side and swing direction) and windows, sets the home size, and keeps the image under
   the plan for checking (fade, hide or remove it in the properties panel). Rooms are found
   automatically; name them with the Room tool. It's one undo step.
4. Or choose **Trace it myself** to add only the image, scaled to that size, and draw over it.

Detection works on plans whose walls are solid dark bands running horizontally and vertically
(the usual architectural style); windows are recognised by lines drawn across a wall gap and
doors by their swing arc. Coloured dimension lines, text, logos and north arrows are ignored.
In-browser detection can't read text (room names, written dimensions), angled or curved walls,
walls drawn only as outlines, PDFs, or photos taken at an angle; anything missed can be fixed by
hand over the image.

#### Reading the plan with Claude

Choose **Read the walls with → Claude** to have Claude (Anthropic's model, through its vision
input) read the image instead. It also reads room names and the dimensions written on the plan,
handles photos and hand-drawn plans, and fills in the size. You need your own Anthropic API key;
the image is sent from the browser straight to the Anthropic API with it (there's no server in
between) and the request uses your API credits.

- Model `claude-opus-5-5` with adaptive thinking (effort `high`), structured output (a JSON
  schema of walls, doors, windows, rooms and the outline), streamed so progress shows and it
  can be stopped. Server-side refusal fallback (`fallbacks: "default"`) is on: if the model
  declines for policy reasons, the API retries on its default fallback model.
- The answer is checked and cleaned up before use: nearly straight walls are squared up, nearly
  equal lines and corners merged, ends joined to the walls they nearly touch, doors and windows
  put on their nearest wall, everything rounded to 5 cm inside the home's size. It's then scaled
  to the size you confirm.
- Claude's room names are also applied when you create the plan from the in-browser reading.
- Errors (rejected key, rate limits, network problems, declined or unreadable answers) are
  explained in the dialog. The SDK and this code load only when Claude is used.

### Furniture

- **Library** (left sidebar): 30 items in 7 categories, with search (names, categories, tags).
  Drag an item onto the plan, or click it (or press Enter) to add it in the middle of the view.
- **On the plan**: drag to move (items snap flush against nearby walls; hold Alt to place
  freely), drag a corner to resize (Shift keeps proportions), drag the round handle to rotate
  (Shift = 15° steps). Width, depth, height and rotation can also be typed in.
- **Finish**: each item has a colour (presets or any colour) and an optional material (fabric,
  leather, oak, walnut, marble). Walls take a paint colour or a material (plaster, brick, stone,
  wood panels, tiles, concrete, marble, wallpaper); room floors take a colour and a material
  (oak, walnut, parquet, tiles, stone, marble, concrete, carpet).

Each catalog item is defined once in `src/features/editor/catalog/items.ts` as a list of simple
parts (boxes, cylinders, spheres). From that one definition come the **2D plan symbol**, the
**library icon** and the **3D model**. The GLB files in `public/models` are generated from it
with `npm run generate:models`. Any GLB with the same name can replace a generated one (for
example a CC0 model from Poly Haven or Kenney); the 3D view scales models to the catalog size,
recolours the material named `primary`, and falls back to the built-in model if a file fails
to load. Textures are drawn procedurally on a canvas at runtime, so there are no image files
to download.

### 3D view and walkthrough

- **3D** (toolbar): orbit with the mouse (drag to orbit, right-drag to pan, scroll to zoom),
  click any wall, floor, door, window or item to select and edit it in the properties panel.
  The scene is rebuilt live from the plan.
- **Walk**: first-person view starting in the largest room, facing its most open direction.
  Click _Start walking_ to capture the mouse, then W A S D or arrow keys to move and Shift to
  run; walls block you, door openings let you through. Where mouse capture isn't available,
  drag to look around.
- **Day / night**: sun with shadows and sky by day; moonlight, stars, ceiling lights in the
  largest rooms and lit floor lamps at night.
- three.js loads only when the 3D view is first opened (a separate ~280 kB gzipped chunk),
  and the orbit view renders only when something changes.

### Export and thumbnails

- **Export → Plan as PNG or PDF**: PNG at 100 or 200 px/m (the floor being edited); or a PDF on
  A4, A3 or Letter, drawn at the largest standard architectural scale that fits (1:20, 1:50,
  1:100, …) with a scale bar, so it can be measured when printed at 100%, with one page per
  floor if you like. Furniture and wall lengths are optional.
- **Export → 3D snapshot**: PNG at Full HD, QHD or 4K from the current 3D camera.
- **Thumbnails**: every save also stores a small image of the plan (WebP), shown on the
  dashboard.

How it fits together (`src/features/editor/`):

- **`store/`**: one Zustand store per open project holds the project (`document`, all floors),
  the active floor (`floorId`) and its plan (`data`, a view of that floor that every editing
  tool works on), selection, tool and viewport. Every plan change is one undo step; a drag is recorded as a single step
  (`beginGesture`/`endGesture`). After each change rooms are re-detected (keeping their names)
  and doors/windows are kept within their walls.
- **`utils/`**: pure, unit-tested geometry: units and length parsing (m / ft-in), snapping
  (endpoints → walls → grid, Shift for angles), wall joins and openings, hit-testing, and
  **room detection** (walls form a planar graph; crossings and T-junctions split walls; each
  closed face becomes a room whose interior area excludes half of each wall's thickness).
- **`canvas2d/`**: Konva layers drawn in meters (grid, rooms, walls with openings cut out,
  door/window symbols, overlay). Pointer handling is a small state machine with geometric
  hit-testing, so no Konva shape listens for events.
- **`hooks/useAutoSave`**: saves to IndexedDB 1 s after edits stop (at most every 30 s while
  editing), when the tab is hidden, and when leaving the editor; warns before closing with
  unsaved changes. Each save also refreshes the thumbnail.
- **`catalog/`**: the furniture catalog (parts-based item definitions, search, plan symbols)
  and the three.js model builder used by the GLB generator.
- **`materials/`**: wall, floor and furniture materials (procedural textures) and colour
  presets.
- **`view3d/`**: the react-three-fiber scene. Walls, floors and openings are merged into a few
  meshes per material (pure geometry builders in `view3d/geometry`, unit-tested); furniture
  GLBs are lazy-loaded and share geometry; walkthrough collisions are in `view3d/walk`.
- **`export/`**: a plain-canvas plan renderer (shared with thumbnails), page layout for
  true-scale printing, and a small PDF writer (one image per page, no PDF library).
- **`import/`**: floor plan image import. `detectFloorPlan` (pure, pixels in, pixels out)
  finds dark ink, estimates the typical wall thickness from long bands, removes thin strokes
  with a morphological opening, groups long horizontal/vertical runs into wall segments,
  joins them at crossings and finds gaps; windows are gaps with lines across them, doors are
  gaps with a matching quarter-circle swing (the best of a range of hinge positions and
  radii). `buildImportedPlan` scales the result to the real size, decides which gaps are
  doors, windows or open passages, merges wall pieces and rounds to 5 cm. Images are
  analysed at up to 1600 px (~130 ms) and stored, compressed, in the project.
- **`import/visionPlan` and `import/claudeVision`**: reading a plan with Claude: the prompt
  and JSON schema, checking and cleaning up the answer (pure, unit-tested), and the request via
  the official SDK (`@anthropic-ai/sdk`, lazy-loaded).
- **`costs/`**: the cost estimate (quantities from the plan, default prices, CSV), pure.
- **`utils/floors`**: storey heights and elevations, room geometry of inactive floors.
- **`utils/boundary`**: the home's outer size: placement, clamping and the check that every
  edit stays inside (run on each change; only changed walls and furniture are checked).

Performance (production build, headless Chrome without a GPU): with 220 walls, 100 doors, 100
windows and 100 furniture items (100 rooms), 2D panning and wall dragging (re-detecting every
room on each move) both run at ~59 fps. The 3D view of that plan takes ~320 WebGL draw calls
per frame; without a GPU it renders at only ~6 fps, so 3D frame rates have to be measured on
real hardware.

## Deploy

`npm run build` produces a static site in `dist/` that any static host can serve (Vercel,
Netlify, GitHub Pages, Cloudflare Pages, nginx). Configure the host to rewrite all paths to
`/index.html` (single-page app). Deployment config is part of Phase 5.

## Project structure

```
src/
  app/          routes, layouts, theme, error pages, App entry
  components/   ui/ (shadcn), brand/, feedback/, layout/
  features/
    dashboard/  pages/, components/ (grid, card, dialogs), hooks/
    editor/     store/, utils/ (geometry), canvas2d/ (Konva), view3d/ (three.js), catalog/,
                materials/, export/, import/ (floor plan images), panels/, hooks/, components/
    gallery/  landing/  sharing/
  hooks/        shared React hooks
  lib/
    projects/   schema (data model), factory helpers, repository (all persistence)
    storage/    IndexedDB connection, cross-tab change events, errors
  test/         Vitest setup, fixtures, synthetic floor plan images
  types/        data model types (inferred from lib/projects/schema)
public/models/   GLB furniture, generated from the catalog (npm run generate:models)
public/textures/ reserved for photo textures (current textures are procedural)
scripts/         generate-models.mjs
```

### Conventions

- Import with the `@/` alias (maps to `src/`).
- Use `paths` from `src/app/paths.ts` for every URL.
- A route sets its theme with `handle: { theme: 'light' | 'dark' }`. The landing page and
  dashboard are light; the editor and shared viewer are dark.
- Pages are lazy-loaded per route.
- All persistence goes through `src/lib/projects/repository.ts`; UI code never touches
  IndexedDB directly (so a sync backend could be added later behind the same functions).
- Strict TypeScript, no `any`. Pure logic gets unit tests next to it (`*.test.ts`).
