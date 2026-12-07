# Starlock — 3D prototype

A real-time 3D version of room 01 (Cryo Sleep Bay), built with
[three.js](https://threejs.org) and loaded from a CDN, so there's still **no build
step** and it runs on GitHub Pages like the 2D game.

## Play

- Online (after push): `https://dannyccash-web.github.io/starlock/3d/`
- Locally: from the repo root run `python3 -m http.server 8080`, then open
  `http://localhost:8080/3d/` (opening the file directly won't work — browsers
  block ES modules from `file://`).

**Controls:** ← → turn · ↑ ↓ walk · move the mouse to see labels · click to interact
· Esc closes a close-up.

## What's here

```
3d/
  index.html          HUD, styles, import map for three.js
  js/main.js          renderer, lighting, arrow-key movement + collision, hover/click
  js/cryo_room.js     the Cryo Sleep Bay: four walls, props, hotspots, collision
  js/parts.js         reusable modelled parts (wall bays, doors, lockers, pods, chests, suit)
  js/materials.js     PBR materials + textures drawn in code
  textures/           CC0 photo textures (see textures/CREDITS.md)
  textures/art/       surfaces cut from the original 2D wall plates (+ _n normal maps)
  tools/extract_art.py  crops, evens out lighting and builds normal maps for textures/art
```

## Original art as textures

Wall 2 (Science Lab door) uses the game's own painting, `Images/Cryo Room 2.png`,
on its door, wall panels and keycard reader. `tools/extract_art.py` crops each flat
surface, evens out the light pools painted into the art (so the 3D lights don't
double them), and generates a normal map so painted grooves and bolts catch the
light. The modelled pieces are sized from the painting, and every part of an object
shares one planar UV mapping so the image lines up across frame, recess and slab.
The left wall panel is the right one mirrored, because the painted left panel already
contains the coat rack and jacket that are modelled in 3D.

To add another surface: measure its pixel box in the plate, add it to `REGIONS` in
the script, run `python3 tools/extract_art.py "../Images/<plate>.png" textures/art`
(needs `pip install opencv-python numpy`), then use `artMaterial('<name>')` on a part.

Units are metres: the room is 4.877 × 4.877 m (16 × 16 ft) with a 2.438 m (8 ft)
ceiling; eye height is 1.62 m. Wall numbering matches `js/scenes.js`
(0 terminal, 1 Science Lab door, 2 pods, 3 Shuttle Bay door).

Hotspot labels and messages are copied from `js/scenes.js`. Not yet connected:
inventory, flags/state changes, the interactive terminal and combo-lock
controllers (the close-up images show instead), audio, saving.

Testing helpers: `?wall=1..4` starts facing that wall; `&back=0.9` steps back
from centre. `window.__starlock` exposes the scene in the console.
