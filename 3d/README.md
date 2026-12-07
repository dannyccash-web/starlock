# Starlock — 3D prototype

A real-time 3D version of room 01 (Cryo Sleep Bay), built with
[three.js](https://threejs.org) and loaded from a CDN, so there's still **no build
step** and it runs on GitHub Pages like the 2D game.

## Play

- Online: `https://dannyccash-web.github.io/starlock/3d/`
- Locally: from the repo root run `python3 -m http.server 8080`, then open
  `http://localhost:8080/3d/` (opening the file directly won't work — browsers
  block ES modules from `file://`).

**Controls:** ← → turn · ↑ ↓ walk · move the mouse to see labels · click to interact
· Esc closes a close-up · ♪ (top right) sets music / effects volume.

Clicking the **cryo control terminal** zooms the camera in until the screen fills the
view and mounts the 2D game's own interactive terminal (`../js/cryo_terminal.js`,
pod list → pod detail → OPEN POD) right on the 3D screen. Esc, ↓ or the ❯ button
steps back. The page loads that script unchanged (a two-line shim collects its
controller) and pulls the terminal's styles out of `../css/style.css`, so edits to the
2D terminal show up here automatically. Eye height is 1.45 m.

## What's here

```
3d/
  index.html            HUD, styles, import map for three.js
  js/main.js            renderer, lighting, arrow-key movement + collision, hover/click, sound panel
  js/cryo_room.js       the Cryo Sleep Bay: walls, lockers, pods, chests, floor, ceiling, hotspots
  js/art.js             building blocks that map the original art onto 3D parts
  js/audio.js           soundtrack + sound effects (same files and saved volumes as the 2D game)
  js/materials.js       light strips, LEDs, ceiling-beam steel
  textures/art/         textures generated from the game's own images (+ _n normal maps)
  tools/extract_art.py  builds textures/art from ../Images
```

Units are metres: the room is 4.877 × 4.877 m (16 × 16 ft) with a 2.438 m (8 ft)
ceiling; eye height is 1.62 m. Wall numbering matches `js/scenes.js`
(0 terminal, 1 Science Lab door, 2 pods, 3 Shuttle Bay door).

## The original art as textures

Everything in the room is textured with the 2D game's own images:

- **Walls** — each `Images/Cryo_Room_N.jpg` (the 3840 × 2160 moody versions; the
  script falls back to the original `Cryo Room N.png`) is painted straight-on with the same
  layout, so the whole painting (ceiling line to floor line) is mapped onto its 3D
  wall with one scale, and every wall-mounted part — pilasters, panels, doors, pipes,
  plinth, crown, light fixtures, card reader — is placed where it appears in the
  painting, so it shows its own painted pixels. Sides of parts use a metal tile cut
  from the same art.
- **Objects** — lockers, pods, chests, terminal and wiring box each get their own
  crop, mapped on from the front. The terminal uses the high-resolution close-up.
  The spacesuit, helmet and foil jacket are cut out of the art and stand in the
  scene. The suits are given real volume: a rounded depth profile is computed from
  each silhouette (`*_depth.png`) and built into a closed relief mesh. Pod 4 has a
  clear glass door with the suit (helmet on) standing inside. Art that only exists in
  the older, brighter style (pods, chests, terminal close-up) is colour-graded to match
  the new plates using the pixel-aligned old/new walls.
- **Floor and ceiling** — straightened out of the perspective at the bottom/top of
  the paintings, using the painter's camera position worked out from the floor tile
  seams (3.5 m from the wall, 1.045 m high, horizon at y = 576).
- Light pools painted into the art are evened out so the 3D lights don't double
  them, and normal maps are generated so painted grooves and bolts catch the light.

To rebuild after changing the art: `pip install opencv-python numpy`, then from
`3d/` run `python3 tools/extract_art.py ../Images textures/art`.

## Sound

`js/audio.js` plays the files in `../audio/`, the same way the 2D game does: the
soundtrack loops (starting on the first click or key press, as browsers require),
the typewriter clicks while a message types out, and the drawer sound plays when a
footlocker opens. Volume levels are saved under the same keys as the 2D game.

## Not yet connected

Inventory, items and flags, door unlocking, the interactive terminal and combo-lock
puzzles (their close-up images show instead), and saving.

Testing helpers: `?wall=1..4` starts facing that wall; `&back=0.9` steps back from
centre. `window.__starlock` exposes the scene in the console.
