// Lottie/JSON export: samples the same timing/easing math draw.js/draw-hud.js
// use, but through the description layer (lottie-widgets.js) instead of
// canvas calls, producing a Bodymovin document per phase plus bundled
// fonts/images/audio. See export-output-expansions.md item 4 and the
// implementation plan at
// C:\Users\Mongoose\.claude\plans\continue-ignition-s-lottie-json-export-joyful-cray.md
// for full decided scope/rationale. Mirrors exporter-stills.js's canonical-
// time-only structure (buildTimeline(), not buildSchedule() — phase speed is
// ignored, AE's own precomp retiming is the intended post-import mechanism)
// with exporter-html.js's asset-gathering/never-mutate-S.cfg conventions.

import { buildTimeline, buildSchedule } from './engine.js';
import { makeTheme, FONT_FILES, LOTTIE_OK, parseIntroLines, hexRgb } from './config.js';
import { fontFile } from './fonts.js';
import { hash } from './draw-util.js';
import { S, $, pause } from './state.js';
import { sanitizeFilename } from './exporter.js';
import { bodymovinDoc, marker, fontsDoc, imageAsset } from './lottie-build.js';
import {
  backgroundLayer,
  techFrameLayers, nameLetterLayers, nameRuleLayer, bootLogLayers,
  powerCellLayers, introLinesLayers,
  checklistLabelLayers, checklistStatusLayers, finaleStampLayers,
  telemetryPanelLayers, checklistProgressBarLayers, emblemLayers,
  hudNameplateLayers, hudLaunchLineLayers, hudSmallEmblemLayers,
  gaugesLayers, radarLayers, clockLayers,
  navDomainLayers, reticleLayers,
  arcgaugeLayers, spotlightLayers, numericLayers, targetsLayers, minilistLayers,
  orbitLayers, globeLayers, networkLayers, spiralLayers, datalinkLayers,
  starmapLayers, schematicLayers, dataflowLayers, collisionLayers,
  entangleLayers, keypadLayers, systemtreeLayers,
} from './lottie-widgets.js';

// widget id -> builder function, covering every current LOTTIE_OK entry.
// Kept as an explicit map (not derived) so a future widget added to
// LOTTIE_OK without a matching builder landing here throws a clear error
// instead of silently rendering nothing.
const WIDGET_BUILDERS = {
  gauges: gaugesLayers, radar: radarLayers, clock: clockLayers,
  arcgauge: arcgaugeLayers, spotlight: spotlightLayers, numeric: numericLayers,
  targets: targetsLayers, minilist: minilistLayers, orbit: orbitLayers,
  globe: globeLayers, network: networkLayers, spiral: spiralLayers,
  datalink: datalinkLayers, starmap: starmapLayers, schematic: schematicLayers,
  dataflow: dataflowLayers, collision: collisionLayers, entangle: entangleLayers,
  keypad: keypadLayers, systemtree: systemtreeLayers,
};

const WARNING_TEXT = 'Bundled audio (export.wav) is a one-time mix — retiming/trimming/time-remapping this animation in After Effects will NOT resync it; dial in phase speeds in IGNITION and re-export instead. Phase-speed dials are ignored in this export (Lottie always bakes natural 1x timing) — use AE precomp retiming for speed changes. Glow/shadow effects, scanline/vignette texture, and any live-counting numbers are flattened to static values.';

