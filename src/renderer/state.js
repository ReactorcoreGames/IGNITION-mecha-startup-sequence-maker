// Shared mutable app state + core playback/schedule/emblem logic.
// Other UI modules import { S, ui, ... } from here; `ui` is a late-binding
// registry (panel/pickers register their functions into it) so modules never
// need to import each other — everything routes through this hub.

import { defaultConfig, makeTheme, makeEditorAccent, hexRgb, iconDisplayName } from './config.js';
import { buildSchedule } from './engine.js';
import { AudioEngine } from './audio.js';

export const $ = (id) => document.getElementById(id);

export const S = {
  cfg: defaultConfig(),
  sched: null,
  assets: { emblem: null },
  iconList: [],
  audioList: [],
  fontList: [],
  audio: new AudioEngine(),
  playing: false,
  tOffset: 0,
  perfStart: 0,
  exporting: false,
  exportCancelled: false,
  exportFormat: 'video',
  playGen: 0,
  audioRestartTimer: null,
};
S.sched = buildSchedule(S.cfg);

// cross-module function registry, filled in by panel.js / pickers.js
export const ui = {};

// ---------------------------------------------------------------- playback

const now = () => performance.now() / 1000;

export function currentT() {
  if (!S.playing) return S.tOffset;
  return S.tOffset + (now() - S.perfStart);
}

export function startAudio(offset) {
  if (!S.cfg.sound) return;
  const gen = ++S.playGen;
  S.audio.play(S.cfg, S.sched, offset).then(() => {
    if (gen !== S.playGen) S.audio.stop();
  });
}

export function play(fromT = null) {
  if (fromT !== null) S.tOffset = fromT;
  if (S.tOffset >= S.sched.duration - 0.05) S.tOffset = 0;
  S.perfStart = now();
  S.playing = true;
  $('btn-play').textContent = '❚❚';
  startAudio(S.tOffset);
}

export function pause() {
  S.tOffset = currentT();
  S.playing = false;
  $('btn-play').textContent = '▶';
  S.playGen++;
  S.audio.stop();
}

export function seek(t, keepPlaying = S.playing) {
  S.tOffset = Math.max(0, Math.min(S.sched.duration - 0.001, t));
  S.perfStart = now();
  if (keepPlaying) {
    S.playing = true;
    $('btn-play').textContent = '❚❚';
    startAudio(S.tOffset);
  } else {
    S.playing = false;
    $('btn-play').textContent = '▶';
    S.playGen++;
    S.audio.stop();
  }
}

export function loopIfEnded() {
  let t = currentT();
  if (S.playing && t >= S.sched.duration) {
    S.tOffset = 0;
    S.perfStart = now();
    t = 0;
    startAudio(0);
  }
  return t;
}

// rebuild schedule after config edits; audio restarts after a quiet moment
export function rebuild() {
  S.sched = buildSchedule(S.cfg);
  if (S.tOffset > S.sched.duration) S.tOffset = 0;
  if (S.playing && S.cfg.sound) {
    clearTimeout(S.audioRestartTimer);
    S.playGen++;
    S.audio.stop();
    S.audioRestartTimer = setTimeout(() => {
      if (S.playing) startAudio(currentT());
    }, 350);
  }
  if (!S.cfg.sound) { S.playGen++; S.audio.stop(); }
}

// ---------------------------------------------------------------- jumping

// jump preview so the user sees what they're editing (scaled time)
export function jumpToCanonical(c, back = 0.3) {
  const s = S.sched.toScaled(c);
  if (s === null) return;
  seek(Math.max(0, s - back), true);
}

export function maybeJump(where) {
  const t = S.sched.toCanonical(currentT());
  const tl = S.sched.tl;
  if (where === 'b1' && (t < 0.2 || t > tl.b1.wipe - 0.4)) jumpToCanonical(tl.b1.name, 0.35);
  if (where === 'b2' && (t < tl.b2.start || t > tl.b2.preFinale)) jumpToCanonical(tl.b2.start, 0);
  if (where === 'finale' && (t < tl.b2.preFinale - 0.5 || t > tl.b2.end)) jumpToCanonical(tl.b2.preFinale, 0.2);
  if (where === 'b3') jumpToCanonical(tl.b3.assemble, 0.1);
}

export function maybeJumpToLine(i) {
  const L = S.sched.tl.b2.lines[i];
  if (!L) return;
  const t = S.sched.toCanonical(currentT());
  if (t < L.start - 0.2 || t > L.status + 1.2) jumpToCanonical(Math.max(S.sched.tl.b2.start, L.start - 0.4), 0);
}

// ---------------------------------------------------------------- emblem

// Tint a copy of the icon into `tint`; handles both white-on-transparent and
// white-on-black source images. Returns a new OffscreenCanvas.
function tintEmblem(img, tint) {
  const c = new OffscreenCanvas(512, 512);
  const cx = c.getContext('2d');
  cx.drawImage(img, 0, 0, 512, 512);
  const d = cx.getImageData(0, 0, 512, 512);
  const px = d.data;
  const cornerA = px[3];
  const opaqueBg = cornerA > 200;
  for (let i = 0; i < px.length; i += 4) {
    const lum = (px[i] + px[i + 1] + px[i + 2]) / 3;
    const a = opaqueBg ? lum : px[i + 3] * (lum > 10 ? 1 : lum / 10);
    px[i] = tint[0]; px[i + 1] = tint[1]; px[i + 2] = tint[2]; px[i + 3] = a;
  }
  cx.putImageData(d, 0, 0);
  return c;
}

// Loads the chosen icon twice: once tinted to the video theme's bright color
// (used by the exported video / canvas draw), once tinted to the GUI-only
// editor accent (used only by the small panel thumbnail) — the two can
// diverge, e.g. a black/white theme flips the video icon but the GUI
// thumbnail always needs to stay legible on the dark editor panel.
export async function loadEmblem(file) {
  if (!file) { S.assets.emblem = null; S.assets.emblemGui = null; return; }
  const img = new Image();
  img.src = `../assets/images/${encodeURIComponent(file)}`;
  try { await img.decode(); } catch { S.assets.emblem = null; S.assets.emblemGui = null; return; }
  const theme = makeTheme(S.cfg);
  const editorAccent = makeEditorAccent(S.cfg);
  S.assets.emblem = tintEmblem(img, hexRgb(theme.bright));
  S.assets.emblemGui = tintEmblem(img, hexRgb(editorAccent.bright));
  drawEmblemThumb();
}

export function drawEmblemThumb() {
  const tc = $('emblem-thumb').getContext('2d');
  tc.clearRect(0, 0, 44, 44);
  if (S.assets.emblemGui) tc.drawImage(S.assets.emblemGui, 2, 2, 40, 40);
  $('emblem-name').textContent = S.cfg.emblem ? iconDisplayName(S.cfg.emblem).replace(/-/g, ' ') : 'choose…';
}

export function applyAccentToEditor() {
  const editorAccent = makeEditorAccent(S.cfg);
  document.documentElement.style.setProperty('--accent', editorAccent.accent);
  document.documentElement.style.setProperty('--accent-dim', editorAccent.accent + '24');
}
