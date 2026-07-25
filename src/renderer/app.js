// App entry: initialization, preview loop, transport, and event wiring.
//
// Module map: state.js (shared state + playback + ui registry) ·
// panel.js (left-panel forms) · pickers.js (emblem/font/sound overlays) ·
// exporter.js (MP4 pipeline) · fonts.js (font registry) · engine.js
// (timeline/schedule) · draw*.js (renderer) · audio.js (sound engine).

import { WIDGETS, surpriseConfig, EXPORT_HEIGHTS, EXPORT_FPS, heightToWidth } from './config.js';
import { buildSchedule } from './engine.js';
import { renderFrame, W, H } from './draw.js';
import {
  S, $, ui, currentT, loopIfEnded, play, pause, seek, rebuild, maybeJump,
  loadEmblem, applyAccentToEditor,
} from './state.js';
import { loadBuiltinFonts, registerFontFile } from './fonts.js';
import { bindText, bindPhase, syncFormFromConfig } from './panel.js';
import {
  openPicker, openFontPicker, renderPickerGrid, renderFontGrid, renderSoundList,
  pickerScrollMore, fontScrollMore, pickerSetAll, pickerToggleAll,
} from './pickers.js';
import { exportVideo, exportAlphaWebm } from './exporter.js';
import { exportHtml } from './exporter-html.js';
import { exportStills } from './exporter-stills.js';
import { exportLottie } from './exporter-lottie.js';

const canvas = $('preview');
canvas.width = W;
canvas.height = H;
const ctx = canvas.getContext('2d');

// ---------------------------------------------------------------- preview loop

function tick() {
  const t = loopIfEnded();
  if (!S.exporting) {
    renderFrame(ctx, S.cfg, S.sched.tl, S.assets, S.sched.toCanonical(t));
    updateTransport(t);
  }
  requestAnimationFrame(tick);
}

function updateTransport(t) {
  const frac = t / S.sched.duration;
  $('scrub-fill').style.width = `${frac * 100}%`;
  $('scrub-head').style.left = `${frac * 100}%`;
  $('timecode').textContent = `${t.toFixed(1)} / ${S.sched.duration.toFixed(1)}`;
  const durs = [S.sched.phaseDur.p1, S.sched.phaseDur.p2, S.sched.phaseDur.p3];
  ['seg-1', 'seg-2', 'seg-3'].forEach((id, i) => {
    const el = $(id);
    el.style.flexGrow = durs[i] > 0 ? durs[i] : 0.0001;
    el.style.opacity = durs[i] > 0 ? 1 : 0.15;
    el.querySelector('label').style.display = durs[i] > 0 ? '' : 'none';
  });
}

// resolves the filenames surpriseConfig() stashes in fontDisplayFile/
// fontMonoFile into registered font families, same lazy-load path the font
// picker uses (registerFontFile is async, surpriseConfig itself is not).
async function resolveSurpriseFonts(cfg) {
  if (cfg.fontDisplayFile) {
    const fam = await registerFontFile(cfg.fontDisplayFile);
    if (fam) cfg.fontDisplay = fam;
  }
  if (cfg.fontMonoFile) {
    const fam = await registerFontFile(cfg.fontMonoFile);
    if (fam) cfg.fontMono = fam;
  }
}

// ---------------------------------------------------------------- boot config

function mergeConfig(base, patch) {
  const out = { ...base, ...patch };
  if (patch.phases) {
    out.phases = { ...base.phases };
    for (const k of Object.keys(patch.phases)) out.phases[k] = { ...base.phases[k], ...patch.phases[k] };
  }
  if (patch.hud) out.hud = { ...base.hud, ...patch.hud };
  if (patch.export) out.export = { ...base.export, ...patch.export };
  if (patch.sounds) {
    out.sounds = { ...base.sounds };
    for (const k of Object.keys(patch.sounds)) out.sounds[k] = { ...base.sounds[k], ...patch.sounds[k] };
  }
  if (patch.soundCues) out.soundCues = { ...base.soundCues, ...patch.soundCues };
  return out;
}

// ---------------------------------------------------------------- init