const README_TEXT = `IGNITION Lottie/JSON export
===========================

See IGNITION's guide.md document for more info.

What's in this folder:
- export_lottie_1_welcome.json / _2_checklist.json / _3_hud.json — one file
  per phase (Phase I/II/III), numbered so they sort chronologically in file
  pickers, each its own independent animation starting at time 0. Only
  enabled phases are included.
- fonts/ — the actual font files used. Lottie's format only stores font
  NAMES for text layers, never the font data itself, so a player needs
  these bundled alongside the JSON to render text correctly.
- images/ — your emblem PNG, if one was set.
- export.wav — the full audio mix, baked once as a plain sibling file.
  Lottie has no audio-sync spec, so this is NOT linked to the JSON's
  keyframes in any way — sync it up yourself in a video editor or AE.

${WARNING_TEXT}

For After Effects: import one of the phase .json files with Adobe's
Bodymovin/Lottie plugin for a live, editable shape/text-layer composition.

For other purposes (websites, game engines, apps): the JSON works directly
with lottie-web, React Native, Flutter, Figma, and other Lottie players/
libraries with no After Effects involved — see guide.md for more info and
general advice on that path.

Just want a quick look? Run preview_lottie.bat (in the same folder as
IGNITION.exe) and pick this export folder — it plays back with your real
fonts, your real emblem (correctly tinted/masked), and a scrubber, no
internet connection needed. Dragging one of these .json files into a random
*online* Lottie preview tool instead will show wrong fonts, no emblem image,
and no sound, since those tools don't load this folder's fonts/images/
export.wav alongside the JSON. A wrong fallback font is usually wider per
character than the real one, so text can visibly overflow its box or drift
past its intended position (most noticeable on tightly-boxed elements like
the welcome phase's LABEL/VALUE chips and the power-cell readout) — this is
cosmetic and specific to font-less preview tools; it resolves once the real
font loads (e.g. importing into After Effects, or preview_lottie.bat, or any
other player/embed that also loads this folder's fonts/ alongside the JSON).

Each phase's corner-bracket/tick-mark frame plays its own short grow-in
animation starting at the beginning of that phase's file, since each phase
is an independent, standalone animation. If you're chaining all 3 phases
back-to-back on one timeline (rather than using them separately), this reads
as the frame "popping and regrowing" at every phase cut. To avoid that:
delete the frame layers (named techframe_*) from phases II and III and
extend phase I's techframe_* layers to cover the full combined duration —
one continuous frame animation for the whole video, played only once.
`;

// Any cfg.hud.slots entry holding a LOTTIE_DROP widget is replaced with a
// deterministic LOTTIE_OK pick not already used in another slot of this
// export — same re-running-reproduces-the-same-result contract as the rest
// of the app's seeded variation (e.g. pickSystem). Returns a new object;
// S.cfg itself is never touched.
function substituteDropWidgets(cfg) {
  const slots = cfg.hud?.slots || [];
  const used = new Set(slots.filter((w) => LOTTIE_OK.includes(w)));
  const newSlots = slots.map((wid, i) => {
    if (wid === 'none' || LOTTIE_OK.includes(wid)) return wid;
    const pool = LOTTIE_OK.filter((w) => !used.has(w));
    const pick = pool.length
      ? pool[Math.floor(hash((cfg.hud?.navSeed ?? 0) + i * 97 + 401) * pool.length) % pool.length]
      : LOTTIE_OK[Math.floor(hash(i * 97 + 401) * LOTTIE_OK.length) % LOTTIE_OK.length]; // pool exhausted: unreachable today (6 slots, 19 OK), defensive only
    used.add(pick);
    return pick;
  });
  return { ...cfg, hud: { ...cfg.hud, slots: newSlots } };
}

function resolveFontFile(family) {
  const builtin = FONT_FILES.find(([fam]) => fam === family);
  if (builtin) return builtin[1];
  return fontFile(family);
}

// matches lottie-build-harness.html's letter-metrics computation (real
// canvas font metrics needed for per-letter x positions — plain math can't
// reproduce ctx.measureText's kerning/glyph widths).
function measureLetterMetrics(name, displayFont) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let px = 150;
  ctx.font = `${px}px "${displayFont}"`;
  while (px > 10 && ctx.measureText(name).width > 1920 * 0.78) {
    px -= 2;
    ctx.font = `${px}px "${displayFont}"`;
  }
  const total = ctx.measureText(name).width;
  let x = 1920 / 2 - total / 2;
  const metrics = [];
  for (let i = 0; i < name.length; i++) {
    const w = ctx.measureText(name[i]).width;
    metrics.push({ x: x + w / 2, px });
    x += w;
  }
  return metrics;
}

