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
```

Units are metres: the room is 4.877 × 4.877 m (16 × 16 ft) with a 2.438 m (8 ft)
ceiling; eye height is 1.62 m. Wall numbering matches `js/scenes.js`
(0 terminal, 1 Science Lab door, 2 pods, 3 Shuttle Bay door).

Hotspot labels and messages are copied from `js/scenes.js`. Not yet connected:
inventory, flags/state changes, the interactive terminal and combo-lock
controllers (the close-up images show instead), audio, saving.

Testing helpers: `?wall=1..4` starts facing that wall; `&back=0.9` steps back
from centre. `window.__starlock` exposes the scene in the console.
