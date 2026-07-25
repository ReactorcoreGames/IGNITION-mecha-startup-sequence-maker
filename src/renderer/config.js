// Themes/presets, color math, default config, and the "surprise me" generator.

// ---------------------------------------------------------------- color math

export function hexRgb(h) {
  const n = parseInt(h.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgbHex = (r, g, b) =>
  '#' + [r, g, b].map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('');

function rgbHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
    else if (max === g) h = ((b - r) / d + 2) / 6;
    else h = ((r - g) / d + 4) / 6;
  }
  return [h, s, l];
}
function hslRgb(h, s, l) {
  h = ((h % 1) + 1) % 1;
  if (s === 0) { const v = l * 255; return [v, v, v]; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    t = ((t % 1) + 1) % 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [f(h + 1 / 3) * 255, f(h) * 255, f(h - 1 / 3) * 255];
}
const luminance = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

// Resolve the full look from config: accent color drives everything, and a
// dark accent automatically flips the video into a bright "light mode".
export function makeTheme(cfg) {
  const picked = cfg.accent || '#ffb000';
  let [r, g, b] = hexRgb(picked);
  let [h, s, l] = rgbHsl(r, g, b);
  let lum = luminance(r, g, b);
  const light = lum < 0.28; // dark ink → paper-bright background
  // mid-dark picks (e.g. brown) stay in dark mode but would look muddy —
  // lift their lightness for drawing while keeping the hue
  if (!light && lum < 0.45 && l < 0.55) {
    [r, g, b] = hslRgb(h, s, 0.55);
    [h, s, l] = rgbHsl(r, g, b);
    lum = luminance(r, g, b);
  }
  const accent = rgbHex(r, g, b);

  // cinema background tone/colorize controls: independent of the accent hue
  // used everywhere else, so only `bg` is affected — never accent/bright/grid.
  // `cinemaTone` biases lightness symmetrically around each mode's default.
  // `cinemaColor` (optional hex): unset means a true neutral grey background
  // (0 saturation, NOT the accent's own hue) — a predictable "no color"
  // baseline distinct from "tinted by a chosen color." Set it to colorize,
  // including for greyscale accents (black/white/grey) which have no hue of
  // their own to inherit.
  const cinemaTone = Math.max(-1, Math.min(1, cfg.cinemaTone || 0));
  let bgH = 0, bgS = 0;
  if (cfg.cinemaColor) {
    const [cr, cg, cb] = hexRgb(cfg.cinemaColor);
    const [ch, cs] = rgbHsl(cr, cg, cb);
    bgH = ch; bgS = cs;
  }

  let bg, bright, grid;
  if (light) {
    const bgL = Math.max(0.7, Math.min(1, 0.93 + cinemaTone * 0.27));
    const sat = Math.min(0.55, bgS);
    const [br, bgg, bb] = hslRgb(bgH, sat, bgL);
    bg = rgbHex(br, bgg, bb);
    const [dr, dg, db] = hslRgb(h, Math.min(0.6, s), Math.min(0.22, l));
    bright = rgbHex(dr, dg, db);
    grid = `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},0.10)`;
  } else {
    const bgL = Math.max(0, Math.min(0.3, 0.045 + cinemaTone * 0.255));
    const sat = Math.min(0.7, bgS);
    const [br, bgg, bb] = hslRgb(bgH, sat, bgL);
    bg = rgbHex(br, bgg, bb);
    const [pr, pg, pb] = hslRgb(h, Math.max(0.25, s * 0.55), 0.88);
    bright = rgbHex(pr, pg, pb);
    grid = `rgba(${Math.round(r)},${Math.round(g)},${Math.round(b)},0.05)`;
  }
  const [ar, ag, ab] = hslRgb(h + 0.05, Math.min(1, s * 1.05), Math.min(0.75, l * 1.15));
  return {
    accent,
    accent2: rgbHex(ar, ag, ab),
    bright,
    bg,
    grid,
    light,
    displayFont: cfg.fontDisplay || 'Nulshock',
    monoFont: cfg.fontMono || 'ShareTechMono',
  };
}

// GUI-only accent: same hue/saturation as the video's picked accent, but
// always legible on the editor's dark panel — decoupled from makeTheme's
// light/dark video-flip so a black/dark accent doesn't wash out the app UI.
export function makeEditorAccent(cfg) {
  const picked = cfg.accent || '#ffb000';
  const [r, g, b] = hexRgb(picked);
  let [h, s] = rgbHsl(r, g, b);
  if (s < 0.05) h = 0.11; // greyscale picks (black/white/grey) fall back to amber
  const [ar, ag, ab] = hslRgb(h, Math.max(0.75, s), 0.56);
  const [brr, brg, brb] = hslRgb(h, Math.max(0.65, s), 0.8);
  return { accent: rgbHex(ar, ag, ab), bright: rgbHex(brr, brg, brb) };
}

// quick-pick swatches: ROYGBIV + brown, white, black, plus the classics
export const SWATCHES = [
  '#ff3b30', '#ff8a00', '#ffb000', '#ffe32b', '#3aff6e', '#38e1ff', '#57aaff', '#9d5cff',
  '#ff4fd8', '#a05a2c', '#eef3f8', '#15181c',
];

export const BACKGROUNDS = {
  dark: { label: 'CINEMA', chroma: null },
  green: { label: 'GREEN SCREEN', chroma: '#00d800' },
  blue: { label: 'BLUE SCREEN', chroma: '#0032e0' },
  magenta: { label: 'MAGENTA SCREEN', chroma: '#ff00ff' },
};

// export format chip row (Section 07) — order is display order
export const EXPORT_FORMATS = {
  video: {
    label: 'VIDEO',
    note: 'Standard 16:9 MP4 video, for ingame video textures, video/stream intros, green screen overlays, video sharing, etc.',
  },
  overlay: {
    label: 'OVERLAY',
    note: 'WebM video with transparent background alpha channel — for OBS/Vtuber compositing, no green screen needed.',
  },
  image: {
    label: 'IMAGE',
    note: '3 PNG still images of each phase at their most complete state — for galleries, wallpapers, textures, reference, etc.',
  },
  html: {
    label: 'HTML',
    note: 'Folder with HTML/CSS/JS + assets, autoplay once — for websites, game engines, CodePen galleries, etc.',
  },
  lottie: {
    label: 'LOTTIE/JSON',
    note: 'Bodymovin/Lottie JSON — import into After Effects to customize, or drop straight into any Lottie player (web, mobile, Figma), with reduced/missing features.',
  },
};

// fonts registered at startup (pickers can register any other file on demand)
export const FONT_FILES = [
  ['Nulshock', 'Nulshock Bd.otf'],
  ['Iceland', 'Iceland-Regular.ttf'],
  ['Audiowide', 'Audiowide-Regular.ttf'],
  ['OperationNapalm', 'OperationNapalm-Regular.ttf'],
  ['EuroStyle', 'EuroStyle Normal.ttf'],
  ['Oxanium', 'Oxanium-Bold.ttf'],
  ['OxaniumSemi', 'Oxanium-SemiBold.ttf'],
  ['ShareTechMono', 'ShareTechMono-Regular.ttf'],
  ['UAVOSD', 'UAV-OSD-Mono.ttf'],
  ['SGA2', 'SGA2.ttf'],
];

// game-icons.net author suffixes — stripped from names for search/display
export const ICON_AUTHORS = [
  'lorc', 'delapouite', 'john-colburn', 'felbrigg', 'john-redman', 'carl-olsen', 'sbed',
  'priorblue', 'willdabeast', 'viscious-speed', 'lord-berandas', 'irongamer', 'heavenlydog',
  'lucas', 'faithtoken', 'skoll', 'andymeneely', 'cathelineau', 'kier-heyl', 'aussiesim',
  'sparker', 'zeromancer', 'rihlsul', 'quoting', 'guard13007', 'darkzaitzev', 'spencerdub',
  'generalace135', 'zajkonur', 'catsu', 'starseeker', 'pepijn-poolman', 'pierre-leducq',
  'caro-asercion',
];
export function iconDisplayName(file) {
  let n = file.replace(/\.png$/i, '');
  for (const a of ICON_AUTHORS) {
    if (n.endsWith('-' + a)) { n = n.slice(0, -(a.length + 1)); break; }
  }
  return n;
}

// HUD widget catalog (ids → labels; draw code lives in draw.js)
export const WIDGETS = {
  none: '— empty —',
  gauges: 'Power bars',
  arcgauge: 'Arc gauge',
  numeric: 'Numeric readout',
  clock: 'Mission clock',
  datalink: 'Datalink signal',
  scope: 'Waveform scope',
  telemetry: 'Telemetry hex',
  spotlight: 'Subsystem spotlight',
  minilist: 'Subsystem list',
  spectrum: 'Frequency spectrum',
  statusgrid: 'Status grid',
  radar: 'Radar sweep',
  orbit: 'Orbital tracker',
  starmap: 'Star map',
  targets: 'Target list',
  glyphs: 'Alien glyph feed',
  dna: 'DNA sequencer',
  heatmap: 'Heat map',
  network: 'Network topology',
  globe: 'Globe projection',
  energycore: 'Energy core',
  plasma: 'Plasma field',
  pulsewave: 'Pulse monitor',
  barcode: 'Data barcode',
  hexgrid: 'Hex grid',
  keypad: 'Keypad input',
  schematic: 'Schematic trace',
  commslog: 'Comms log',
  encrypted: 'Encrypted burst',
  quantumfoam: 'Quantum foam',
  collision: 'Particle collider',
  spiral: 'Log spiral',
  entangle: 'Entanglement',
  anomaly: 'Subspace anomaly',
  biorhythm: 'Bio-rhythm',
  systemtree: 'System tree',
  dataflow: 'Data flow',
};
// Lottie/JSON export compatibility. LOTTIE_DROP widgets are per-cell/glyph
// hash-flicker, shadowBlur-glow-dependent, or continuously-redrawn procedural
// line shapes that don't reduce to clean shape+keyframe descriptions — see
// lottie-widgets.js. Auto-substituted with a LOTTIE_OK widget at export time,
// never mutating the user's cfg (see exporter-lottie.js substitution pass).
// LOTTIE_OK is derived (not hand-listed) so the partition automatically stays
// exhaustive as widgets are added/removed — 23 as of this writing.
//
// hexgrid/dna/biorhythm added to the drop set during the batched
// lottie-widgets-catalog.js pass (2026-07-23), reclassified from their
// original provisional LOTTIE_OK: hexgrid is a per-cell stepped-hash
// flicker grid (identical pattern to statusgrid, already dropped); dna is a
// per-row traveling wave with per-dot front/back z-order flips (no closed
// form for the whole strand, continuously redrawn like scope/plasma);
// biorhythm is 3 full-width traveling sine waveforms recomputed every frame
// (same bucket as the already-dropped scope/plasma). systemtree was
// borderline (static tree geometry + a per-node stepped-hash blink) but its
// structure is clean/static enough that it was flattened instead of
// dropped — see systemtreeLayers in lottie-widgets-catalog.js.
export const LOTTIE_DROP = new Set([
  'statusgrid', 'heatmap', 'telemetry', 'commslog', 'encrypted', 'barcode',
  'glyphs', 'quantumfoam', 'anomaly', 'energycore', 'spectrum', 'plasma',
  'scope', 'pulsewave', 'hexgrid', 'dna', 'biorhythm',
]);
export const LOTTIE_OK = Object.keys(WIDGETS).filter((w) => w !== 'none' && !LOTTIE_DROP.has(w));

// navigation instrument domains — each composes several HUD instruments
// (labels kept short so the dropdown never overflows the panel)
export const NAV_DOMAINS = {
  ground: 'Ground',
  sea: 'Sea',
  air: 'Air',
  space: 'Space',
  none: '— none —',
};
export const RETICLES = {
  classic: 'Classic',
  sonar: 'Sonar',
  chevron: 'Chevron',
  duplex: 'Duplex',
  delta: 'Delta',
  iris: 'Iris',
  cross: 'Cross',
  dot: 'Dot',
  arcs: 'Arcs',
  brackets: 'Brackets',
  hexsight: 'Hex',
  starburst: 'Star',
  none: '— none —',
};

// video export menus (heights keep 16:9 with even pixel counts for H.264)
export const EXPORT_HEIGHTS = [1080, 720, 480, 360, 240, 144];
export const EXPORT_FPS = [60, 45, 30, 20, 15, 10, 5];
export const heightToWidth = (h) => ({ 1080: 1920, 720: 1280, 480: 854, 360: 640, 240: 426, 144: 256 }[h] || Math.round(h * 16 / 9 / 2) * 2);

// {VER} in the boot log is replaced with the version from the intro lines
export const DEFAULT_BOOT_LOG = 'IGNITION BIOS 4.2 — COLD BOOT\nROM CHECK ............ OK\nCORE MEM 128TB ....... OK\nFIRMWARE {VER} LOADED\nAWAITING PILOT AUTH ... ██ GRANTED';

export function defaultConfig() {
  return {
    name: 'ARES-7',
    introLines: 'CLASS: ASSAULT-CLASS BATTLE FRAME\nPILOT: CMDR. V. KAINE\nVERSION: MK.IV',
    introTags: true,
    emblem: 'gear-hammer-lorc.png',
    bootLog: DEFAULT_BOOT_LOG,
    chargeLabel: 'PWR CELL CHARGE',
    systems: [
      { label: 'REACTOR CORE', status: 'ONLINE' },
      { label: 'NEURAL LINK', status: 'SYNCED' },
      { label: 'SERVO ACTUATORS', status: 'ONLINE' },
      { label: 'GYRO STABILIZERS', status: 'ONLINE' },
      { label: 'TARGETING ARRAY', status: 'CALIBRATED' },
      { label: 'COOLANT LOOP', status: 'STABLE' },
      { label: 'COMMS UPLINK', status: 'SECURE' },
      { label: 'WEAPON SYSTEMS', status: 'ARMED' },
    ],
    finale: 'ALL SYSTEMS NOMINAL',
    stamp: 'standard', // subtle | standard | heavy
    accent: '#ffb000',
    fontDisplay: 'Nulshock',
    fontMono: 'ShareTechMono',
    background: 'dark',
    cinemaTone: 0,
    cinemaColor: null,
    phases: { p1: { on: true, speed: 1 }, p2: { on: true, speed: 1 }, p3: { on: true, speed: 1 } },
    hud: {
      nav: 'ground',
      navSeed: 7,
      reticle: 'classic',
      slots: ['gauges', 'numeric', 'clock', 'spotlight', 'scope', 'datalink'],
    },
    sound: true,
    sounds: {
      drone: { file: 'caution_tut.ogg', on: true, vol: 1 },
      major: { file: 'reveal_brahum_long.ogg', on: true, vol: 1 },
      beeps: { file: 'caution_qiqi.ogg', on: true, vol: 1 },
    },
    soundCues: {
      majorP1: true,
      majorP2: true,
      beepsEmblem: true,
      beepsName: true,
      beepsIntro: true,
      beepsCheck: true,
      beepsHud: true,
      beepsPing: true,
    },
    soundPitch: 0,
    export: { height: 1080, fps: 60 },
  };
}

// helpers to pull structured info out of the free-form intro lines
export function parseIntroLines(cfg) {
  return (cfg.introLines || '')
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 6)
    .map((line) => {
      const i = line.indexOf(':');
      if (cfg.introTags !== false && i > 0 && i < 18) {
        return { label: line.slice(0, i).trim(), value: line.slice(i + 1).trim() };
      }
      return { label: null, value: line };
    });
}
export function introValue(cfg, idx) {
  const rows = parseIntroLines(cfg);
  return rows[idx] ? rows[idx].value : '';
}
export function versionText(cfg) {
  const rows = parseIntroLines(cfg);
  const v = rows.find((r) => r.label && /^VER/i.test(r.label));
  return v ? v.value : '';
}

