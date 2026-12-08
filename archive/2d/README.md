# Starlock — original 2D version (archived)

The first version of Starlock: each wall of a room was a single painted image with
sprites and click areas on top. It was replaced by the 3D game at the repository root
in December 2026.

It still runs: open `archive/2d/` on the site (or locally, served from the repository
root). It shares the game data, puzzle controllers, audio, item icons and
close-ups with the 3D game, so changes to `js/scenes.js` and the controllers show up
in both — and the two use the same save.

What's only here:

- `js/engine.js` — the 2D engine (draws a wall image, sprites and hotspots).
- `js/paths.js` — points the scene data at the paintings in this folder.
- `js/ui.js` — the menu as it was (clicking an item in the menu equips it).
- `js/scilab_storage_panel.js` — an unused science-lab close-up controller.
- `Images/` — the room paintings, sprite overlays and the original start screen.
  The 3D texture tools still read some of these (the lab furniture overlays and the
  old plates used for colour matching).
