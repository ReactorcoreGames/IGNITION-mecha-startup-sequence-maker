// Builds the standalone export.html page. The embedded cfg is inlined
// unminified (JSON.stringify with indent) in a <script type="application/
// json"> tag, per decided scope in export-output-expansions.md item 1 — the
// point of this export is a human-readable, hand-editable config, and inline
// JSON works unconditionally under file:// (no fetch()/CORS restriction).

export function buildExportHtml(cfg) {
  const cfgJson = JSON.stringify(cfg, null, 2);
  const title = (cfg.name || 'IGNITION').replace(/[<>&]/g, '');

  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${title} — startup sequence</title>
<style>
  html, body { margin: 0; height: 100%; background: #000; overflow: hidden; }
  #wrap { display: flex; align-items: center; justify-content: center; width: 100%; height: 100%; }
  canvas { max-width: 100vw; max-height: 100vh; }
  #start {
    position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
    background: rgba(0,0,0,0.6); color: #ddd; font: 16px monospace; letter-spacing: 0.05em;
    cursor: pointer; user-select: none;
  }
  #start.hidden { display: none; }
  #replay {
    position: fixed; inset: 0; display: flex; align-items: center; justify-content: center;
    background: rgba(0,0,0,0.6); color: #ddd; font: 16px monospace; letter-spacing: 0.05em;
    user-select: none;
  }
  #replay.hidden { display: none; }
  #replayHint {
    position: fixed; right: 12px; bottom: 10px;
    background: rgba(0,0,0,0.5); color: #999; font: 11px monospace; letter-spacing: 0.05em;
    padding: 4px 8px; border-radius: 3px; pointer-events: none;
  }
  #replayHint.hidden { display: none; }
</style>
</head>
<body>
<div id="wrap"><canvas id="c" width="1920" height="1080"></canvas></div>
<div id="start" class="hidden">CLICK TO PLAY (WITH SOUND)</div>
<div id="replay" class="hidden">PRESS F5 TO REPLAY</div>
<div id="replayHint" class="hidden">PRESS F5 TO RESTART</div>

<script type="application/json" id="cfg">
${cfgJson}
</script>

<script type="module">
import { buildSchedule } from './export_assets/js/engine.js';
import { renderFrame } from './export_assets/js/draw.js';
import { makeTheme, hexRgb } from './export_assets/js/config.js';
import { AudioEngine } from './export_assets/js/audio.js';
import { loadExportFont } from './export_assets/js/export-html-fonts.js';

const cfg = JSON.parse(document.getElementById('cfg').textContent);
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
const sched = buildSchedule(cfg);

// Same tinting the live editor applies before renderFrame ever sees the
// icon (state.js's loadEmblem/tintEmblem) — replicated here since only the
// raw icon file is bundled, not the pre-tinted canvas.
function tintEmblem(img, tint) {
  const c = new OffscreenCanvas(512, 512);
  const cx = c.getContext('2d');
  cx.drawImage(img, 0, 0, 512, 512);
  const d = cx.getImageData(0, 0, 512, 512);
  const px = d.data;
  const opaqueBg = px[3] > 200;
  for (let i = 0; i < px.length; i += 4) {
    const lum = (px[i] + px[i + 1] + px[i + 2]) / 3;
    const a = opaqueBg ? lum : px[i + 3] * (lum > 10 ? 1 : lum / 10);
    px[i] = tint[0]; px[i + 1] = tint[1]; px[i + 2] = tint[2]; px[i + 3] = a;
  }
  cx.putImageData(d, 0, 0);
  return c;
}

async function loadAssets() {
  const assets = { emblem: null };
  if (cfg.emblem) {
    const img = new Image();
    img.src = 'export_assets/images/' + encodeURIComponent(cfg.emblem);
    try {
      await img.decode();
      const theme = makeTheme(cfg);
      assets.emblem = tintEmblem(img, hexRgb(theme.bright));
    } catch {}
  }
  return assets;
}

async function loadFonts() {
  await Promise.all([
    loadExportFont(cfg.fontDisplay, cfg.fontDisplayFile),
    loadExportFont(cfg.fontMono, cfg.fontMonoFile),
  ]);
}

const audio = new AudioEngine();
window.__ignition = { audio, sched, cfg }; // debug handle, harmless in a shipped export

function run(assets) {
  const start = performance.now();
  function tick() {
    const t = (performance.now() - start) / 1000;
    if (t >= sched.duration) {
      renderFrame(ctx, cfg, sched.tl, assets, sched.toCanonical(sched.duration));
      document.getElementById('replayHint').classList.add('hidden');
      document.getElementById('replay').classList.remove('hidden');
      return;
    }
    renderFrame(ctx, cfg, sched.tl, assets, sched.toCanonical(t));
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

let started = false;
function begin(assets) {
  if (started) return;
  started = true;
  document.getElementById('start').classList.add('hidden');
  document.getElementById('replayHint').classList.remove('hidden');
  if (cfg.sound) {
    try { audio.play(cfg, sched, 0); } catch {}
  }
  run(assets);
}

Promise.all([loadAssets(), loadFonts()]).then(([assets]) => {
  if (!cfg.sound) { begin(assets); return; }
  const startOverlay = document.getElementById('start');
  audio.init();
  startOverlay.addEventListener('click', () => begin(assets), { once: true });
  // AudioContext starts 'suspended' when the page hasn't had a user gesture
  // yet and the browser enforces its autoplay policy; resume() below only
  // succeeds where that policy allows it. If it stays suspended, leave the
  // click-to-play overlay up instead of starting muted.
  // Some browsers' resume() promise never settles at all without a prior
  // gesture (rather than resolving to a still-suspended state) — a bare
  // .then()/.catch() would then leave the overlay permanently hidden and
  // the canvas permanently blank with no way to start. A timeout race
  // guarantees the overlay always appears if resume() hasn't settled soon.
  const settleFast = Promise.race([
    audio.ctx.resume().then(() => audio.ctx.state === 'running'),
    new Promise((resolve) => setTimeout(() => resolve(false), 300)),
  ]).catch(() => false);
  settleFast.then((running) => {
    if (running) begin(assets);
    else startOverlay.classList.remove('hidden');
  });
});
</script>
</body>
</html>
`;
}