// matches draw.js:283-326's row-layout math (fitFont's shrink-to-fit +
// label-chip sizing) so introLinesLayers gets the same on-screen geometry
// the canvas renderer computes at draw time.
function measureIntroLineMetrics(cfg, monoFont) {
  const rows = parseIntroLines(cfg);
  const rowH = Math.min(58, 232 / Math.max(1, rows.length));
  const valPx0 = Math.min(30, rowH * 0.56);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  return rows.map((row, i) => {
    const y = 780 + i * rowH;
    const value = row.value.toUpperCase();
    const label = row.label ? row.label.toUpperCase() : null;
    let vpx = valPx0;
    ctx.font = `${vpx}px "${monoFont}"`;
    while (vpx > 10 && ctx.measureText(value).width > 900) {
      vpx -= 2;
      ctx.font = `${vpx}px "${monoFont}"`;
    }
    const vw = ctx.measureText(value).width;
    let chipW = 0;
    const chipPx = Math.max(13, vpx * 0.62);
    if (label) {
      ctx.font = `${chipPx}px "${monoFont}"`;
      chipW = ctx.measureText(label).width + 24 + 14;
    }
    const total = chipW + vw;
    const x = 1920 / 2 - total / 2;
    const ch = chipPx + 14;
    const boxTop = y - ch + 4;
    return { x, y, vpx, chipW, chipH: ch, chipPx, boxTop, valueX: x + chipW };
  });
}

// matches draw.js:462-463's `[ STATUS ]` slam: canvas measures the bracketed
// string's width and translates by half of it before centering, since the
// text visually grows from a fixed LEFT edge (statusX) rather than a fixed
// center — a Lottie text layer's own `justify:2` has no such "grow from an
// edge" concept, so the fixed center it needs is statusX + halfWidth, not
// statusX itself (matches the intro-chip/power-cell family of left/right
// -anchored-in-canvas-but-declared-center bugs).
function measureChecklistStatusMetrics(cfg, monoFont) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `29px "${monoFont}"`;
  return cfg.systems.map((sys) => {
    const status = ('' + (sys.status || 'ONLINE')).toUpperCase();
    return ctx.measureText(`[ ${status} ]`).width / 2;
  });
}

function buildPhase1(cfg, tl, theme, c0, c1, emblemImage) {
  const name = (cfg.name || 'UNNAMED').toUpperCase();
  const letterMetrics = measureLetterMetrics(name, theme.displayFont);
  const introRows = parseIntroLines(cfg);
  const rowMetrics = measureIntroLineMetrics(cfg, theme.monoFont);
  return [
    ...techFrameLayers(theme, c1, c0),
    ...(emblemImage
      ? emblemLayers(cfg, tl, theme, c0, c1, 'emblem_img', emblemImage.width, emblemImage.height)
      : []),
    ...powerCellLayers(cfg, tl, theme, c0, c1),
    ...nameLetterLayers(cfg, tl, theme, c0, c1, letterMetrics),
    nameRuleLayer(tl, theme, c0, c1),
    ...introLinesLayers(tl, theme, c0, c1, introRows, rowMetrics),
    ...bootLogLayers(cfg, theme, c0, c1),
    backgroundLayer(theme, c0, c1),
  ];
}

// telemetry panel interior fill: two Phase-3 widget builders (systemtree/
// schematic) reused in place of the dropped hex-row/waveform/sweep content
// (see telemetryPanelLayers' own header comment) — owner's pick: systemtree
// on top (quiet, mostly-static structure, doesn't compete with the checklist
// content) and schematic below (ping-ponging trace dots, echoes an
// "subsystems activating" feel without reading as a HUD-specific widget).
// Stacked under the panel's own outline/label/divider ([1480,230]-[1800,870],
// divider rule at y=270). Seeds are fixed constants distinct from any real
// Phase-3 slot seed (`i*17+3`) so this substitute never visually clones the
// user's actual HUD slot 0.
const TELEMETRY_FILL_RECTS = [
  { x: 1494, y: 290, w: 292, h: 250 },
  { x: 1494, y: 560, w: 292, h: 290 },
];

