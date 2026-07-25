# IGNITION — working notes for Claude sessions

Offline Electron app that exports "mecha startup sequence" videos (three
beats: welcome → systems checklist → HUD) as MP4 for itch.io. The owner is a
solo game dev; the product goal is: **a layperson gets a result they're proud
of in ~10 minutes without reading anything**. Less-but-polished beats
complete-but-overwhelming — but "polished" includes steerable variety, so two
users' videos shouldn't look like copies. Read DECISIONS.md for rationale
history; keep appending significant decisions there. Current version:
**1.3.0** (package.json `version` — build_exe.bat prompts to bump it before
packaging).

## Architecture (vanilla ES modules, no bundler)

- `src/main.js` — Electron main; ffmpeg spawn (PNG pipe → H.264+AAC or, in
  alpha mode, VP9+Opus/WebM), asset dir listing, save dialog, HTML-export
  folder writing, stills-export folder writing. CLI flags for testing:
  `--autoexport out.mp4 [--config patch.json]` (headless MP4 export, then
  quits), `--autoexporthtml out_dir [--config patch.json]` (headless HTML
  export), `--autoexportstills out_dir [--config patch.json]` (headless PNG
  stills export), `--autoexportalpha out.webm [--config patch.json]`
  (headless alpha WebM export), `--screenshot ui.png`.
- `src/renderer/draw.js` — pure `renderFrame(ctx, cfg, tl, assets, tCanonical)`
  in a 1920×1080 design space; shared by preview and exporter. All animation
  is a function of canonical time; randomness via `hash(frame)`. Entry point
  + beats 1–2 (welcome, systems checklist).
  - `draw-util.js` — shared drawing helpers used across beats.
  - `draw-widgets.js` — the HUD widget catalog renderers (see Catalogs below).
  - `draw-hud.js` — beat 3 (HUD) composition: chrome, widget slots, nav
    domain, reticle.
- `src/renderer/engine.js` — `buildTimeline(cfg)` (canonical times + audio
  cues) and `buildSchedule(cfg)` (phase on/off + per-phase speed ×0.5–5,
  maps scaled "video time" ↔ canonical time; cues/scrub follow automatically).
- `src/renderer/audio.js` — signature-sound engine: three seed slots (drone /
  major events / quick beeps), each loaded from assets/audio with its own
  on/off + 0–200% volume, one shared ±7 st pitch knob. Loudness is normalized
  in-engine at decode time (loudest-window RMS → fixed target, peak-capped),
  so any user-dropped sample lands at a consistent perceived level — no
  offline preprocessing of assets/audio is needed. Same schedule() drives
  both live AudioContext (preview) and OfflineAudioContext (export → WAV →
  ffmpeg mux), so preview and export always sound identical.
- `src/renderer/config.js` — defaults, `makeTheme(cfg)` (video-facing accent
  → palette; dark accent auto-flips to light "blueprint" mode),
  `makeEditorAccent()` (**separate** GUI-only accent, always saturated/legible
  on the dark editor panel regardless of the video's theme — do not collapse
  this back into `makeTheme()`; on a black/near-black video accent the panel
  would wash out). Also: widget/reticle/nav-domain catalogs, surprise
  generator, icon author-suffix stripping.
