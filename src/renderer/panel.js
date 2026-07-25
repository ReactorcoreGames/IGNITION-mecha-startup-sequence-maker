// Left panel: form binding, chips/swatches, phase controls, HUD controls,
// sound slots, and full form↔config sync. Registers its entry points into
// the `ui` registry; opens pickers via the same registry (see pickers.js).

import {
  SWATCHES, BACKGROUNDS, EXPORT_FORMATS, WIDGETS, NAV_DOMAINS, RETICLES,
} from './config.js';
import {
  S, $, ui, rebuild, maybeJump, maybeJumpToLine, loadEmblem, drawEmblemThumb,
  applyAccentToEditor,
} from './state.js';
import { fontPretty } from './fonts.js';

// ---------------------------------------------------------------- color input
// Persistent hidden <input type=color>. It must NOT be re-rendered while its
// native dialog is open (the dialog closes itself), and it must sit near the
// ANY COLOR button — Chromium anchors the popup to the input's position.

const colorInput = document.createElement('input');
colorInput.type = 'color';
colorInput.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
if (document.readyState !== 'loading') document.body.appendChild(colorInput);
else document.addEventListener('DOMContentLoaded', () => document.body.appendChild(colorInput));
colorInput.addEventListener('input', async () => {
  S.cfg.accent = colorInput.value;
  applyAccentToEditor();
  await loadEmblem(S.cfg.emblem);
  rebuild(); // live preview follows the drag; swatch row is NOT re-rendered here
});
colorInput.addEventListener('change', () => syncLookUI());

const cinemaColorInput = document.createElement('input');
cinemaColorInput.type = 'color';
cinemaColorInput.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;pointer-events:none;';
if (document.readyState !== 'loading') document.body.appendChild(cinemaColorInput);
else document.addEventListener('DOMContentLoaded', () => document.body.appendChild(cinemaColorInput));
cinemaColorInput.addEventListener('input', () => {
  S.cfg.cinemaColor = cinemaColorInput.value;
  rebuild();
});
cinemaColorInput.addEventListener('change', () => renderCinemaColorRow());

// ---------------------------------------------------------------- basics

export function bindText(id, key, jumpTo) {
  const el = $(id);
  el.value = S.cfg[key];
  el.addEventListener('input', () => {
    S.cfg[key] = el.value;
    rebuild();
  });
  if (jumpTo) el.addEventListener('focus', () => maybeJump(jumpTo));
}

export function renderSystemsList() {
  const wrap = $('systems-list');
  wrap.innerHTML = '';
  S.cfg.systems.forEach((sys, i) => {
    const row = document.createElement('div');
    row.className = 'sys-row';
    const lab = document.createElement('input');
    lab.className = 'sys-label';
    lab.value = sys.label;
    lab.maxLength = 22;
    lab.spellcheck = false;
    lab.placeholder = 'COMPONENT';
    lab.addEventListener('input', () => { sys.label = lab.value; rebuild(); });
    lab.addEventListener('focus', () => maybeJumpToLine(i));
    const st = document.createElement('input');
    st.className = 'sys-status';
    st.value = sys.status;
    st.maxLength = 12;
    st.spellcheck = false;
    st.placeholder = 'ONLINE';
    st.title = 'The word that slams in when this check passes';
    st.addEventListener('input', () => { sys.status = st.value; rebuild(); });
    st.addEventListener('focus', () => maybeJumpToLine(i));
    const del = document.createElement('button');
    del.className = 'sys-del';
    del.textContent = '✕';
    del.title = 'Remove';
    del.addEventListener('click', () => {
      if (S.cfg.systems.length <= 1) return;
      S.cfg.systems.splice(i, 1);
      renderSystemsList();
      rebuild();
    });
    row.append(lab, st, del);
    wrap.appendChild(row);
  });
}

// ---------------------------------------------------------------- look

