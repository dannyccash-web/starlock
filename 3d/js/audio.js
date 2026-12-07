// Starlock 3D — audio. Same files, cues and saved volume settings as the
// 2D game's js/audio.js (localStorage keys are shared, so the player's
// soundtrack/effects levels carry over between the two versions).
const BASE = '../audio/';
const SOUNDTRACK_KEY = 'starlock_volume_soundtrack';
const EFFECTS_KEY = 'starlock_volume_effects';

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
function readVol(key, fallback) {
  try {
    const n = parseFloat(localStorage.getItem(key));
    return Number.isFinite(n) ? clamp(n, 0, 1) : fallback;
  } catch { return fallback; }
}
function save(key, v) { try { localStorage.setItem(key, String(v)); } catch { /* storage unavailable */ } }

const state = {
  music: readVol(SOUNDTRACK_KEY, 0.45),
  effects: readVol(EFFECTS_KEY, 0.7),
  started: false,
  typing: 0,
};

function make(file, loop = false) {
  const a = new window.Audio(BASE + encodeURIComponent(file));
  a.loop = loop; a.preload = 'auto';
  return a;
}
const soundtrack = make('Space Soundtrack.mp3', true);
const typewriter = make('mixkit-data-input-on-typewriter-1378.mp3', true);
const sfx = {
  doorOpen: make('universfield-opening-metal-door-199581.mp3'),
  keycardSwipe: make('driken5482-swipe-236674.mp3'),
  cabinetDoor: make('soundreality-door-opening-2-455061.mp3'),
  drawerOpen: make('dragon-studio-opening-door-sfx-454240.mp3'),   // same clip the 2D game uses for drawers
};
soundtrack.volume = state.music;

function quietPlay(a) { const p = a.play(); if (p && p.catch) p.catch(() => {}); return p; }

export function startSoundtrack() {
  if (state.started) return;
  soundtrack.volume = state.music;
  const p = soundtrack.play();
  if (p && p.then) p.then(() => { state.started = true; }).catch(() => {});
  else state.started = true;
}
// Browsers block audio until the first click or key press, so start the music then.
for (const ev of ['pointerdown', 'keydown']) document.addEventListener(ev, startSoundtrack, { capture: true });

export function play(name) {
  const a = sfx[name]; if (!a) return;
  a.volume = state.effects;
  try { a.currentTime = 0; } catch { /* not loaded yet */ }
  quietPlay(a);
}

let stopTimer = null;
export function typewriterStart() {
  state.typing++;
  clearTimeout(stopTimer); stopTimer = null;
  typewriter.volume = state.effects;
  if (typewriter.paused) { try { typewriter.currentTime = 0; } catch { /* */ } quietPlay(typewriter); }
}
export function typewriterStop() {
  state.typing = Math.max(0, state.typing - 1);
  if (state.typing === 0) {
    clearTimeout(stopTimer);
    stopTimer = setTimeout(() => { if (state.typing === 0) { typewriter.pause(); try { typewriter.currentTime = 0; } catch { /* */ } } }, 60);
  }
}

export function setMusic(v) { state.music = clamp(+v || 0, 0, 1); soundtrack.volume = state.music; save(SOUNDTRACK_KEY, state.music); }
export function setEffects(v) { state.effects = clamp(+v || 0, 0, 1); typewriter.volume = state.effects; save(EFFECTS_KEY, state.effects); }
export const getMusic = () => state.music;
export const getEffects = () => state.effects;
