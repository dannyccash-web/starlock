# Starlock

A point-and-click escape room in real-time 3D, set on a damaged spaceship. You wake
from cryo sleep and have to work out what happened to the rest of the crew (the
story and puzzle design are in `spaceship_escape_room_game_rundown.txt`).

Rooms: the Cryo Sleep Bay and the Science Lab (with their puzzles), plus the rest of the
ship, built and skinned but without puzzles yet: the Bridge, the Shuttle Bay, the port and
starboard crew-quarters passages with Cabins 1–4, and Engineering. For now every door is
unlocked. Built with [three.js](https://threejs.org) loaded from a CDN, so there's **no build
step** and it runs on GitHub Pages.

## Play

- Online: `https://dannyccash-web.github.io/starlock/` (the old `/3d/` address forwards here)
- Locally: from the repo root run `python3 -m http.server 8080`, then open
  `http://localhost:8080/` (opening the file directly won't work — browsers
  block ES modules from `file://`).

**Controls:** ← → turn · ↑ ↓ walk · click anything to step in and look closer ·
right-click, click away, Esc or any arrow key steps back · ☰ opens the menu (Inventory,
Controls, Settings) · D shows the click areas (debug). Hold an item by clicking it in the bar at
the bottom of the screen; clicking an item in the menu's Inventory tab shows it large
beside the menu with its description.

Clicking an object zooms the camera onto it before it reacts: footlockers open in
front of you and are hollow, so you see what's inside and click it to take it, pod 4 swings its glass door round, the lab cabinet's doors open, and so on.
Clicking a **screen** (cryo terminal, card-upgrade terminal, specimen monitor, mission
log monitor, backlit display) fills the view with the 3D screen and lays the game's
own interactive UI exactly over it. The combination lock and the workbench fade in
their close-up art over the zoomed view.

**Doors** all work the same way. Every doorway is the cryo/lab doorway: the same size, with
angled top corners, the same raised frame and a lining through the wall, cut identically in the
two walls it joins. One door slides sideways into the wall between them; each face shows that
room's own painted door, so the label painted on it names the room beyond. A door slides open
as you walk up to it (or when you click it) and closes once you've moved on.

## How it's put together

The game rules live in plain scripts shared with the original 2D version:
`js/scenes.js` (rooms, hotspots, items, close-ups), `js/audio.js`, `js/typewriter.js`,
`js/inventory.js`, the close-up controllers (`js/cryo_*.js`, `js/scilab_*.js`),
`js/save.js`, `js/ui.js` (menu, item close-ups) and `js/main.js` (start screen). `js/engine3d.js` runs
them with the same API the 2D engine had and hands drawing to the 3D view in
`js/3d/`. Puzzle logic, text and items are edited in one place.

Every hotspot in `js/scenes.js` gets an invisible click volume in 3D, placed from its
painted rectangle (`CRYO_HS` / `LAB_HS` in `js/3d/cryo.js` / `js/3d/lab.js` say how deep
each one is, or give an explicit box). Hotspots that share a rectangle share a volume
and the first one whose `showIf`/`hideIf` passes is used.

The original 2D version is archived in `archive/2d/` (still playable there, same save).

## Files

```
index.html               start screen + game screen + script order
css/style.css            HUD, menu, start screen and close-up styles
css/game3d.css           3D-specific styles (hover label, zoom/close-up modes, item panel)
js/                      game data, engine (engine3d.js), controllers, inventory, save, menus
js/starfield.js          the drifting stars behind the start-screen porthole
js/3d/main.js            renderer, movement + collision, picking, zoom-ins, doors, room tracking
js/3d/world.js           all rooms, the doors between them, click volumes, walkable areas
js/3d/ship.js            builder for the rest of the ship: painted walls, reliefs, door slabs, props
js/3d/ship_rooms.js      Bridge, Shuttle Bay, passages, Cabins 1-4, Engineering (layout, props)
js/3d/cryo.js            Cryo Sleep Bay: lockers, pods, footlockers, terminal
js/3d/lab.js             Science Lab: workbench, rack, display, coat stand, terminals, desk, cabinet
js/3d/kit.js             shared room parts: painted walls, panels, door frames, sliding slab, floor
js/3d/art.js             helpers that map the art onto 3D parts
js/3d/materials.js       light strips, LEDs, glass, ceiling-beam steel
textures/art/            room textures generated from the art (+ _n normal maps)
textures/ship/           wall textures for the rest of the ship (tools/extract_ship.py)
textures/ui/             start-screen frame, combination-lock close-up
fonts/                   Lekton, the game's typeface (SIL Open Font License)
tools/                   the scripts that build textures/ (extract_art.py, extract_lab.py, extract_ship.py, artlib.py)
Images/                  source art, item icons and close-ups
audio/                   soundtrack and sound effects
archive/2d/              the original 2D version
```

Units are metres: the ship runs along x (bow +x, port −z). Engineering, the two 10 × 40 ft
passages (12 × 12 ft cabins outboard), the Shuttle Bay, Cryo, the Lab and the Bridge sit in a
line; the Bridge's front corners are cut at 45°. Each 20 ft room is 6.096 × 6.096 m (20 × 20 ft) with a 2.438 m (8 ft)
ceiling; eye height is 1.45 m. The paintings show 16 ft of wall; their textures are
widened to 20 ft with a narrow panel and a new corner column at each end, and the
furniture stays where it's painted. The lab sits beyond cryo wall 2 with a 0.3 m wall
between them. Wall numbering matches `js/scenes.js`.

## The original art as textures

- **Walls** — `Images/Cryo_Room_N.jpg` and `Images/Science_Lab_N.jpg` (3840 × 2160) are
  painted straight-on with the same layout, so each painting is mapped onto its wall
  with one scale and every wall-mounted part (pilasters, panels, door frames, pipes,
  light fixtures, card readers) sits where it is painted and shows its own pixels.
- **Furniture** — lockers, pods, chests, benches, cabinets, desk, rack and stands use
  crops of the art, mapped on from the front. Lab furniture only exists in the original
  overlay PNGs, which are colour-graded to match the new plates (a per-channel curve
  fitted from the pixel-aligned old/new walls). Pieces standing out from the wall are
  sized with the painter's own perspective (camera 3.5 m from the wall, horizon at
  y = 576), so a bench 0.57 m out keeps its painted size.