export function renderChips() {
  const sw = $('swatch-row');
  sw.innerHTML = '';
  for (const color of SWATCHES) {
    const b = document.createElement('button');
    b.className = 'swatch' + (S.cfg.accent.toLowerCase() === color.toLowerCase() ? ' active' : '');
    b.style.background = color;
    b.title = color;
    b.addEventListener('click', async () => {
      S.cfg.accent = color;
      applyAccentToEditor();
      await loadEmblem(S.cfg.emblem);
      syncLookUI();
      rebuild();
    });
    sw.appendChild(b);
  }
  const isCustomAccent = !SWATCHES.some((c) => c.toLowerCase() === S.cfg.accent.toLowerCase());
  const custom = document.createElement('button');
  custom.className = 'any-color-btn' + (isCustomAccent ? ' custom-active' : '');
  custom.title = isCustomAccent ? `Custom color: ${S.cfg.accent}` : 'Open a full color picker';
  const dot = document.createElement('span');
  dot.className = 'active-dot';
  if (isCustomAccent) dot.style.background = S.cfg.accent;
  custom.append(dot, document.createTextNode('ANY COLOR…'));
  custom.addEventListener('click', () => {
    colorInput.value = /^#[0-9a-f]{6}$/i.test(S.cfg.accent) ? S.cfg.accent : '#ffb000';
    // anchor the native popup next to the button
    const r = custom.getBoundingClientRect();
    colorInput.style.left = `${Math.round(r.left)}px`;
    colorInput.style.top = `${Math.round(r.bottom)}px`;
    colorInput.click();
  });
  sw.appendChild(custom);

  const sc = $('stamp-chips');
  sc.innerHTML = '';
  for (const [key, label] of [['subtle', 'SUBTLE'], ['standard', 'STANDARD'], ['heavy', 'HEAVY']]) {
    const chip = document.createElement('button');
    chip.className = 'chip' + ((S.cfg.stamp || 'standard') === key ? ' active' : '');
    chip.textContent = label;
    chip.addEventListener('click', () => {
      S.cfg.stamp = key;
      renderChips();
      maybeJump('finale');
    });
    sc.appendChild(chip);
  }
}

export function renderBgChips() {
  const bc = $('bg-chips');
  bc.innerHTML = '';
  for (const [key, bg] of Object.entries(BACKGROUNDS)) {
    const chip = document.createElement('button');
    chip.className = 'chip' + (S.cfg.background === key ? ' active' : '');
    const dot = document.createElement('span');
    dot.className = 'dot';
    dot.style.background = bg.chroma || '#0a0d13';
    dot.style.border = '1px solid #333';
    chip.append(dot, document.createTextNode(bg.label));
    chip.addEventListener('click', () => {
      S.cfg.background = key;
      renderBgChips();
    });
    bc.appendChild(chip);
  }
}

// dedicated colorize swatches: a true pure white (unlike SWATCHES' softened
// #eef3f8, meant for the video accent, not a flat backdrop tint) + the same
// hues as SWATCHES minus its duplicate near-white/near-black entries.
const CINEMA_SWATCHES = [
  '#ffffff', '#ff3b30', '#ff8a00', '#ffb000', '#ffe32b', '#3aff6e',
  '#38e1ff', '#57aaff', '#9d5cff', '#ff4fd8', '#a05a2c',
];