- `src/renderer/app.js` — init + tick loop.
  - `state.js` — `S` state object, `ui` cross-module registry, playback.
    Cross-module calls go through `ui`, not direct imports between panel/
    pickers/exporter — keeps the module graph acyclic.
  - `panel.js` — left-panel form wiring, incl. Section 07's `FORMAT` chip row
    (`renderFormatChips()` — same chip-row pattern as Section 05's `bg-chips`/
    `cinema-color-row`; drives `S.exportFormat`, toggles the resolution/fps
    row's visibility, and swaps the section note text per format). Format
    selection is UI-only state (`S.exportFormat`, in `state.js`), not part of
    `cfg` — it does not persist across app restarts, unlike nothing else in
    the panel does either (see DECISIONS.md "Section 07 GUI integration").
    Section 05's `renderBgChips()`/`renderCinemaColorRow()` follow the same
    pattern for BACKGROUND/CINEMA TONE/CINEMA COLORIZE (palette choices, not
    export-format choices — moved out of Section 07 in the same DECISIONS.md
    entry).
  - `pickers.js` — emblem/font/sound/color picker UI.
  - `exporter.js` — MP4 *and* alpha-WebM export pipeline (talks to main.js
    over IPC). Both formats share one frame-render/PNG-pipe loop
    (`runExport()`); `exportAlphaWebm()` passes `cfg.export.alpha = true` on
    a local config copy — never mutates `S.cfg` — which `renderFrame`
    (`draw.js`) treats as a chroma-key mode for suppression purposes, then
    fills transparently instead of with a flat color. See DECISIONS.md
    "Alpha-channel WebM export" for why (and a decode-side gotcha worth
    reading before re-verifying alpha output with bare `ffmpeg -i`).
  - `exporter-html.js` / `export-html-template.js` — standalone HTML export
    (`{name}-html/` folder, name-prefixed to avoid silently clobbering a
    previous export dropped in the same parent folder: `export.html` +
    `export_assets/{js,images,fonts,audio}/` + sibling `export_config.json`).
    Copies the actual renderer modules verbatim into the bundle rather than
    reimplementing them; a distinct IPC path from the MP4 exporter
    (`pick-export-folder` + `export-html-write` in main.js) since it writes
    loose files, not a piped video stream. See DECISIONS.md "HTML export"
    entry for the details worth knowing before touching this (the `audio.js`
    base-path rewrite in particular).
  - `export-html-fonts.js` — trimmed `FontFace` loader bundled *into* the
    HTML export (lives with the other renderer modules, not the editor code);
    not used by the live app.
  - `exporter-stills.js` — PNG stills export (always all 3 phases, one
    settled frame each, flat into a picked folder, filenames prefixed with
    the sanitized project name — no `{name}-html/`-style subfolder bundling).
    Uses `buildTimeline(cfg)` directly, not `buildSchedule(cfg)`: phase
    on/off and per-phase speed don't apply to stills. See DECISIONS.md
    "PNG stills export" entry for how the 3 canonical timestamps were chosen.
  - `exporter-lottie.js` — Lottie/JSON export orchestration (widget
    compatibility substitution pass, asset/font gathering, phase→Bodymovin-doc
    assembly, `AudioEngine.renderWav` call, warning UI, IPC payload); writes
    into a `{name}-lottie/` folder for the same overwrite-avoidance reason as
    the HTML export. Pairs with `lottie-build.js` (Bodymovin JSON
    serialization primitives) and
    `lottie-widgets.js`/`lottie-widgets-nav.js`/`lottie-widgets-catalog.js`
    (per-widget/chrome layer builders). See DECISIONS.md and
    `export-implementation-checklist.md` item 4 for the full multi-session
    implementation log and gotchas (Bodymovin's front-to-back layer order,
    canonical-vs-precomp-local time, text-layer keyframe shape).
  - `fonts.js` — lazy font registration/loading for previews.

All 5 export formats (MP4, alpha WebM, PNG stills, HTML, Lottie/JSON) are
reachable from the GUI via Section 07's `FORMAT` chip row + a single topbar
**EXPORT** button (see `panel.js`/`app.js` above) — not just via the
`--autoexport*` CLI flags, which remain for headless/automated testing only.

## Catalogs (counts as of v1.3.0 — keep this in sync when adding entries)

- **Widgets**: 37, in `config.js` `WIDGETS` (rendered by `draw-widgets.js`).
  Phase III HUD has 2 left slots + 4 right slots.
- **Reticles**: 12, independent of nav domain.
- **Nav/environment domains**: 4 — Ground (compass), Sea (compass + depth
  gauge), Air (heading + altimeter tape + pitch-ladder horizon), Space (orbit
  tape + wireframe nav sphere + APO/PERI/VEL).
- **Sound seed slots**: 3 (drone / major / beeps).

## Known quirks

- ShareTechMono (a bundled UI font) lacks the "fi" ligature — avoid words
  like "field" in ShareTechMono-rendered strings (renders as "·eld").


## Dev workflow (Windows)

- `npm start` to run; **clear `ELECTRON_RUN_AS_NODE` first in this VSCode
  shell** (`$env:ELECTRON_RUN_AS_NODE = $null`) or Electron runs as plain Node.
- Verify visually, always: `npx electron . --autoexport out.mp4 --config
  patch.json`, then extract frames with `ffmpeg -ss T -i out.mp4 -frames:v 1
  f.png` and actually look at them. `--screenshot` for editor UI checks
  (`--overlay N` opens panel section N first, e.g. `--overlay 7` for
  Section 07 · OUTPUT's format chips — sections are 1-indexed top to bottom).
  Check audio with `ffmpeg -i out.mp4 -af volumedetect -f null NUL`.
  `test/ares-7-startup.mp4` is a standing default-config reference render
  (22.77s, ARES-7) kept in the repo for exactly this — reuse it for
  repeated reference-frame comparisons (e.g. Lottie export verification)
  instead of re-running `--autoexport` per frame; only regenerate it if the
  default config or default-config visuals actually change.
  For repeated reference-frame comparisons in one session (e.g. Lottie export
  verification against real render output), export the default-config
  reference video once to `test/ref.mp4` (`npx electron . --autoexport
  test/ref.mp4`, ~90s) and re-extract frames from it with `ffmpeg -ss` as
  needed, instead of re-running `--autoexport` for every frame — it's a
  throwaway scratch file (not committed), delete it when done with that
  verification pass.
- Package: `build_exe.bat` — installs deps on first run, prompts for a new
  version (Enter keeps current), then runs `npm run dist` →
  `dist/IGNITION-x.y.z-win.zip`. Re-running overwrites `dist/` entirely.
  After packaging, smoke-test `dist/win-unpacked/IGNITION.exe --autoexport`.
  (winCodeSign cache was fixed manually once; it persists in
  %LOCALAPPDATA%.)
- Not currently a git repository. If/when one is initialized,
  `package-lock.json` should be committed alongside `package.json` (pins the
  resolved dependency tree for reproducible installs).

## Assets

- `assets/images` — ~4,180 icons from game-icons.net (CC BY 3.0 — keep
  CREDITS.txt).
- `assets/fonts` — 285 free fonts, incl. SGA2.ttf (alien glyphs, used by the
  "Alien glyph feed" widget).
- `assets/audio` — ~524 CC0 UI sounds (seed material for the 3 sound slots).
- No `assets/masks` — removed by the owner; mask-layer idea dropped (see
  DECISIONS.md).
- `promo/` — screenshots + store art, bundled into the release zip via
  electron-builder `extraFiles` alongside README.md/guide.md/promo.md/
  CREDITS.txt.

## Release checklist

1. Verify the change via export/screenshot (see Dev workflow) before
   packaging — don't ship unverified changes.
2. If `promo/` screenshots or `promo.md` copy are stale relative to current
   UI/features, refresh them first (ask the owner if unsure).
3. Run `build_exe.bat`, bump the version when prompted.
4. Smoke-test `dist/win-unpacked/IGNITION.exe --autoexport`.
5. Append a dated entry to DECISIONS.md for significant changes.
