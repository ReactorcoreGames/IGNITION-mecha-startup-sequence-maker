// Overlay pickers: emblem (icons), fonts, and sounds. Each registers its
// open* entry point into the `ui` registry so panel.js/app.js can call them
// without importing this module directly.

import { iconDisplayName } from './config.js';
import { S, $, ui, rebuild, jumpToCanonical, maybeJump, loadEmblem } from './state.js';
import { registerFontFile, prettyFontName } from './fonts.js';

// ---------------------------------------------------------------- emblem

let pickerAll = false;
let pickerShown = 0;
let pickerMatches = [];

function randomFeatured() {
  const n = Math.min(65, S.iconList.length);
  const picks = new Set();
  while (picks.size < n) picks.add(S.iconList[Math.floor(Math.random() * S.iconList.length)]);
  return [...picks];
}

export function openPicker() {
  $('picker').classList.remove('hidden');
  $('picker-search').value = '';
  pickerAll = false;
  renderPickerGrid('');
  $('picker-search').focus();
}

function pickerFilter(query) {
  const q = query.trim().toLowerCase();
  if (!q && !pickerAll) return randomFeatured();
  if (!q) return S.iconList;
  // search the cleaned name so author suffixes don't pollute results
  return S.iconList.filter((f) => iconDisplayName(f).includes(q));
}

export function renderPickerGrid(query) {
  const grid = $('picker-grid');
  grid.innerHTML = '';
  pickerMatches = pickerFilter(query);
  pickerShown = 0;
  $('picker-all').textContent = pickerAll ? '← RANDOM SAMPLE' : 'BROWSE ALL 4,000+';
  appendPickerChunk();
  // invite cell: make the full library discoverable from the sample view
  if (!pickerAll && !query.trim()) {
    const more = document.createElement('div');
    more.className = 'icon-cell more-cell';
    more.textContent = `+${(S.iconList.length - pickerMatches.length).toLocaleString()} more — browse or search`;
    more.title = 'Show the whole icon library';
    more.addEventListener('click', () => {
      pickerAll = true;
      renderPickerGrid('');
    });
    grid.appendChild(more);
  }
}

function appendPickerChunk() {
  const grid = $('picker-grid');
  const chunk = pickerMatches.slice(pickerShown, pickerShown + 250);
  pickerShown += chunk.length;
  for (const f of chunk) {
    const cell = document.createElement('div');
    cell.className = 'icon-cell' + (S.cfg.emblem === f ? ' selected' : '');
    const img = document.createElement('img');
    img.loading = 'lazy';
    img.src = `../assets/images/${encodeURIComponent(f)}`;
    img.title = iconDisplayName(f).replace(/-/g, ' ');
    cell.appendChild(img);
    cell.addEventListener('click', async () => {
      S.cfg.emblem = f;
      await loadEmblem(f);
      $('picker').classList.add('hidden');
      jumpToCanonical(S.sched.tl.b1.emblem, 0.2);
    });
    grid.appendChild(cell);
  }
}

// ---------------------------------------------------------------- fonts

let fontPickTarget = 'fontDisplay';
let fontShown = 0;
let fontMatches = [];

export function openFontPicker(target) {
  fontPickTarget = target;
  $('font-picker-title').textContent = target === 'fontDisplay' ? 'TITLE FONT' : 'TERMINAL FONT';
  $('font-picker').classList.remove('hidden');
  $('font-search').value = '';
  renderFontGrid('');
  $('font-search').focus();
}

export function renderFontGrid(query) {
  const grid = $('font-grid');
  grid.innerHTML = '';
  const q = query.trim().toLowerCase();
  fontMatches = S.fontList.filter((f) => !q || f.toLowerCase().includes(q));
  fontShown = 0;
  appendFontChunk();
}

async function appendFontChunk() {
  const grid = $('font-grid');
  const chunk = fontMatches.slice(fontShown, fontShown + 42);
  fontShown += chunk.length;
  for (const file of chunk) {
    const cell = document.createElement('div');
    cell.className = 'font-cell';
    const sample = document.createElement('div');
    sample.className = 'sample';
    sample.textContent = 'ARES-7 Ready';
    const nm = document.createElement('div');
    nm.className = 'fname';
    nm.textContent = prettyFontName(file);
    nm.title = prettyFontName(file);
    cell.append(sample, nm);
    grid.appendChild(cell);
    registerFontFile(file).then((fam) => {
      if (fam) {
        sample.style.fontFamily = `"${fam}"`;
        if (S.cfg[fontPickTarget] === fam) cell.classList.add('selected');
      }
    });
    cell.addEventListener('click', async () => {
      const fam = await registerFontFile(file);
      if (!fam) return;
      S.cfg[fontPickTarget] = fam;
      $('font-picker').classList.add('hidden');
      ui.syncLookUI();
      maybeJump('b1');
    });
  }
}

// scroll-to-load-more hooks (wired once by app.js)
export function pickerScrollMore() {
  const g = $('picker-grid');
  if (g.scrollTop + g.clientHeight > g.scrollHeight - 400 && pickerShown < pickerMatches.length) appendPickerChunk();
}
export function fontScrollMore() {
  const g = $('font-grid');
  if (g.scrollTop + g.clientHeight > g.scrollHeight - 400 && fontShown < fontMatches.length) appendFontChunk();
}
export function pickerSetAll(v) { pickerAll = v; }
export function pickerToggleAll() {
  pickerAll = !pickerAll;
  renderPickerGrid($('picker-search').value);
}

// ---------------------------------------------------------------- sounds

const SLOT_TITLES = { drone: 'POWER-UP DRONE', major: 'MAJOR EVENTS', beeps: 'QUICK BEEPS' };
let soundPickTarget = 'drone';

export function openSoundPicker(target) {
  soundPickTarget = target;
  $('sound-picker-title').textContent = SLOT_TITLES[target] || 'PICK A SOUND';
  $('sound-picker').classList.remove('hidden');
  $('sound-search').value = '';
  renderSoundList('');
  $('sound-search').focus();
}

export function renderSoundList(query) {
  const list = $('sound-list');
  list.innerHTML = '';
  const q = query.trim().toLowerCase();
  const matches = S.audioList.filter((f) => !q || f.toLowerCase().includes(q));
  for (const f of matches) {
    const row = document.createElement('div');
    row.className = 'sound-item' + (S.cfg.sounds[soundPickTarget].file === f ? ' selected' : '');
    const play = document.createElement('span');
    play.className = 'play';
    play.textContent = '▶';
    play.title = 'Preview';
    play.addEventListener('click', (e) => {
      e.stopPropagation();
      S.audio.previewSeed(f);
    });
    const nm = document.createElement('span');
    nm.textContent = f.replace(/\.(ogg|wav|mp3)$/i, '');
    row.append(play, nm);
    row.addEventListener('click', () => {
      S.cfg.sounds[soundPickTarget].file = f;
      $('sound-picker').classList.add('hidden');
      ui.renderSoundSlots();
      S.audio.previewSeed(f);
      rebuild();
    });
    list.appendChild(row);
  }
}

// register for other modules
ui.openPicker = openPicker;
ui.openFontPicker = openFontPicker;
ui.openSoundPicker = openSoundPicker;