export function renderCinemaColorRow() {
  const row = $('cinema-color-row');
  row.innerHTML = '';
  const none = document.createElement('button');
  none.className = 'chip' + (S.cfg.cinemaColor ? '' : ' active');
  none.textContent = 'NONE (GREY)';
  none.title = 'No colorize — a neutral grey background, tone slider only';
  none.addEventListener('click', () => {
    S.cfg.cinemaColor = null;
    renderCinemaColorRow();
    rebuild();
  });
  row.appendChild(none);
  for (const color of CINEMA_SWATCHES) {
    const b = document.createElement('button');
    b.className = 'swatch' + (S.cfg.cinemaColor?.toLowerCase() === color.toLowerCase() ? ' active' : '');
    b.style.background = color;
    b.title = color;
    b.addEventListener('click', () => {
      S.cfg.cinemaColor = color;
      renderCinemaColorRow();
      rebuild();
    });
    row.appendChild(b);
  }
  const isCustomCinema = !!S.cfg.cinemaColor && !CINEMA_SWATCHES.some((c) => c.toLowerCase() === S.cfg.cinemaColor.toLowerCase());
  const custom = document.createElement('button');
  custom.className = 'any-color-btn' + (isCustomCinema ? ' custom-active' : '');
  custom.title = isCustomCinema ? `Custom color: ${S.cfg.cinemaColor}` : 'Open a full color picker';
  const dot = document.createElement('span');
  dot.className = 'active-dot';
  if (isCustomCinema) dot.style.background = S.cfg.cinemaColor;
  custom.append(dot, document.createTextNode('ANY COLOR…'));
  custom.addEventListener('click', () => {
    cinemaColorInput.value = /^#[0-9a-f]{6}$/i.test(S.cfg.cinemaColor || '') ? S.cfg.cinemaColor : '#ffb000';
    const r = custom.getBoundingClientRect();
    cinemaColorInput.style.left = `${Math.round(r.left)}px`;
    cinemaColorInput.style.top = `${Math.round(r.bottom)}px`;
    cinemaColorInput.click();
  });
  row.appendChild(custom);
}

export function renderFormatChips() {
  const fc = $('format-chips');
  fc.innerHTML = '';
  for (const [key, fmt] of Object.entries(EXPORT_FORMATS)) {
    const chip = document.createElement('button');
    chip.className = 'chip' + (S.exportFormat === key ? ' active' : '');
    chip.textContent = fmt.label;
    chip.addEventListener('click', () => {
      S.exportFormat = key;
      renderFormatChips();
    });
    fc.appendChild(chip);
  }
  const showResFps = S.exportFormat === 'video' || S.exportFormat === 'overlay';
  $('export-res-fps-row').style.display = showResFps ? '' : 'none';
  $('export-format-note').textContent = EXPORT_FORMATS[S.exportFormat].note;
}

export function syncLookUI() {
  renderChips();
  renderBgChips();
  renderCinemaColorRow();
  renderFormatChips();
  $('btn-font-display').textContent = fontPretty(S.cfg.fontDisplay);
  $('btn-font-mono').textContent = fontPretty(S.cfg.fontMono);
}

// ---------------------------------------------------------------- phases

export function bindPhase(key) {
  const onEl = $(`${key}-on`);
  const spEl = $(`${key}-speed`);
  const valEl = $(`${key}-speed-val`);
  onEl.checked = S.cfg.phases[key].on;
  spEl.value = S.cfg.phases[key].speed;
  valEl.textContent = `×${Number(S.cfg.phases[key].speed).toFixed(1)}`;
  onEl.addEventListener('click', (e) => e.stopPropagation());
  onEl.addEventListener('change', () => {
    const others = ['p1', 'p2', 'p3'].filter((k) => k !== key);
    if (!onEl.checked && !others.some((k) => S.cfg.phases[k].on)) {
      onEl.checked = true; // never allow zero phases
      return;
    }
    S.cfg.phases[key].on = onEl.checked;
    rebuild();
  });
  spEl.addEventListener('input', () => {
    S.cfg.phases[key].speed = Number(spEl.value);
    valEl.textContent = `×${Number(spEl.value).toFixed(1)}`;
    rebuild();
  });
}

// ---------------------------------------------------------------- HUD

export function fillSelect(el, options, value) {
  el.innerHTML = '';
  for (const [k, label] of Object.entries(options)) {
    const o = document.createElement('option');
    o.value = k;
    o.textContent = label;
    el.appendChild(o);
  }
  el.value = value;
}