async function init() {
  await loadBuiltinFonts();
  S.iconList = await window.host.listAssets('images');
  S.audioList = (await window.host.listAssets('audio')).filter((f) => /\.(ogg|wav|mp3)$/i.test(f));
  S.fontList = (await window.host.listAssets('fonts')).filter((f) => /\.(ttf|otf)$/i.test(f));
  S.audio.init();

  // export menus
  $('f-res').innerHTML = EXPORT_HEIGHTS.map((h) => `<option value="${h}">${heightToWidth(h)} × ${h}</option>`).join('');
  $('f-fps').innerHTML = EXPORT_FPS.map((f) => `<option value="${f}">${f} fps</option>`).join('');

  syncFormFromConfig();
  bindText('f-name', 'name', 'b1');
  bindText('f-charge', 'chargeLabel', 'b1');
  bindText('f-finale', 'finale', 'finale');
  $('f-intro').addEventListener('input', () => { S.cfg.introLines = $('f-intro').value; rebuild(); });
  $('f-intro').addEventListener('focus', () => maybeJump('b1'));
  $('f-bootlog').addEventListener('input', () => { S.cfg.bootLog = $('f-bootlog').value; rebuild(); });
  $('f-bootlog').addEventListener('focus', () => maybeJump('b1'));
  $('f-tags').addEventListener('change', () => { S.cfg.introTags = $('f-tags').checked; rebuild(); });

  bindPhase('p1');
  bindPhase('p2');
  bindPhase('p3');

  $('btn-add-system').addEventListener('click', () => {
    if (S.cfg.systems.length >= 12) return;
    S.cfg.systems.push({ label: '', status: 'ONLINE' });
    ui.renderSystemsList();
    rebuild();
    const rows = $('systems-list').querySelectorAll('.sys-label');
    rows[rows.length - 1]?.focus();
  });

  // HUD controls
  $('hud-nav').addEventListener('change', () => { S.cfg.hud.nav = $('hud-nav').value; maybeJump('b3'); });
  $('hud-reticle').addEventListener('change', () => { S.cfg.hud.reticle = $('hud-reticle').value; maybeJump('b3'); });
  $('btn-nav-seed').addEventListener('click', () => {
    S.cfg.hud.navSeed = Math.floor(Math.random() * 100);
    $('nav-seed-val').textContent = `#${S.cfg.hud.navSeed}`;
    maybeJump('b3');
  });
  $('btn-widget-dice').addEventListener('click', (e) => {
    e.preventDefault();
    const pool = Object.keys(WIDGETS).filter((w) => w !== 'none');
    const shuffled = [...pool].sort(() => Math.random() - 0.5);
    S.cfg.hud.slots = S.cfg.hud.slots.map((_, i) => shuffled[i]);
    ui.renderHudControls();
    maybeJump('b3');
  });

  // emblem picker
  $('btn-emblem').addEventListener('click', openPicker);
  $('picker-close').addEventListener('click', () => $('picker').classList.add('hidden'));
  $('picker').addEventListener('click', (e) => { if (e.target === $('picker')) $('picker').classList.add('hidden'); });
  $('picker-search').addEventListener('input', (e) => { pickerSetAll(false); renderPickerGrid(e.target.value); });
  $('picker-all').addEventListener('click', pickerToggleAll);
  $('picker-grid').addEventListener('scroll', pickerScrollMore);

  // font picker
  $('btn-font-display').addEventListener('click', () => openFontPicker('fontDisplay'));
  $('btn-font-mono').addEventListener('click', () => openFontPicker('fontMono'));
  $('font-close').addEventListener('click', () => $('font-picker').classList.add('hidden'));
  $('font-picker').addEventListener('click', (e) => { if (e.target === $('font-picker')) $('font-picker').classList.add('hidden'); });
  $('font-search').addEventListener('input', (e) => renderFontGrid(e.target.value));
  $('font-grid').addEventListener('scroll', fontScrollMore);

  // sound
  $('f-sound').addEventListener('click', (e) => e.stopPropagation());
  $('f-sound').addEventListener('change', () => {
    S.cfg.sound = $('f-sound').checked;
    rebuild();
  });
  $('sound-close').addEventListener('click', () => $('sound-picker').classList.add('hidden'));
  $('sound-picker').addEventListener('click', (e) => { if (e.target === $('sound-picker')) $('sound-picker').classList.add('hidden'); });
  $('sound-search').addEventListener('input', (e) => renderSoundList(e.target.value));
  $('f-pitch').addEventListener('input', () => {
    S.cfg.soundPitch = Number($('f-pitch').value);
    $('f-pitch-val').textContent = `${S.cfg.soundPitch > 0 ? '+' : ''}${S.cfg.soundPitch} st`;
    rebuild();
  });

  // output
  $('f-res').addEventListener('change', () => { S.cfg.export.height = Number($('f-res').value); });
  $('f-fps').addEventListener('change', () => { S.cfg.export.fps = Number($('f-fps').value); });
  $('f-cinema-tone').addEventListener('input', () => {
    S.cfg.cinemaTone = Number($('f-cinema-tone').value);
    $('f-cinema-tone-val').textContent = `${Math.round(S.cfg.cinemaTone * 100)}%`;
    rebuild();
  });

  // topbar
  $('btn-surprise').addEventListener('click', async () => {
    S.cfg = surpriseConfig(S.iconList, S.audioList, S.fontList);
    await resolveSurpriseFonts(S.cfg);
    S.sched = buildSchedule(S.cfg);
    syncFormFromConfig();
    await loadEmblem(S.cfg.emblem);
    seek(0, true);
  });
  $('btn-help').addEventListener('click', () => $('help-modal').classList.remove('hidden'));
  $('help-close').addEventListener('click', () => $('help-modal').classList.add('hidden'));
  $('help-modal').addEventListener('click', (e) => { if (e.target === $('help-modal')) $('help-modal').classList.add('hidden'); });

  for (const id of ['link-topbar', 'link-footer', 'link-help', 'link-help-url']) {
    $(id).addEventListener('click', (e) => {
      e.preventDefault();
      window.host.openExternal('https://linktr.ee/reactorcore');
    });
  }

  // transport
  $('btn-play').addEventListener('click', () => (S.playing ? pause() : play()));
  canvas.addEventListener('click', () => (S.playing ? pause() : play()));
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !(e.target instanceof HTMLInputElement) && !(e.target instanceof HTMLTextAreaElement)) {
      e.preventDefault();
      S.playing ? pause() : play();
    }
  });

  const track = $('scrub-track');
  let scrubbing = false;
  const scrubTo = (e) => {
    const r = track.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width));
    seek(frac * S.sched.duration, S.playing);
  };
  track.addEventListener('mousedown', (e) => { scrubbing = true; scrubTo(e); });
  window.addEventListener('mousemove', (e) => { if (scrubbing) scrubTo(e); });
  window.addEventListener('mouseup', () => { scrubbing = false; });

  // export — dispatches to whichever format chip is selected in Section 07
  const EXPORTERS = {
    video: exportVideo, overlay: exportAlphaWebm, image: exportStills, html: exportHtml, lottie: exportLottie,
  };
  $('btn-export').addEventListener('click', () => EXPORTERS[S.exportFormat]());
  $('export-cancel').addEventListener('click', () => { S.exportCancelled = true; });
  $('export-done').addEventListener('click', () => $('export-modal').classList.add('hidden'));

  await loadEmblem(S.cfg.emblem);
  requestAnimationFrame(tick);

  // headless test mode
  const boot = await window.host.getBootInfo();
  if (boot.surprise) {
    S.cfg = surpriseConfig(S.iconList, S.audioList, S.fontList);
    await resolveSurpriseFonts(S.cfg);
    S.sched = buildSchedule(S.cfg);
    syncFormFromConfig();
    await loadEmblem(S.cfg.emblem);
  }
  if (boot.autoConfig) {
    try {
      S.cfg = mergeConfig(S.cfg, JSON.parse(boot.autoConfig));
      S.sched = buildSchedule(S.cfg);
      syncFormFromConfig();
      await loadEmblem(S.cfg.emblem);
    } catch {}
  }
  if (boot.autoExport) {
    await exportVideo(boot.autoExport);
    await window.host.quitApp();
    return;
  }
  if (boot.autoExportHtml) {
    await exportHtml(boot.autoExportHtml);
    await window.host.quitApp();
    return;
  }
  if (boot.autoExportStills) {
    await exportStills(boot.autoExportStills);
    await window.host.quitApp();
    return;
  }
  if (boot.autoExportAlpha) {
    await exportAlphaWebm(boot.autoExportAlpha);
    await window.host.quitApp();
    return;
  }
  if (boot.autoExportLottie) {
    await exportLottie(boot.autoExportLottie);
    await window.host.quitApp();
    return;
  }

  // screenshot-test helper: open a picker or scroll to a section
  if (boot.overlay === 'font') openFontPicker('fontDisplay');
  else if (boot.overlay === 'sound') ui.openSoundPicker('drone');
  else if (boot.overlay === 'emblem') openPicker();
  else if (boot.overlay === 'help') $('help-modal').classList.remove('hidden');
  else if (boot.overlay) {
    const el = document.querySelectorAll('details.group')[Number(boot.overlay) - 1];
    if (el) { el.open = true; el.scrollIntoView(); }
  }

  play(0);
}

init();