// ---------------------------------------------------------------- surprise me

const R = (arr) => arr[Math.floor(Math.random() * arr.length)];

const NAMES = ['ARES', 'TITAN', 'VALKYRIE', 'GOLIATH', 'KESTREL', 'BASILISK', 'RONIN', 'ONI', 'HYDRA', 'NOMAD', 'WARDEN', 'TEMPEST', 'JUGGERNAUT', 'MANTIS', 'CERBERUS', 'FENRIR', 'RAIJIN', 'COLOSSUS', 'VULCAN', 'BANSHEE'];
const SUFFIXES = ['-1', '-3', '-7', '-9', '-X', '-01', ' MK.II', ' PRIME', '-ZERO', ''];

const ARCHETYPES = [
  {
    class: ['ASSAULT-CLASS BATTLE FRAME', 'HEAVY SIEGE MECH', 'RECON STRIKE FRAME', 'ARTILLERY PLATFORM', 'CQC DUELIST FRAME'],
    systems: [
      ['REACTOR CORE', 'ONLINE'], ['NEURAL LINK', 'SYNCED'], ['SERVO ACTUATORS', 'ONLINE'],
      ['GYRO STABILIZERS', 'ONLINE'], ['TARGETING ARRAY', 'CALIBRATED'], ['COOLANT LOOP', 'STABLE'],
      ['ARMOR PLATING', 'SEALED'], ['WEAPON SYSTEMS', 'ARMED'],
    ],
    emblems: ['gear-hammer-lorc.png', 'crossed-swords-lorc.png', 'dragon-head-lorc.png', 'rank-3-skoll.png', 'target-shot-lorc.png', 'mecha-head-delapouite.png', 'battle-mech-delapouite.png'],
    nav: ['ground'], reticle: ['classic', 'chevron', 'duplex', 'iris', 'starburst'],
  },
  {
    class: ['DEEP-RANGE EXPLORATION VESSEL', 'ORBITAL STRIKE CRUISER', 'LONG-HAUL FREIGHTER', 'STELLAR INTERCEPTOR'],
    systems: [
      ['FUSION DRIVE', 'ONLINE'], ['NAV COMPUTER', 'PLOTTED'], ['LIFE SUPPORT', 'NOMINAL'],
      ['SHIELD MATRIX', 'CHARGED'], ['SENSOR SUITE', 'SCANNING'], ['COMMS ARRAY', 'LINKED'],
      ['DOCKING CLAMPS', 'RELEASED'], ['THRUSTERS', 'READY'],
    ],
    emblems: ['rocket-lorc.png', 'ringed-planet-lorc.png', 'star-gate-delapouite.png', 'rocket-flight-lorc.png', 'radar-sweep-lorc.png'],
    nav: ['space', 'air'], reticle: ['sonar', 'arcs', 'dot', 'classic', 'none'],
  },
  {
    class: ['MAIN BATTLE TANK', 'HOVER ASSAULT PLATFORM', 'SIEGE CRAWLER'],
    systems: [
      ['TURBINE ENGINE', 'ONLINE'], ['TRACK DRIVES', 'ENGAGED'], ['TURRET RING', 'UNLOCKED'],
      ['AUTOLOADER', 'FED'], ['BALLISTIC COMPUTER', 'SOLVED'], ['SMOKE DISPENSERS', 'LOADED'],
      ['MAIN GUN', 'ARMED'],
    ],
    emblems: ['battle-tank-lorc.png', 'tank-lorc.png', 'crosshair-delapouite.png', 'explosive-materials-lorc.png'],
    nav: ['ground'], reticle: ['chevron', 'cross', 'brackets', 'delta'],
  },
  {
    class: ['QUANTUM MAINFRAME', 'COMBAT AI CORE', 'CITY CONTROL GRID', 'ORBITAL DEFENSE NETWORK'],
    systems: [
      ['POWER GRID', 'ONLINE'], ['CORE PROCESSORS', 'CLOCKED'], ['MEMORY BANKS', 'INDEXED'],
      ['FIREWALL', 'HARDENED'], ['NETWORK MESH', 'LINKED'], ['COOLING TOWERS', 'STABLE'],
      ['AI HEURISTICS', 'AWAKE'],
    ],
    emblems: ['processor-lorc.png', 'circuitry-lorc.png', 'cpu-shot-lorc.png', 'brain-lorc.png'],
    nav: ['none', 'ground'], reticle: ['none', 'sonar', 'hexsight', 'iris'],
  },
  {
    class: ['DEEP-SEA PRESSURE HULL', 'ABYSSAL SURVEY SUBMERSIBLE', 'NAVAL HUNTER-KILLER'],
    systems: [
      ['BALLAST TANKS', 'TRIMMED'], ['SONAR ARRAY', 'PINGING'], ['PRESSURE HULL', 'SEALED'],
      ['O2 SCRUBBERS', 'CYCLING'], ['PROP DRIVES', 'TURNING'], ['TORPEDO TUBES', 'FLOODED'],
      ['NAV GYRO', 'ALIGNED'],
    ],
    emblems: ['anchor-lorc.png', 'harpoon-trident-lorc.png', 'sperm-whale-delapouite.png', 'submarine-delapouite.png'],
    nav: ['sea'], reticle: ['sonar', 'arcs', 'duplex'],
  },
];