export function renderHudControls() {
  fillSelect($('hud-nav'), NAV_DOMAINS, S.cfg.hud.nav);
  fillSelect($('hud-reticle'), RETICLES, S.cfg.hud.reticle);
  $('nav-seed-val').textContent = `#${S.cfg.hud.navSeed ?? 0}`;
  const grid = $('slot-grid');
  grid.innerHTML = '';
  const names = ['LEFT 1', 'LEFT 2', 'RIGHT 1', 'RIGHT 2', 'RIGHT 3', 'RIGHT 4'];
  const widgetOptions = Object.fromEntries(
    Object.entries(WIDGETS).sort(([ka, a], [kb, b]) => (ka === 'none' ? -1 : kb === 'none' ? 1 : a.localeCompare(b)))
  );
  S.cfg.hud.slots.forEach((wid, i) => {
    const label = document.createElement('label');
    const span = document.createElement('span');
    span.textContent = names[i];
    const sel = document.createElement('select');
    fillSelect(sel, widgetOptions, wid);
    sel.addEventListener('change', () => {
      S.cfg.hud.slots[i] = sel.value;
      maybeJump('b3');
    });
    label.append(span, sel);
    grid.appendChild(label);
  });
}

// ---------------------------------------------------------------- sound

const SLOT_META = {
  drone: { label: 'POWER-UP DRONE', tip: 'Looped and pitch-ramped under the whole video' },
  major: { label: 'MAJOR EVENTS', tip: 'Power-on, big reveals, and the finale stamp' },
  beeps: { label: 'QUICK BEEPS', tip: 'Typing blips and checklist confirmations' },
};
export { SLOT_META };

// major sub-cues: label + tip + cfg.soundCues key
const MAJOR_CUES = [
  { key: 'majorP1', label: 'P1 initial start', tip: 'Plays at power-on, the very start of the video' },
  { key: 'majorP2', label: 'P2 final confirm', tip: 'Plays under the finale stamp impact' },
];

// beeps sub-cues: label + tip + cfg.soundCues key
const BEEP_CUES = [
  { key: 'beepsEmblem', label: 'Beep on P1 emblem sweep', tip: 'Plays a quick beep when the emblem ring sweep finishes' },
  { key: 'beepsName', label: 'Beep on P1 name reveal', tip: 'Plays a quick beep when the machine name slams in' },
  { key: 'beepsIntro', label: 'Beep per P1 intro line', tip: 'Plays a quick beep as each intro line types in' },
  { key: 'beepsCheck', label: 'Beep per P2 system check', tip: "Plays a quick beep when each system's status stamp lands" },
  { key: 'beepsHud', label: 'HUD assembly beeps P3', tip: 'Plays quick beeps as the compass/environment tape and widget groups fly in' },
  { key: 'beepsPing', label: 'Final ready ping P3', tip: 'Plays a slow beep when the HUD finishes assembling and the reticle settles' },
];

function mkToggleRow(id, label, tip, checked, onChange) {
  const row = document.createElement('label');
  row.className = 'toggle-row';
  row.title = tip;
  const box = document.createElement('input');
  box.type = 'checkbox';
  box.id = id;
  box.checked = checked;
  box.addEventListener('change', () => onChange(box.checked));
  const span = document.createElement('span');
  span.textContent = label;
  row.append(box, span);
  return row;
}