- **Screens** use the high-resolution close-up art, with the close-up's proportions, so
  the close-up UI lines up on them.
- **Figures** (the EVA suits, the lab coat) are cut out and given real volume from a
  rounded depth profile of their silhouette (`*_depth.png`).
- **Floor:** `Images/floor.jpg` covers each whole floor. **Ceiling:** straightened out of
  the perspective strip at the top of the paintings.
- **Footlockers** use the remastered `Cryo Room N 00X closed/open.jpg` art: lid band and
  shut front from the closed picture; front, foam lid lining and inside walls from the
  open one. **Screens** and the combination-lock close-up use the remastered close-ups
  (`Cryo Room 1 Terminal Closeup.jpg`, `Science Lab 2/3/4 Terminal.jpg`,
  `Cryo Room 4 Chest Closeup.jpg`).

Rebuild the textures after changing the art (needs `pip install opencv-python numpy`),
from the repository root:

```
python3 tools/extract_art.py Images textures/art
python3 tools/extract_lab.py Images textures
python3 tools/extract_ship.py <unzipped Starlock_Room_Walls_Masters> textures/ship
```

### The rest of the ship

The Bridge, Shuttle Bay, passages, cabins and Engineering come from
`Images/Starlock_Room_Walls_Masters.zip` (one straight-on painting per wall; the zip stays out
of git). `tools/extract_ship.py` makes one texture per wall from the whole painting, widening
the 16 ft paintings of 20 ft walls with a plain panel at each end, and cuts the Bridge's black
windows out (`_mask.png`) so the stars show through. In `js/3d/ship_rooms.js` every wall,
doorway and prop is written in the painting's own pixels: consoles, benches, beds, shelves,
pipes and hatches are reliefs of the painting (each point keeps the height of the painted row
it shows and only gains depth), so seen from the front they line up exactly with the art.
Chairs, crates, the shuttle cradle and the tool cart are modelled. A room's textures load when
you're in it or next to it and are released when you're two doors away.

## Performance notes

Lights over each bay cast real shadows, but only in the room you're in, and only as
many as the GPU has texture units for (many Macs allow 16 per material). Shadows are
re-rendered only while something moves. The only third-party texture is the CC0
brushed steel on the ceiling beams (see `textures/CREDITS.md`).