const PILOTS = ['CMDR. V. KAINE', 'LT. M. VOSS', 'CAPT. R. OKAMI', 'SGT. J. HALE', 'DR. E. MERIDIAN', 'ACE PILOT "GHOST"', 'CHIEF T. BRANDT', 'MAJ. K. SOLENNE'];
const VERSIONS = ['MK.I', 'MK.II', 'MK.IV', 'MK.VII', 'V2.1', 'V4.0', 'REV.9', 'PROTO-0'];
const FINALES = ['ALL SYSTEMS NOMINAL', 'ALL SYSTEMS GO', 'COMBAT READY', 'LAUNCH WHEN READY', 'FULLY OPERATIONAL'];

// HSV -> RGB (0-255). Used only by surpriseAccent: "brightness" (V, the max
// channel value) is a more direct dial than HSL lightness for keeping rolls
// vivid without drifting into washed-out or muddy territory.
function hsvRgb(h, s, v) {
  h = ((h % 1) + 1) % 1;
  const i = Math.floor(h * 6);
  const f = h * 6 - i;
  const p = v * (1 - s);
  const q = v * (1 - f * s);
  const t = v * (1 - (1 - f) * s);
  switch (i % 6) {
    case 0: return [v, t, p];
    case 1: return [q, v, p];
    case 2: return [p, v, t];
    case 3: return [p, q, v];
    case 4: return [t, p, v];
    default: return [v, p, q];
  }
}

