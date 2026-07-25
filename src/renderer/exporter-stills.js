// PNG stills export: saves a settled frame from each of the 3 phases,
// always all 3, no selection UI. Uses buildTimeline() directly (canonical
// time only) rather than buildSchedule() — phase on/off and per-phase speed
// deliberately don't apply here, there's no "video" being scaled, just 3
// fixed snapshots of the canonical animation. See export-output-expansions.md
// item 2 for decided scope and DECISIONS.md for how the exact per-phase
// timestamps were chosen.

import { buildTimeline } from './engine.js';
import { renderFrame, W, H } from './draw.js';
import { S, $, pause } from './state.js';
import { sanitizeFilename } from './exporter.js';

// Canonical-time offsets, resolved against draw.js/draw-hud.js's actual
// animation windows for each phase (see DECISIONS.md for the reasoning):
// - phase 1: just before the beat's fade-wipe starts (tl.b1.wipe)
// - phase 2: just before the finale stamp gate flips on (tl.b2.finale)
// - phase 3: shortly after the ready-pulse finishes easing in (tl.b3.ready)
function stillTimes(tl, prefix) {
  return [
    { name: `${prefix}-phase1.png`, t: tl.b1.wipe - 0.05 },
    { name: `${prefix}-phase2.png`, t: tl.b2.finale - 0.05 },
    { name: `${prefix}-phase3.png`, t: tl.b3.ready + 0.9 },
  ];
}

export async function exportStills(destDirOverride = null) {
  if (S.exporting) return;
  const destDir = destDirOverride || (await window.host.pickStillsFolder());
  if (!destDir) return;

  S.exporting = true;
  S.exportCancelled = false;
  pause();
  const modal = $('export-modal');
  modal.classList.remove('hidden');
  $('export-title').textContent = 'SAVING STILLS…';
  $('export-open').classList.add('hidden');
  $('export-done').classList.add('hidden');
  $('export-cancel').classList.add('hidden');
  const bar = $('export-bar');
  const status = $('export-status');
  bar.style.width = '10%';

  try {
    const tl = buildTimeline(S.cfg);
    const prefix = sanitizeFilename(S.cfg.name);
    const shots = stillTimes(tl, prefix);

    const oc = new OffscreenCanvas(W, H);
    const octx = oc.getContext('2d');

    const files = [];
    for (let i = 0; i < shots.length; i++) {
      status.textContent = `rendering ${shots[i].name}…`;
      renderFrame(octx, S.cfg, tl, S.assets, shots[i].t);
      const blob = await oc.convertToBlob({ type: 'image/png' });
      files.push({ name: shots[i].name, data: new Uint8Array(await blob.arrayBuffer()) });
      bar.style.width = `${20 + ((i + 1) / shots.length) * 60}%`;
    }

    status.textContent = 'writing files…';
    bar.style.width = '90%';
    const outDir = await window.host.exportStillsWrite({ destDir, files });

    bar.style.width = '100%';
    $('export-title').textContent = 'DONE — STILLS SAVED';
    status.textContent = outDir;
    $('export-open').classList.remove('hidden');
    $('export-done').classList.remove('hidden');
    $('export-open').onclick = () => window.host.openFolder(outDir);
  } catch (err) {
    $('export-title').textContent = 'EXPORT FAILED';
    status.textContent = String(err.message || err);
    $('export-done').classList.remove('hidden');
  } finally {
    S.exporting = false;
  }
}
