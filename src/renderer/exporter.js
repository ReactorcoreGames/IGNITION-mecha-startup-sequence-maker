// Video export pipeline: renders frames from the schedule into an
// OffscreenCanvas, PNG-pipes them to ffmpeg in the main process, and muxes
// the offline-rendered audio. Drives the export modal UI. Two formats share
// one pipeline (main.js's export-begin branches on `alpha` for the ffmpeg
// codec args): MP4/H.264 (exportVideo) and alpha WebM/VP9 (exportAlphaWebm,
// for OBS/compositing — see DECISIONS.md).

import { heightToWidth } from './config.js';
import { renderFrame, W, H } from './draw.js';
import { S, $, pause } from './state.js';

export function sanitizeFilename(s) {
  return (s || 'machine').replace(/[^a-z0-9\-_ ]/gi, '').trim().replace(/\s+/g, '-').toLowerCase() || 'machine';
}

async function runExport(cfg, outPath, { alpha = false } = {}) {
  S.exporting = true;
  S.exportCancelled = false;
  pause();
  const modal = $('export-modal');
  modal.classList.remove('hidden');
  $('export-title').textContent = 'RENDERING…';
  $('export-open').classList.add('hidden');
  $('export-done').classList.add('hidden');
  $('export-cancel').classList.remove('hidden');
  const bar = $('export-bar');
  const status = $('export-status');
  bar.style.width = '0%';

  try {
    status.textContent = 'mixing audio…';
    await new Promise((r) => setTimeout(r, 30));
    const wav = cfg.sound ? await S.audio.renderWav(cfg, S.sched) : null;

    status.textContent = 'starting encoder…';
    const outH = cfg.export.height;
    const outW = heightToWidth(outH);
    const fps = cfg.export.fps;
    await window.host.exportBegin({ outPath, fps, wav: wav ? new Uint8Array(wav) : null, alpha });

    const oc = new OffscreenCanvas(outW, outH);
    const octx = oc.getContext('2d');
    octx.scale(outW / W, outH / H);
    const frames = Math.ceil(S.sched.duration * fps);
    for (let i = 0; i < frames; i++) {
      if (S.exportCancelled) throw new Error('cancelled');
      renderFrame(octx, cfg, S.sched.tl, S.assets, S.sched.toCanonical(i / fps));
      const blob = await oc.convertToBlob({ type: 'image/png' });
      const buf = new Uint8Array(await blob.arrayBuffer());
      await window.host.exportFrame(buf);
      if (i % 6 === 0) {
        bar.style.width = `${(i / frames) * 96}%`;
        status.textContent = `rendering frame ${i} / ${frames}`;
        await new Promise((r) => setTimeout(r, 0));
      }
    }
    status.textContent = 'finalizing video…';
    bar.style.width = '98%';
    await window.host.exportFinish();
    bar.style.width = '100%';
    $('export-title').textContent = 'DONE — VIDEO SAVED';
    status.textContent = outPath;
    $('export-cancel').classList.add('hidden');
    $('export-open').classList.remove('hidden');
    $('export-done').classList.remove('hidden');
    $('export-open').onclick = () => window.host.openFolder(outPath);
  } catch (err) {
    await window.host.exportAbort();
    if (String(err.message).includes('cancelled')) {
      modal.classList.add('hidden');
    } else {
      $('export-title').textContent = 'EXPORT FAILED';
      status.textContent = String(err.message || err);
      $('export-cancel').classList.add('hidden');
      $('export-done').classList.remove('hidden');
    }
  } finally {
    S.exporting = false;
  }
}

export async function exportVideo(outPathOverride = null) {
  if (S.exporting) return;
  const outPath = outPathOverride || (await window.host.pickSavePath(`${sanitizeFilename(S.cfg.name)}-startup.mp4`));
  if (!outPath) return;
  await runExport(S.cfg, outPath, { alpha: false });
}

export async function exportAlphaWebm(outPathOverride = null) {
  if (S.exporting) return;
  const outPath = outPathOverride || (await window.host.pickSavePath(`${sanitizeFilename(S.cfg.name)}-startup-alpha.webm`));
  if (!outPath) return;
  // Local copy — alpha is a one-off export mode, never a persisted user
  // setting, so S.cfg itself must not be mutated.
  const cfg = { ...S.cfg, export: { ...S.cfg.export, alpha: true } };
  await runExport(cfg, outPath, { alpha: true });
}