// vivid accent roll: 50-100% saturation, brightness (max RGB channel)
// clamped to 30-225 out of 255 to cap off the too-dark and too-bright ends.
// Returns whether the pick is dark-ish, so cinema tone can bias accordingly.
function surpriseAccent() {
  const h = Math.random();
  const s = 0.5 + Math.random() * 0.5;
  const v = (30 + Math.random() * 195) / 255;
  const [r, g, b] = hsvRgb(h, s, v).map((c) => c * 255);
  const lum = luminance(r, g, b);
  return { hex: rgbHex(r, g, b), darkAccent: lum < 0.28 };
}

// cinema tone: dark-accent picks flip makeTheme into light/blueprint video
// mode (bright cinema bg), where tone in [0.7,1] clips flat white (makeTheme
// clamps bgL to <=1) so the useful range skews negative; bright-accent picks
// stay in dark video mode, where tone in [-1,-0.5] clips flat black (bgL
// clamped to >=0) so the useful range skews positive. Bias the roll toward
// each mode's non-clipping range instead of a flat -1..1 draw.
function surpriseCinemaTone(darkAccent) {
  return darkAccent
    ? -1 + Math.random() * 2     // light video mode: -1..+1
    : -0.4 + Math.random() * 1.4; // dark video mode: -0.4..+1
}