function buildPhase2(cfg, tl, theme, c0, c1) {
  // front-to-back layer order: finale group (rings/text/veil, in that
  // internal order) must precede checklist content so finale's veil ends up
  // in front of the checklist but behind the rings/text — see
  // finaleStampLayers' own header comment for the reasoning.
  const statusHalfWidths = measureChecklistStatusMetrics(cfg, theme.monoFont);
  const telemetryEntryT0 = tl.b2.header + 0.3 - c0;
  return [
    ...techFrameLayers(theme, c1, c0),
    ...finaleStampLayers(cfg, tl, theme, c0, c1),
    ...checklistStatusLayers(cfg, tl, theme, c0, c1, statusHalfWidths),
    ...checklistLabelLayers(cfg, tl, theme, c0, c1),
    ...checklistProgressBarLayers(cfg, tl, theme, c0, c1),
    ...telemetryPanelLayers(tl, theme, c0, c1),
    ...systemtreeLayers(cfg, tl, theme, c0, c1, 0, 7, TELEMETRY_FILL_RECTS[0], telemetryEntryT0),
    ...schematicLayers(cfg, tl, theme, c0, c1, 0, 11, TELEMETRY_FILL_RECTS[1], telemetryEntryT0),
    backgroundLayer(theme, c0, c1),
  ];
}

function buildPhase3(cfg, tl, theme, c0, c1, emblemImage) {
  const slots = cfg.hud?.slots || [];
  const widgetLayers = slots.flatMap((wid, i) => {
    const fn = WIDGET_BUILDERS[wid];
    if (!fn) return []; // 'none', or an unrecognized id — no slot content
    const seed = i * 17 + 3; // matches lottie-build-harness.html's seedFor()
    return fn(cfg, tl, theme, c0, c1, i, seed);
  });
  return [
    ...techFrameLayers(theme, c1, c0),
    ...hudNameplateLayers(cfg, tl, theme, c0, c1),
    ...widgetLayers,
    ...navDomainLayers(cfg, tl, theme, c0, c1),
    ...reticleLayers(cfg, tl, theme, c0, c1, cfg.hud?.navSeed ?? 0),
    ...hudLaunchLineLayers(cfg, theme, tl, c0, c1),
    ...(emblemImage
      ? hudSmallEmblemLayers(cfg, tl, theme, c0, c1, 'emblem_img', emblemImage.width, emblemImage.height)
      : []),
    backgroundLayer(theme, c0, c1),
  ];
}

// Builds one bodymovinDoc per enabled phase (own local time origin 0..dur) —
// simpler than nesting everything into one doc's precomp assets, and doesn't
// need a cross-phase layer-id scheme since each doc calls bodymovinDoc()
// itself (which resets layer ids). Phase on/off (cfg.phases.pN.on, same flag
// panel.js reads) is honored here: a disabled phase emits no doc/marker.
function buildPhaseDocs(cfg, tl, theme, emblemImage) {
  const bounds = {
    p1: [0, tl.b1.end],
    p2: [tl.b1.end, tl.b2.end],
    p3: [tl.b2.end, tl.b3.end],
  };
  const layerBuilders = {
    p1: (c0, c1) => buildPhase1(cfg, tl, theme, c0, c1, emblemImage),
    p2: (c0, c1) => buildPhase2(cfg, tl, theme, c0, c1),
    p3: (c0, c1) => buildPhase3(cfg, tl, theme, c0, c1, emblemImage),
  };
  const names = { p1: 'welcome', p2: 'checklist', p3: 'hud' };
  const fileNames = { p1: '1_welcome', p2: '2_checklist', p3: '3_hud' };
  // both beat 1's big emblem and beat 3's small emblem reference the same
  // source image, but each phase is an independent Bodymovin doc — the
  // asset declaration must be duplicated into whichever phase docs actually
  // use it (p1 always does when cfg.emblem is set; p3 does too, via
  // hudSmallEmblemLayers).
  const assets = (cfg.emblem && emblemImage)
    ? [imageAsset('emblem_img', cfg.emblem, emblemImage.width, emblemImage.height)]
    : [];
  const assetsFor = { p1: assets, p2: [], p3: assets };
  const docs = [];
  for (const key of ['p1', 'p2', 'p3']) {
    if (cfg.phases?.[key]?.on === false) continue;
    const [c0, c1] = bounds[key];
    const layers = layerBuilders[key](c0, c1);
    const fonts = fontsDoc([theme.displayFont, theme.monoFont]);
    docs.push({
      key,
      fileName: `export_lottie_${fileNames[key]}.json`,
      doc: bodymovinDoc({
        name: `ignition_${names[key]}`,
        durationSec: c1 - c0,
        assets: assetsFor[key],
        layers,
        markers: [marker(names[key], 0)],
        fonts,
      }),
    });
  }
  return docs;
}

