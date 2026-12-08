/* Starlock — the start screen's view through the porthole: a field of small stars
   drifting from right to left. Each star has its own depth (nearer = faster, a
   little larger and brighter), brightness, faint colour and a slow twinkle.
   Runs only while the start screen is showing. */
(() => {
  const canvas = document.getElementById("starfield");
  const screen = document.getElementById("start-screen");
  if (!canvas || !screen) return;
  const ctx = canvas.getContext("2d");
  const W = 1920, H = 1080;            // stage pixels (the stage is scaled to the window)
  let q = 1;                           // canvas pixels per stage pixel

  // star colours: mostly white, some blue-white, a few warm, the odd red
  const HUES = [[0, 0, 0.62], [212, 55, 0.2], [42, 60, 0.13], [14, 70, 0.05]];
  function colour() {
    let r = Math.random();
    for (const [h, s, p] of HUES) { if ((r -= p) <= 0) return [h, s]; }
    return [0, 0];
  }
  function star(x) {
    const z = Math.pow(Math.random(), 2.2);                 // most stars far away
    const [h, s] = colour();
    return {
      x: x ?? Math.random() * W, y: Math.random() * H, z,
      speed: 4 + z * 46 + Math.random() * 4,                // px per second
      r: 0.35 + z * 1.15 + Math.random() * 0.25,            // radius in stage px
      a: 0.25 + Math.random() * 0.55 + z * 0.3,             // brightness
      h, s, tw: 0.3 + Math.random() * 1.6, ph: Math.random() * Math.PI * 2,
    };
  }
  const stars = Array.from({ length: 1100 }, () => star());

  function fit() {
    const scale = Math.min(innerWidth / W, innerHeight / H);
    q = Math.min(2, Math.max(0.5, scale * (window.devicePixelRatio || 1)));
    canvas.width = Math.round(W * q); canvas.height = Math.round(H * q);
  }
  addEventListener("resize", fit); fit();

  let last = performance.now();
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (!screen.classList.contains("active")) return;
    ctx.setTransform(q, 0, 0, q, 0, 0);
    ctx.fillStyle = "#010205";
    ctx.fillRect(0, 0, W, H);
    const t = now / 1000;
    for (let i = 0; i < stars.length; i++) {
      const st = stars[i];
      st.x -= st.speed * dt;
      if (st.x < -4) { stars[i] = star(W + 4); continue; }
      const a = Math.min(1, st.a * (0.8 + 0.2 * Math.sin(t * st.tw + st.ph)));
      ctx.fillStyle = `hsla(${st.h}, ${st.s}%, ${st.s ? 82 : 96}%, ${a})`;
      if (st.r < 0.9) ctx.fillRect(st.x - st.r, st.y - st.r, st.r * 2, st.r * 2);
      else { ctx.beginPath(); ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2); ctx.fill(); }
      if (st.z > 0.75) {                                      // a soft glow on the nearest
        ctx.fillStyle = `hsla(${st.h}, ${st.s}%, 85%, ${a * 0.12})`;
        ctx.beginPath(); ctx.arc(st.x, st.y, st.r * 3.2, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  requestAnimationFrame(frame);
})();