export function surpriseConfig(iconList, audioList, fontList) {
  const arch = R(ARCHETYPES);
  const sys = arch.systems.map(([l, s]) => ({ label: l, status: s }));
  if (Math.random() < 0.4 && sys.length > 6) sys.splice(2 + Math.floor(Math.random() * 3), 1);

  const widgetPool = Object.keys(WIDGETS).filter((w) => w !== 'none');
  const shuffled = [...widgetPool].sort(() => Math.random() - 0.5);
  const slots = shuffled.slice(0, 6);

  const base = defaultConfig();
  const pick = () => (audioList && audioList.length ? R(audioList) : null);
  const { hex: accent, darkAccent } = surpriseAccent();
  return {
    ...base,
    name: R(NAMES) + R(SUFFIXES),
    introLines: `CLASS: ${R(arch.class)}\nPILOT: ${R(PILOTS)}\nVERSION: ${R(VERSIONS)}`,
    emblem: iconList && iconList.length ? R(iconList) : 'gear-hammer-lorc.png',
    systems: sys,
    finale: R(FINALES),
    stamp: R(['standard', 'standard', 'heavy', 'subtle']),
    accent,
    cinemaColor: rgbHex(...hslRgb(Math.random(), Math.random(), Math.random())),
    cinemaTone: surpriseCinemaTone(darkAccent),
    // filenames, not registered font families yet — caller must resolve
    // via registerFontFile() (async) before using, same as `emblem`+loadEmblem
    fontDisplayFile: fontList && fontList.length ? R(fontList) : null,
    fontMonoFile: fontList && fontList.length ? R(fontList) : null,
    hud: { nav: R(arch.nav), navSeed: Math.floor(Math.random() * 100), reticle: R(arch.reticle), slots },
    sounds: {
      drone: { file: pick() || base.sounds.drone.file, on: true, vol: 1 },
      major: { file: pick() || base.sounds.major.file, on: true, vol: 1 },
      beeps: { file: pick() || base.sounds.beeps.file, on: true, vol: 1 },
    },
    soundPitch: Math.floor(Math.random() * 9) - 4,
  };
}