// width/height are always 512 — the bundled file is the tinted PNG
// (tintEmblem() below always renders into a fixed 512x512 canvas), not the
// source icon's own native size, since emblemLayers'/hudSmallEmblemLayers'
// scale-to-fit math needs the ACTUAL bundled file's pixel dimensions (Lottie
// image layers render at native resolution).
function loadEmblemImage(filename) {
  if (!filename) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ width: 512, height: 512, img });
    img.onerror = () => resolve(null);
    img.src = `../assets/images/${encodeURIComponent(filename)}`;
  });
}

// Same tinting the live editor applies before renderFrame ever sees the icon
// (state.js's loadEmblem/tintEmblem, also duplicated in export-html-template.js
// for the same "only the raw source file is bundled" reason) — the source
// icons are black-on-white or white-on-transparent; luminance becomes alpha
// (so black pixels drop out) and every remaining pixel is recolored to
// `tint`. Without this, the Lottie export bundles the raw, untinted PNG
// verbatim and neither the video's accent-color tint nor the black->
// transparent masking show up in any Lottie player.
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

async function tintedEmblemPng(emblemImage, theme) {
  const canvas = tintEmblem(emblemImage.img, hexRgb(theme.bright));
  const blob = await canvas.convertToBlob({ type: 'image/png' });
  return new Uint8Array(await blob.arrayBuffer());
}

// Exported for test/lottie-build-harness.html only (pure functions of
// cfg/tl/theme, safe to exercise outside the live app) — not used by any
// app code path, which only calls exportLottie().
export { substituteDropWidgets, buildPhaseDocs, loadEmblemImage };

export async function exportLottie(destDirOverride = null) {
  if (S.exporting) return;
  const destDir = destDirOverride || (await window.host.pickExportFolder('lottie'));
  if (!destDir) return;

  S.exporting = true;
  S.exportCancelled = false;
  pause();
  const modal = $('export-modal');
  modal.classList.remove('hidden');
  $('export-title').textContent = 'EXPORT LOTTIE/JSON';
  $('export-open').classList.add('hidden');
  $('export-done').classList.add('hidden');
  $('export-cancel').classList.add('hidden');
  const bar = $('export-bar');
  const status = $('export-status');
  bar.style.width = '5%';
  status.textContent = WARNING_TEXT;

  try {
    const cfg = substituteDropWidgets(S.cfg);
    const theme = makeTheme(cfg);
    const tl = buildTimeline(cfg);

    status.textContent = 'building phase documents…';
    bar.style.width = '20%';
    const emblemImage = await loadEmblemImage(cfg.emblem);
    const phaseDocs = buildPhaseDocs(cfg, tl, theme, emblemImage);

    status.textContent = 'rendering audio…';
    bar.style.width = '50%';
    const sched = buildSchedule(cfg);
    const wavBuffer = await S.audio.renderWav(cfg, sched);

    status.textContent = 'gathering fonts/images…';
    bar.style.width = '70%';
    const fontFamilies = [...new Set([cfg.fontDisplay, cfg.fontMono].filter(Boolean))];
    const fontFiles = [...new Set(fontFamilies.map(resolveFontFile).filter(Boolean))];

    const textFiles = [
      ...phaseDocs.map(({ fileName, doc }) => ({ relPath: fileName, content: JSON.stringify(doc, null, 2) })),
      { relPath: 'README.txt', content: README_TEXT },
    ];
    const copyFiles = fontFiles.map((f) => ({ src: { kind: 'assets', name: `fonts/${f}` }, relPath: `fonts/${f}` }));
    const binaryFiles = [{ relPath: 'export.wav', data: new Uint8Array(wavBuffer) }];
    if (cfg.emblem && emblemImage) {
      binaryFiles.push({ relPath: `images/${cfg.emblem}`, data: await tintedEmblemPng(emblemImage, theme) });
    }

    status.textContent = 'writing files…';
    bar.style.width = '90%';
    const rootName = `${sanitizeFilename(S.cfg.name)}-lottie`;
    const outDir = await window.host.exportLottieWrite({ destDir, rootName, textFiles, copyFiles, binaryFiles });

    bar.style.width = '100%';
    $('export-title').textContent = 'DONE — LOTTIE EXPORTED';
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
