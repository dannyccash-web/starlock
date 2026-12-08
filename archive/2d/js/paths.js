/* Archived 2D version: its room paintings and sprites were moved to
   archive/2d/Images when the 3D game became the official one. Point the scene
   data at them (item icons and close-ups are still shared from Images/). */
(() => {
  const SHARED = /^Images\/(items|closeups)\/|^Images\/starlock_logo/;
  const fix = (p) => (typeof p === "string" && p.startsWith("Images/") && !SHARED.test(p) ? "archive/2d/" + p : p);
  for (const room of Object.values(STARLOCK_DATA.ROOMS)) {
    for (const w of room.walls) {
      w.plate = fix(w.plate);
      (w.sprites || []).forEach((s) => { s.image = fix(s.image); });
      (w.overlays || []).forEach((o) => { if (o.image) o.image = fix(o.image); });
    }
  }
})();
