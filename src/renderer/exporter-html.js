// Standalone HTML export: bundles a self-playing export.html + loose asset
// folder that reuses the exact same renderer/audio modules as the live
// preview (copied verbatim into export_assets/js/), so the exported page
// runs the real renderFrame/AudioEngine code rather than a reimplementation.
// See export-output-expansions.md item 1 for decided scope.

import { FONT_FILES } from './config.js';
import { fontFile } from './fonts.js';
import { S, $, pause } from './state.js';
import { buildExportHtml } from './export-html-template.js';
import { sanitizeFilename } from './exporter.js';

// Copied verbatim into export_assets/js/ — same rendering/audio code the
// live preview uses, byte-for-byte except audio.js (see below).
const RENDERER_FILES = ['config.js', 'engine.js', 'draw.js', 'draw-util.js', 'draw-hud.js', 'draw-widgets.js', 'export-html-fonts.js'];

const README_TEXT = `IGNITION HTML export
=====================

See IGNITION's guide.md document for more info.

What's in this folder:
- export.html — the standalone page. Open THIS file once it's being served
  (see below) — not any file inside export_assets/.
- export_assets/ — the JS modules, fonts, images, and audio the page loads.
- export_config.json — your exact settings, for reference (not loaded by
  export.html itself).

Double-clicking export.html directly will show a BLACK SCREEN. This isn't a
bug: export.html uses JavaScript ES modules (import/export syntax), and
every browser blocks module loading from a file:// path as a security
restriction. It needs to be served over an actual http:// URL to work.

Just want a quick look? Run preview_html.bat (in the same folder as
IGNITION.exe) and pick this export folder — it starts a tiny local server
and opens the page in your browser automatically, no install or internet
connection needed. Close the console window it opens when you're done.

Once it's being served, click anywhere on the page to start playback (your
browser requires a click before it'll allow sound). A small "PRESS F5 TO
RESTART" hint stays in the corner the whole time playback runs, and a
bigger "PRESS F5 TO REPLAY" screen appears once the sequence finishes —
refresh the page to watch it again either way.

For actual deployment (not just previewing):
- itch.io — zip this whole folder, upload it, and check "This file will be
  played in the browser." itch serves it correctly.
- GitHub Pages / Netlify / any web host — upload the folder's contents; it
  works as soon as it's served over http:// or https://.
- Manual local server — if you'd rather not use preview_html.bat, opening a
  terminal in this folder and running e.g. \`python -m http.server 8000\` or
  \`npx serve .\`, then visiting http://localhost:8000/export.html, works too.
`;

function resolveFontFile(family) {
  const builtin = FONT_FILES.find(([fam]) => fam === family);
  if (builtin) return builtin[1];
  return fontFile(family);
}

export async function exportHtml(destDirOverride = null) {
  if (S.exporting) return;
  const destDir = destDirOverride || (await window.host.pickExportFolder());
  if (!destDir) return;

  S.exporting = true;
  S.exportCancelled = false;
  pause();
  const modal = $('export-modal');
  modal.classList.remove('hidden');
  $('export-title').textContent = 'BUNDLING HTML EXPORT…';
  $('export-open').classList.add('hidden');
  $('export-done').classList.add('hidden');
  $('export-cancel').classList.add('hidden');
  const bar = $('export-bar');
  const status = $('export-status');
  bar.style.width = '10%';

  try {
    status.textContent = 'gathering assets…';
    const df = resolveFontFile(S.cfg.fontDisplay);
    const mf = resolveFontFile(S.cfg.fontMono);
    const fontFiles = new Set([df, mf].filter(Boolean));

    const audioFiles = new Set();
    for (const slot of ['drone', 'major', 'beeps']) {
      const s = S.cfg.sounds?.[slot];
      if (s?.on !== false && s?.file) audioFiles.add(s.file);
    }

    // The exported cfg carries two extra fields (fontDisplayFile/fontMonoFile)
    // beyond the app's own cfg shape — the running app resolves family name
    // -> backing font file via an in-memory registry (fonts.js) that doesn't
    // exist in the standalone page, so the resolved filenames are baked in
    // here for the bootstrap script to load directly via FontFace.
    const cfg = { ...S.cfg, fontDisplayFile: df || null, fontMonoFile: mf || null };

    bar.style.width = '30%';
    status.textContent = 'writing files…';

    // audio.js's AUDIO_BASE is relative to the *document* (fetch() resolves
    // against document URL, not the importing module's URL) — the app's own
    // copy points at ../assets/audio/ (correct from src/index.html), but the
    // bundle's export.html sits one level deeper, so the copy needs its own
    // base path. Rewritten here rather than forking a second audio.js.
    const audioSrc = await (await fetch('renderer/audio.js')).text();
    const bundledAudioSrc = audioSrc.replace("const AUDIO_BASE = '../assets/audio/';", "const AUDIO_BASE = 'export_assets/audio/';");
    if (bundledAudioSrc === audioSrc) throw new Error('audio.js AUDIO_BASE constant not found — cannot rewrite for export bundle');

    const textFiles = [
      { relPath: 'export_config.json', content: JSON.stringify(cfg, null, 2) },
      { relPath: 'export.html', content: buildExportHtml(cfg) },
      { relPath: 'export_assets/js/audio.js', content: bundledAudioSrc },
      { relPath: 'README.txt', content: README_TEXT },
    ];

    const copyFiles = [];
    for (const f of RENDERER_FILES) {
      copyFiles.push({ src: { kind: 'renderer', name: f }, relPath: `export_assets/js/${f}` });
    }
    if (cfg.emblem) {
      copyFiles.push({ src: { kind: 'assets', name: `images/${cfg.emblem}` }, relPath: `export_assets/images/${cfg.emblem}` });
    }
    for (const f of fontFiles) {
      copyFiles.push({ src: { kind: 'assets', name: `fonts/${f}` }, relPath: `export_assets/fonts/${f}` });
    }
    for (const f of audioFiles) {
      copyFiles.push({ src: { kind: 'assets', name: `audio/${f}` }, relPath: `export_assets/audio/${f}` });
    }

    bar.style.width = '60%';
    const rootName = `${sanitizeFilename(S.cfg.name)}-html`;
    const outDir = await window.host.exportHtmlWrite({ destDir, rootName, textFiles, copyFiles });

    bar.style.width = '100%';
    $('export-title').textContent = 'DONE — HTML EXPORT SAVED';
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