export function renderSoundSlots() {
  const wrap = $('sound-slots');
  wrap.innerHTML = '';
  for (const key of ['drone', 'major', 'beeps']) {
    const slot = S.cfg.sounds[key];
    const box = document.createElement('div');
    box.className = 'sound-slot';
    box.title = SLOT_META[key].tip;

    const head = document.createElement('div');
    head.className = 'slot-head';
    const lbl = document.createElement('span');
    lbl.textContent = SLOT_META[key].label;
    head.append(lbl);

    const row = document.createElement('div');
    row.className = 'slot-row';
    const pick = document.createElement('button');
    pick.className = 'font-btn grow';
    pick.textContent = (slot.file || 'choose…').replace(/\.(ogg|wav|mp3)$/i, '');
    pick.title = 'Choose the sample for this role';
    pick.addEventListener('click', () => ui.openSoundPicker(key));
    const prev = document.createElement('button');
    prev.className = 'mini-btn';
    prev.textContent = '▶';
    prev.title = 'Preview';
    prev.addEventListener('click', () => S.audio.previewSeed(slot.file));
    const dice = document.createElement('button');
    dice.className = 'mini-btn';
    dice.textContent = '🎲';
    dice.title = 'Random sample';
    dice.addEventListener('click', () => {
      slot.file = S.audioList[Math.floor(Math.random() * S.audioList.length)];
      renderSoundSlots();
      S.audio.previewSeed(slot.file);
      rebuild();
    });
    row.append(pick, prev, dice);

    const volRow = document.createElement('div');
    volRow.className = 'slot-row';
    const vol = document.createElement('input');
    vol.type = 'range';
    vol.className = 'vol';
    vol.min = '0'; vol.max = '2'; vol.step = '0.05';
    vol.value = slot.vol ?? 1;
    vol.title = 'Volume for this sound';
    const volVal = document.createElement('b');
    volVal.style.cssText = 'font-family:ShareTechMono;font-size:12px;color:var(--accent);min-width:42px;text-align:right;font-weight:normal;';
    volVal.textContent = `${Math.round((slot.vol ?? 1) * 100)}%`;
    vol.addEventListener('input', () => {
      slot.vol = Number(vol.value);
      volVal.textContent = `${Math.round(slot.vol * 100)}%`;
      rebuild();
    });
    volRow.append(vol, volVal);

    box.append(head, row, volRow);
    if (key === 'drone') {
      box.append(mkToggleRow('f-drone-on', 'Enabled', 'Master on/off for the power-up drone', slot.on !== false, (checked) => {
        slot.on = checked;
        rebuild();
      }));
    }
    if (key === 'major') {
      for (const cue of MAJOR_CUES) {
        box.append(mkToggleRow(`f-${cue.key}`, cue.label, cue.tip, S.cfg.soundCues[cue.key] !== false, (checked) => {
          S.cfg.soundCues[cue.key] = checked;
          rebuild();
        }));
      }
    }
    if (key === 'beeps') {
      for (const cue of BEEP_CUES) {
        box.append(mkToggleRow(`f-${cue.key}`, cue.label, cue.tip, S.cfg.soundCues[cue.key] !== false, (checked) => {
          S.cfg.soundCues[cue.key] = checked;
          rebuild();
        }));
      }
    }
    wrap.appendChild(box);
  }
}

export function syncSoundUI() {
  renderSoundSlots();
  $('f-pitch').value = S.cfg.soundPitch;
  $('f-pitch-val').textContent = `${S.cfg.soundPitch > 0 ? '+' : ''}${S.cfg.soundPitch} st`;
  $('f-sound').checked = S.cfg.sound;
}

// ---------------------------------------------------------------- sync all

export function syncFormFromConfig() {
  $('f-name').value = S.cfg.name;
  $('f-intro').value = S.cfg.introLines;
  $('f-tags').checked = S.cfg.introTags !== false;
  $('f-bootlog').value = S.cfg.bootLog;
  $('f-charge').value = S.cfg.chargeLabel;
  $('f-finale').value = S.cfg.finale;
  ['p1', 'p2', 'p3'].forEach((k) => {
    $(`${k}-on`).checked = S.cfg.phases[k].on;
    $(`${k}-speed`).value = S.cfg.phases[k].speed;
    $(`${k}-speed-val`).textContent = `×${Number(S.cfg.phases[k].speed).toFixed(1)}`;
  });
  $('f-res').value = String(S.cfg.export.height);
  $('f-fps').value = String(S.cfg.export.fps);
  $('f-cinema-tone').value = String(S.cfg.cinemaTone ?? 0);
  $('f-cinema-tone-val').textContent = `${Math.round((S.cfg.cinemaTone ?? 0) * 100)}%`;
  renderSystemsList();
  renderHudControls();
  syncLookUI();
  syncSoundUI();
  applyAccentToEditor();
  drawEmblemThumb();
}

// register for other modules
ui.syncLookUI = syncLookUI;
ui.renderSoundSlots = renderSoundSlots;
ui.renderHudControls = renderHudControls;
ui.renderSystemsList = renderSystemsList;
ui.syncFormFromConfig = syncFormFromConfig;
