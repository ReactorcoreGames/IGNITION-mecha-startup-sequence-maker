# DECISIONS

Significant design decisions, in roughly the order they were made. Append new
entries at the bottom; don't rewrite history, but feel free to prune entries
that later ones fully supersede (e.g. a feature added then removed) — note
the removal instead of leaving a dangling reference.

## Stack: Electron + vanilla JS + Canvas 2D, no build step
Chosen for one reason above all: the preview and the exported video must be
*pixel-identical*, and Chromium's canvas gives one rendering engine for both.
Vanilla ES modules (no framework, no bundler) keep the whole app inspectable
and the dependency surface tiny — the only runtime dependency is
`ffmpeg-static` for encoding.

## One deterministic render function
`renderFrame(ctx, cfg, timeline, assets, t)` is a pure function of time.
The live preview calls it from `requestAnimationFrame`; the exporter steps it
frame-by-frame at 60 fps into an `OffscreenCanvas` and pipes PNG frames to
ffmpeg. There is no capture of the live preview — exports are frame-perfect
and independent of machine speed. All randomness is hash-of-frame-number, so
scrubbing backwards renders the same pixels.

## Export: PNG pipe → bundled ffmpeg → H.264 MP4 + AAC
1080p60, CRF 17. Audio is mixed with an `OfflineAudioContext` using the exact
same cue-scheduling code as the live preview ("what you hear is what you
export"), written as WAV, and muxed by ffmpeg. ffmpeg-static is unpacked from
asar so it can be spawned. WebCodecs was considered (faster) but AAC encoder
availability is platform-dependent; ffmpeg is bulletproof and also ships on
every Windows machine we target via the bundle.

## Interaction model: form on the left, always-playing preview on the right
The sequence auto-plays looped from launch with a fully-populated example
machine (ARES-7), so the very first thing a user sees is the finished product.
Editing a field jumps the preview to the moment that field affects, so
feedback is instant and nobody hunts a timeline. There is no keyframe editor,
no per-element positioning, no timing controls — pacing is computed from
content length. Less-but-polished over complete-but-overwhelming.

## Feature cuts (deliberate)
- No project save/load files: a session is ~10 fields; retyping is cheaper
  than teaching a file format. (Config lives in memory; could be added later.)
- No per-beat duration sliders, no per-element positioning/keyframe editor:
  pacing and layout are computed, not authored.
- No mask-shape layer or user image import: the 4,000+ icon emblem picker
  with search covers personalization without a file dialog.
- One-click presets (color+font bundles) were cut in v1.2 once independent
  swatches + font pickers + a "surprise me" dice made them redundant.

## Three-beat timeline is content-driven
Beat 1 is fixed (~6.5 s). Beat 2 grows with the checklist (0.62 s stagger per
line) so 4 systems feel snappy and 12 feel like a proper MechWarrior litany.
Beat 3 is a fixed ~6.4 s HUD hold. Total ~20-24 s.

## Chroma-key background mode
GREEN/BLUE/MAGENTA SCREEN options render a flat key color and suppress
full-screen flashes, vignette, scanlines, and low-alpha fills (which would
key badly). Glows are kept small. Magenta was added after red/green/blue felt
incomplete — magenta is a real chroma-key color that, unlike red, doesn't
clash with skin tones. Chroma modes only touch `bg` in `makeTheme()`, never
`accent`/`bright`/`grid`, so CINEMA TONE/COLORIZE below are no-ops when a key
color is active.

## Sound: three user-swappable seed slots, no synthesis
Originally the reactor hum and finale boom were synthesized via WebAudio
oscillators to guarantee low-end presence regardless of sample-pack content.
This was replaced in the v1.1 variety pass and finalized in v1.2: three seed
slots (drone / major events / quick beeps), each an assets/audio sample with
independent on/off + 0–200% volume, sharing one ±7 semitone pitch knob. Any
combination of 500+ samples produces a different soundscape. The synth boom
was removed entirely — the soundscape is now 100% sample-based. In-engine
loudness normalization (loudest ~46ms RMS window at decode → fixed target,
peak-capped) means the raw asset library never needs offline processing, and
future added sounds are automatically leveled. A compressor on the master bus
prevents stacked cues from clipping.

## Variety pass (v1.1) — steerable without becoming a keyframe editor
User feedback: outputs looked too similar between machines. Changes, all kept
inside the "layman-friendly knobs" philosophy (collapsible categories, same
left-panel/right-preview layout, still no keyframes/positioning/timing UI):

- **Color decoupled from fonts.** One accent color (presets, 12 swatches, or
  a free color picker) drives the whole palette via HSL math. Accents darker
  than a luminance threshold automatically flip the video into a bright
  "blueprint" light mode. Title + terminal fonts are picked independently
  from the full assets/fonts library, lazily registered, cards previewed in
  the font itself.
- **Phase toggles + per-phase speed (×0.5–×5).** Implemented as a schedule
  layer that maps scaled "video time" to the canonical timeline, so the
  renderer stayed untouched and cues/scrub segments follow automatically. At
  least one phase is always on.
- **Free-form intro lines** replaced fixed CLASS/PILOT/VERSION fields: one
  textarea, one line per row, "LABEL: TEXT" renders a tag chip (checkbox to
  disable the auto-tag parsing, since it can misfire on prose). The boot
  log's auth line and charge meter label are editable too. A line whose label
  starts with VER feeds the firmware line and HUD version stamp.
- **Modular HUD.** Phase 3 is fixed chrome (frame, nameplate, mission clock,
  bottom status, emblem) + widget slots chosen from a growing catalog (see
  Catalogs in CLAUDE.md for the current count), plus environment/nav domain
  variants and independent reticle choice to fit ground/sea/air/space
  machines. Early widget concepts (radar sweep, frequency spectrum, status
  grid, starmap, orbital tracker, target list, glyph waterfall) were mined
  from the owner's "Alien Computer" dashboard mockup (concepts only,
  reimplemented natively on canvas — that source material is no longer in
  the repo). Its Standard Galactic Alphabet idea ships as the "Alien glyph
  feed" widget using the bundled SGA2.ttf.
- **Icon picker**: search runs on names with author suffixes stripped; a
  browse-all mode covers the full icon set with chunked scrolling.

## Megafeedback pass (v1.2)
A large owner feedback pass, condensed to what's still load-bearing:

- **Sound** moved to the three-slot model described above (was previously a
  single seed sample driving everything).
- **Fonts**: browsing beats search for obscure font names — the picker shows
  every font as a large card by default, fixed card height so tall metrics
  clip inside the card instead of hiding the name.
- **Icons**: the featured grid is a fresh random sample every open (emblems
  are logos, not just genre icons), with a prominent browse-all entry point.
- **Presets retired** (see Feature cuts above).
- **Stamp impact**: SUBTLE/STANDARD/HEAVY styles (pop scale, shake, flash,
  ring count) + a dark veil so the finale stamp always reads over the
  console.
- **Widget catalog** grew substantially across this pass and the next
  (DNA sequencer, heat map, network topology, globe, energy core, plasma,
  pulse monitor, barcode, hex grid, keypad, schematic, comms log, encrypted
  burst, quantum foam, particle collider, bio-rhythm, system tree, data flow,
  log spiral, entanglement, subspace anomaly — see CLAUDE.md for the current
  total). Mission clock was demoted from fixed chrome to a widget.
  "Top readout" became **environment/nav domains**: Ground, Sea, Air, Space —
  see CLAUDE.md for what each composes. A later pass added a nav-variation
  seed (dice) that offsets compass heading, depth/altitude values, air tilt
  phase, and orbit readouts so machines in the same domain still read
  differently.
- **GUI accessibility**: text contrast raised, panel font sizes bumped,
  tooltips added on every non-obvious control.
- **Color picker**: mid-dark accents get their drawn lightness lifted in dark
  mode so they stay legible; the free color-picker input became a persistent
  anchored element (it previously re-rendered and destroyed itself on every
  change); swatches gained an inner outline so black stays visible against
  the dark panel background.
- **Export**: size options extend down to 144p/5fps for small files;
  background choice lives in the OUTPUT section, not LOOK.
- **Code split** for maintainability: `draw.js` split into
  draw.js/draw-util.js/draw-widgets.js/draw-hud.js; `app.js` split into
  app.js/state.js/panel.js/pickers.js/exporter.js/fonts.js. Cross-module
  calls go through the `ui` registry in `state.js` to avoid circular
  imports — see CLAUDE.md Architecture.

## GUI accent decoupled from video accent (v1.3)
The video's accent color can legitimately be black/near-black (blueprint
mode triggers on dark accents), but the *editor panel* still needs a
saturated, legible accent for buttons/checkboxes/sliders regardless of what
the video is doing. Fixed by adding `makeEditorAccent()` alongside
`makeTheme()` in config.js — two independent accent computations from the
same user color, one for video rendering, one for GUI chrome. The emblem
asset is likewise tinted twice (`assets.emblem` for video, `assets.emblemGui`
for the panel thumbnail) rather than shared, for the same reason. Also this
pass: CINEMA TONE (symmetric lightness bias) and CINEMA COLORIZE swatches
were added so the beat backgrounds are tunable independent of the main
accent — `cinemaColor` defaults to neutral grey rather than inheriting the
accent's hue, since a grey/black/white accent has no hue to inherit.

## Testing hooks built into the app
`--autoexport out.mp4 [--config file.json]` runs a headless export and quits;
`--screenshot out.png` captures the editor UI. These make it possible to
verify every beat, theme, and chroma mode by inspecting real exported frames
during development — always do this before considering a change done.

## Packaging: one-click build script, unpacked asar
`build_exe.bat` wraps `npm install` (first run) + a version-bump prompt +
`npm run dist`, so packaging doesn't require remembering electron-builder
flags. `asar` is disabled in the build config so end users can drop their own
fonts/icons/sounds straight into `resources/app/assets` post-install without
unpacking an archive first — this is a deliberate trade against the minor
tamper-resistance asar would otherwise give an offline single-user tool.

## HTML export (2026-07-23): second export format, reuses renderer verbatim
First of the formats in `export-output-expansions.md`. `EXPORT HTML` writes a
loose `export_html/` folder (`export.html` + `export_assets/{js,images,fonts,
audio}/` + sibling `export_config.json`) via a new, distinct IPC path
(`pick-export-folder` + `export-html-write`) rather than extending the
ffmpeg-shaped `export-begin/-frame/-finish` pipeline, since writing N loose
files has nothing in common with piping PNGs into a video encoder — `main.js`
stays a dumb file writer, all bundling logic lives in the new
`src/renderer/exporter-html.js`/`export-html-template.js`.

The bundled `export_assets/js/` is the actual `config.js`/`engine.js`/
`draw.js`/`draw-util.js`/`draw-hud.js`/`draw-widgets.js` files, copied
verbatim — not a reimplementation. `audio.js` is the one exception: its
`AUDIO_BASE` constant is rewritten at export time (fetched as text, one
string replace) because `fetch()` resolves relative URLs against the
*document*, and the standalone page sits one folder level deeper than
`src/index.html` does. The exported page replicates `state.js`'s emblem
tinting inline (only the raw icon PNG is bundled, not the pre-tinted canvas)
and resolves `cfg.fontDisplay`/`fontMono` (family ids) to real filenames at
export time, baking the result into two extra fields
(`fontDisplayFile`/`fontMonoFile`) on the exported config — the in-memory
font registry that does this resolution in the live app doesn't exist in the
standalone page.

Autoplay: `AudioEngine.play()` already calls `ctx.resume()`, which silently
stays `suspended` in browsers enforcing the no-gesture-yet autoplay policy;
the page attempts it immediately, and only shows a "click to play" overlay if
that resume didn't take — most cases skip the prompt entirely.

Verified by loading the actual exported `export.html` in a real Chromium
window via `file://` (a throwaway Electron harness, not just checking the
files were written) — confirmed canvas draws, fonts load, and audio reaches
`running` state with cues scheduled; also verified the folder still works
after being copied to a different location.

## PNG stills export (2026-07-23): third export format, ignores phase on/off
Second item off `export-implementation-checklist.md`. `EXPORT STILLS` saves
one settled frame per phase (`export_phase1.png`/`export_phase2.png`/
`export_phase3.png`, always all 3, flat into a picked folder) — the lightest
of the export formats since it's just `renderFrame` called 3 times into an
`OffscreenCanvas` and written out, no new drawing logic.

Deliberately uses `buildTimeline(cfg)` (`engine.js`) directly instead of
`buildSchedule(cfg)` — phase on/off and per-phase speed only make sense for
something with a timeline being played back or scaled; stills are 3 fixed
snapshots of the canonical animation regardless of what the phase toggles are
set to, so the schedule layer doesn't apply here at all.

The 3 canonical timestamps were picked by reading the actual animation gates
in `draw.js`/`draw-hud.js`, not guessed: phase 1 samples just before
`tl.b1.wipe` (the fade-to-transparent that starts beat 1's exit — sampling
before it means zero fade applied); phase 2 samples just before
`tl.b2.finale`, which is the single gate (`finaleActive = t >= b.finale` in
`draw.js`) controlling the whole stamp overlay, with a deliberate pause
between the last status line landing and the stamp firing so any time in
that window is an identical, fully-settled checklist frame; phase 3 samples
shortly after `tl.b3.ready`, once the one-shot ready-pulse ease-in
(`draw-hud.js`) has finished, well before the phase's end so it isn't the
literal last frame of a hold. Verified by rendering all 3 at 1920×1080 and
visually inspecting each — no wipe/fade artifacts, no premature stamp, full
HUD assembly with counted-up widget values.

Own IPC pair (`pick-stills-folder` + `export-stills-write`) rather than
reusing item 1's `pick-export-folder`/`export-html-write` — the dialog copy
differs and stills don't need the `export_html/`-style subfolder nesting;
3 flat PNGs aren't a bundle with siblings to keep together.

## Alpha-channel WebM export (2026-07-23): fourth format, reuses chroma-key suppression
Third checklist item, fourth format overall. `EXPORT ALPHA WEBM` renders the
same sequence with a transparent background instead of MP4's opaque one —
VP9/`yuva420p` via the already-bundled `ffmpeg-static` (confirmed with a live
smoke test that `libvpx-vp9`/`libopus` are both present in the binary before
committing to the approach), muxed with `libopus` audio since WebM has no
AAC support.

The one real design decision: rather than adding a second flag that every
glow/vignette/flash/grid call site would need to check, alpha mode makes the
existing `chroma` value (already truthy for GREEN/BLUE/MAGENTA screen modes,
and already checked by ~15 call sites across `draw.js`/`draw-hud.js`/
`draw-widgets.js` to suppress effects that don't composite/key cleanly)
truthy too, and only branches separately at the fill step —
`ctx.clearRect` instead of a flat color fill. Every existing chroma-key
suppression (soft glow blur, vignette gradient, ready-pulse ring, low-alpha
waterfall fades) is inherited for free, because those exact effects are just
as unwanted against a transparent background as against a green screen. The
`clearRect` (not just skipping the fill) matters because the exporter reuses
one `OffscreenCanvas` across all frames — without it, alpha mode would
accumulate prior frames' partial-transparency instead of starting each frame
clean.

## Lottie/JSON export (2026-07-23): fifth format, a description layer instead of exported pixels
Fourth checklist item, fifth format overall, and the only one that isn't
"call `renderFrame` and capture the result" — Lottie/Bodymovin is a scene
graph + keyframe timeline replayed by an external player, and `renderFrame`
has no persistent scene graph anywhere (it recomputes everything from
canonical time + `hash(frame)` on every call). The exporter has its own
description layer (`lottie-widgets.js`/`lottie-widgets-nav.js`/
`lottie-widgets-catalog.js`, serialized via `lottie-build.js`) that mirrors
the same timing/easing math as `draw.js`/`draw-hud.js`/`draw-widgets.js` but
emits declarative shapes/keyframes instead of canvas calls, built up over
several sessions before `exporter-lottie.js` tied it to real config data.

Key decisions, in the order a reader would hit them:
- **Widget compatibility partition**: `LOTTIE_OK`/`LOTTIE_DROP` in
  `config.js`, the latter hand-listed (per-cell/glyph hash-flicker widgets,
  `shadowBlur`-glow-dependent widgets, continuously-redrawn procedural line
  shapes with no closed form), the former derived so the partition stays
  exhaustive as widgets are added. Currently 19 `LOTTIE_OK` of 36 real
  widgets (three — `hexgrid`, `dna`, `biorhythm` — were reclassified to
  `LOTTIE_DROP` after a closer read during the batched implementation pass).
- **Auto-substitution, not dropping to empty**: any `cfg.hud.slots` entry
  holding a `LOTTIE_DROP` widget is replaced with a deterministic
  `hash(navSeed + slot*97 + 401)`-picked `LOTTIE_OK` widget not already used
  in another slot of that export, on a derived config copy — `S.cfg` is
  never touched, and re-running the export on an unchanged config reproduces
  the same substitution.
- **Frozen numerics, not baked count-ups**: live-counting widgets/readouts
  (clock, gauge %, numeric readout, orbit APO/PERI/VEL, altimeter/depth
  digits) freeze at their settled final value rather than animating —
  animating a Lottie text layer requires one keyframe per sample frame
  holding a literal string (2000+ keyframes just for beat 3 at 24fps for one
  counter). Smaller/cleaner file over preserving the count-up.
- **Phase speed is ignored**: Lottie export always bakes natural 1x canonical
  timing (`buildTimeline()`, not `buildSchedule()`'s phase-speed scaling) —
  baking a scaled speed would desync every widget's hash/sine math (written
  in canonical time) from the sampled keyframes. AE's own precomp retiming is
  the intended post-import mechanism for speed changes instead. This is also
  why the bundled audio WAV (baked once, no ongoing link to the JSON's
  keyframes) desyncs if the animation is retimed in AE afterward — flagged
  explicitly via a pre-export warning and a bundled `README.txt`, not
  fixable in the format itself.
- **Three keyframe strategies, chosen per-element** (`lottie-build.js`):
  closed-form 2-4-keyframe bezier for isolated single-shot eases; collapsed
  linear/sinusoidal (2 keyframes for linear motion, ~4-8/cycle at
  extrema/zero-crossings for sinusoidal) for continuous sweep/scroll/orbit
  motion; dense per-sample restricted to a short event window for genuinely
  irregular `hash()`-driven behavior (flicker stutter, blip fire/fade) — never
  dense-sampled for a whole precomp. Idle-sway/micro-jitter (reticle
  breathing, HUD drift wobble) is dropped entirely as near-zero visual loss
  for real keyframe-count savings. Text reveals (`typeCount`-driven boot
  log/checklist lines) are bounded by string length (one keyframe per
  character-count transition), not duration.
- **Three phases, packaged as one bundle**: one Bodymovin JSON per enabled
  phase (`export_lottie_welcome/checklist/hud.json`, own local time origin),
  not one nested master composition — simpler than precomp-asset nesting,
  matches how the phases are independently toggle-able
  (`cfg.phases.pN.on`, same flag `panel.js` already reads), and a disabled
  phase emits no file at all rather than an empty one.
- **Two real gaps found only during final assembly, not caught by the
  per-widget spot-check passes**: no widget/chrome function anywhere emitted
  a background fill (`renderFrame` always paints `theme.bg` first; every
  Lottie phase was silently missing it, caught via blank-looking verification
  renders), and `drawEmblem`'s beat-1 spin-in rings/icon had no Lottie
  builder at all (a genuine scope gap — it isn't a `WIDGETS` catalog entry so
  the compatibility pass never considered it, similar to how the telemetry
  panel was an earlier scope gap the wishlist doc missed). Both filled with
  new functions (`backgroundLayer`, `emblemLayers`) rather than shipped
  without — see `export-implementation-checklist.md`'s item 4 sub-checklist
  for the exact treatment.
- **Fonts/images/audio bundled as siblings**, not embedded: font files
  actually used, the emblem PNG (as a proper Lottie image asset, relative
  `images/` path, no base64), and the offline-rendered composite audio mix as
  `export.wav` — same "only what's used, folder + siblings, not one opaque
  blob" philosophy as the HTML export.
- **Own IPC path**: `pick-export-folder` gained an optional `kind` param
  (cosmetic dialog-title switch) rather than a wholly separate picker
  channel; a new `export-lottie-write` handler was needed regardless since
  it's the only export format needing all three payload shapes at once
  (`textFiles`/`copyFiles`/**`binaryFiles`**, the last one new — an
  in-memory-synthesized WAV, not a file to copy or text to write).

Verified via a vendored (devDependency-only, never shipped) `lottie-web` +
a throwaway harness (`test/lottie-preview.html`, `test/lottie-harness-main.js`,
`test/lottie-build-harness.html`/`lottie-build-main.js`) that loads real
exported JSON, jumps to specific frames, and either screenshots or dumps the
rendered SVG's innerHTML for direct inspection — the latter proved more
reliable in the final end-to-end pass (see the checklist entry for why) and
is the recommended fallback if screenshot capture misbehaves again in a
future session.

`cfg.export.alpha` is a plain boolean on a config the exporter builds as a
one-off local copy — `S.cfg` itself is never mutated, since alpha is an
export-time mode, not a saved user setting. `main.js`'s `pick-save-path` and
`export-begin` handlers both branch on this without any new IPC channels:
save-path infers MP4-vs-WebM from the requested filename's own extension,
and export-begin swaps the ffmpeg codec args. `exporter.js`'s frame-loop body
was extracted into a shared `runExport(cfg, outPath, {alpha})` helper used by
both `exportVideo` and the new `exportAlphaWebm`, rather than duplicating the
~40-line loop — justified here since the wishlist doc itself frames this as
"same EXPORT VIDEO pipeline, branches on export mode."

GUI: deliberately **not** wired into Section 07's `bg-chips` row, even though
that was item 3's original plan in `export-output-expansions.md` — that plan
is explicitly superseded later in the same doc (alpha gets its own format
chip as part of item 5's format-chip-row work). Building the bg-chips version
now would have added a live `BACKGROUNDS` entry that item 5 would then need
to un-collide. Ships behind a standalone `EXPORT ALPHA WEBM` button instead,
consistent with how items 1/2 shipped ahead of their eventual polished GUI.

**Verification gotcha worth remembering**: a plain `ffmpeg -i out.webm`
re-read of the exported file reports `yuv420p` (no alpha) even on a
correctly-encoded file, and pixel extraction without forcing a decoder comes
back fully opaque. This is a decoder-selection issue, not an encoding bug —
ffmpeg's default (non-libvpx) VP9 decoder silently drops the WebM alpha
side-channel. Confirmed the real export was correct throughout by decoding
with `-c:v libvpx-vp9` explicitly on the *input* side
(`ffmpeg -c:v libvpx-vp9 -i out.webm ...`), which correctly reads alpha=0 in
background regions; composited onto a solid color this way, only the
intended foreground pixels show, confirming the bitstream was right all
along and the first read attempt was the false negative. Worth checking
against real consumers (OBS Media Source, a browser `<video>` with WebM
alpha support) if this ever needs re-verifying, rather than trusting a bare
`ffmpeg -i` readback.

## Section 07 GUI integration (2026-07-23): fifth checklist item, unifies all 5 export formats behind one button
Final item off `export-implementation-checklist.md`. Items 1-4 had each
shipped behind their own standalone topbar ghost-button (`EXPORT HTML`,
`EXPORT STILLS`, `EXPORT ALPHA WEBM`, `EXPORT LOTTIE`) alongside the original
`EXPORT VIDEO` — intentional at the time (ship the format first, GUI polish
later), but left 5 always-visible buttons and no format-aware UI (resolution/
fps shown regardless of format; the section note always described MP4 only).

This collapses that into the shape `export-output-expansions.md`'s "GUI
integration" section had already decided: a `FORMAT` chip row in Section 07
(reusing the exact `bg-chips`/`cinema-color-row` chip pattern — clear
innerHTML, rebuild buttons each render, `active` class on the selected key)
plus a single topbar button relabeled `EXPORT VIDEO` → `EXPORT`, dispatching
via a `{video, overlay, image, html, lottie} → exporterFn` lookup table keyed
by a new `S.exportFormat` (in `state.js`, not `cfg` — see persistence
decision below). The 4 ghost-buttons and their click handlers were deleted
entirely; the 5 `--autoexport*` CLI flags and their boot-dispatch blocks in
`app.js` were left untouched, since they're an independent headless-testing
path unrelated to which GUI button/chip exists.

**Chip labels diverge from the wishlist doc's original literal format names**
(owner decision, made when reviewing the implementation plan): `VIDEO` (doc
said `MP4`), `OVERLAY` (doc said `ALPHA WEBM`), `IMAGE` (doc said
`PNG STILLS`), `HTML`/`LOTTIE/JSON` unchanged — renamed for a more
layperson-legible chip row, consistent with the app's overall design goal.
`EXPORT_FORMATS` in `config.js` holds `{label, note}` per format key; note
text also dropped the "fully offline" boilerplate phrase in favor of concrete
per-format use cases (see the object literal for exact wording). The
Lottie/JSON note was deliberately broadened past "AE import only" mid-session
— Bodymovin/Lottie JSON plays natively in lottie-web, React Native, Flutter,
and Figma with no After Effects involved at all, so undersell the format by
only pitching the AE angle.

**No cross-session persistence for the format selection** — resolves the
wishlist doc's other open question. The app has zero persistence
infrastructure anywhere (`S.cfg` is pure in-memory state, no localStorage/
electron-store/settings-file write path exists for *any* panel field), so
giving just this one field its own persistence would be new, precedent-
setting infrastructure with no strong justification; it resets to `video` on
every launch like every other control.

**Resolution/FPS conditional visibility** is a genuinely new UI pattern for
this codebase: nothing previously hid/showed one panel row based on another
field's value (the closest prior art, `<details>` open/closed, is native
browser state, not JS-driven). Implemented as a plain `style.display`
toggle on a wrapper div (`#export-res-fps-row`) inside `renderFormatChips()`,
shown only for `video`/`overlay` (the two formats that bake a fixed-size,
fixed-rate pixel sequence) — no new `.hidden`-class infrastructure needed,
the existing overlay-modal `.hidden` class wasn't reused since this needed
per-render recomputation tied to `S.exportFormat`, not a one-time toggle.

**Chip layout needed one owner-driven revision after the first pass**: the
first cut just dropped 5 chips into the existing `.chip-row` (flex-wrap),
which read poorly, and put the section note at the very bottom of Section 07
(below BACKGROUND/CINEMA TONE/CINEMA COLORIZE/RESOLUTION/FPS) rather than
right under the format chips it describes. Fixed by giving `#format-chips` a
`.format-chip-row` class using the same 2-column CSS grid `#bg-chips` already
uses (`display:grid; grid-template-columns:1fr 1fr`), plus one extra rule
(`.format-chip-row .chip:last-child:nth-child(odd) { grid-column: 1/-1 }`) so
a 5th (odd-positioned, last) chip spans the full row instead of leaving a gap
— and moving the `<p id="export-format-note">` to sit immediately after the
`FORMAT` field, before `BACKGROUND`.

**Deferred to a future session, explicitly out of scope here**: the owner
also wants BACKGROUND/CINEMA TONE/CINEMA COLORIZE relocated out of Section 07
entirely, into Section 05 · LOOK (since Section 07 is now conceptually just
"export format + its resolution/fps," not "output & background" — background
is a look/palette choice, not an export-format choice). Section 07's heading
should become plain `OUTPUT` once that move happens. Not done in this session
— it's a larger structural change (touches two sections' markup, and
Section 05's own render/sync wiring) than the chip-layout fix above, and the
owner asked for it to be scoped as its own plan-mode session rather than
folded in here.

Verified via `--screenshot --overlay 7` (both at the default `video` format
and with `S.exportFormat` temporarily hardcoded to `lottie` to confirm the
resolution/fps row hides and the note swaps correctly), plus live
`--autoexport out.mp4` and `--autoexportstills out_dir` runs confirming the
CLI dispatch paths still work unchanged after the `app.js` button rewiring.

## BACKGROUND/CINEMA TONE/CINEMA COLORIZE moved to Section 05 · LOOK (2026-07-23)
Followed through on the deferral noted above: BACKGROUND, CINEMA TONE, and
CINEMA COLORIZE moved out of Section 07 into Section 05 · LOOK, since they're
palette/look choices, not export-format choices. Section 07's heading is now
plain `OUTPUT` (was `OUTPUT & BG`) and contains only FORMAT + its note +
the conditionally-shown RESOLUTION/FRAME RATE row.

`index.html` markup moved verbatim (same element ids: `#bg-chips`,
`#f-cinema-tone`/`#f-cinema-tone-val`, `#cinema-color-row`) — nothing outside
the moved markup depends on DOM position, only on these ids, so
`style.css`'s id selectors and the click-handler wiring in `panel.js`/
`app.js` needed no changes beyond one addition: the BACKGROUND chip-render
block was pulled out of `renderChips()` (which still handles the swatch-row
and stamp-chips) into its own `renderBgChips()`, called from `syncLookUI()`
alongside `renderCinemaColorRow()`/`renderFormatChips()` — matching the
existing pattern rather than leaving it oddly nested inside a
differently-scoped function.

Once CINEMA COLORIZE's swatches sit in the same section as the ACCENT COLOR
swatches — both render the same `.swatch` class, same size, same ROYGBIV+
lineup — it became easy to misclick one for the other. Added a thin X
crosshair overlay (`#cinema-color-row .swatch::before/::after`) on the
colorize swatches only, so they read as "tint/target" marks distinct from
the plain accent squares at a glance, on top of the existing ACCENT COLOR/
CINEMA COLORIZE field labels. (`#bg-chips`'s BACKGROUND chips are a separate,
already-differently-shaped control — labeled buttons with small square dots,
not part of this lookalike-swatch problem.)

Updated stale "07 · OUTPUT & BG" references in `index.html` (EXPORT button
tooltip, help modal) and moved the "tone slider and colorize swatches"
callout from the 07 · OUTPUT paragraph to the 05 · LOOK paragraph in both
`README.md` and `guide.md`.

## Lottie export fixed-chrome gaps (2026-07-24): 6 missing elements + a wiring bug found via owner spot-check

Owner tested exported JSONs in an online Lottie player and found several
elements missing versus the canvas render — confirmed as real gaps, not a
player quirk: the widget-compatibility pass (`LOTTIE_OK`/`LOTTIE_DROP`) only
ever classified `WIDGETS` catalog entries, so several elements each beat
draws **inline** (not through the widget catalog) were never brought into
the Lottie builders' scope at all. Same root cause as the earlier caught-and-
fixed gaps (`backgroundLayer`, `emblemLayers`, `telemetryPanelLayers`) — this
batch just wasn't caught during the original implementation pass.

- **`techFrameLayers` was wired into `buildPhase1` only.** `drawTechFrame`
  (draw.js:106-150) is unconditional shared chrome drawn every frame of every
  beat, but its Lottie builder was only ever spread into welcome.json's layer
  array — checklist.json/hud.json got no corner-bracket frame at all. Fixed
  by calling `techFrameLayers` from all three `buildPhaseN` functions in
  `exporter-lottie.js`.
- **`techFrameLayers` was also missing the top/bottom-center tick-mark
  cluster** (draw.js:136-148) even in phase 1 — it only ever reproduced the 4
  corner L-brackets. Added tick-mark layers (closed-form linear position +
  opacity tracks, since both spread and fade are linear in the same p ramp)
  plus the corners' own fainter inner "echo" stroke (draw.js:127-133), which
  was also missing.
- **Re-triggering `techFrameLayers` per phase, not reusing the absolute
  canonical timestamp**: the corner-bracket grow-in was originally anchored
  to `tl.b1.frame` (0.55s), an absolute canonical instant. Naively wiring the
  same call into phase 2/3 would land both of its keyframes *before* that
  phase's own local time 0 (e.g. `0.55 - 6.55 = -6.0` for phase 2), which
  bakes to a frame that's already fully-formed and static from frame 0 —
  never animates. Changed `techFrameLayers` to always re-trigger its 1.3s
  grow-in at LOCAL time 0.55s of whichever phase calls it, so each
  standalone-imported phase gets its own proper entrance. Tradeoff: someone
  chaining all 3 phase JSONs back-to-back in an editor will see the frame
  "pop and regrow" at each phase cut instead of staying continuous — call is
  that standalone-per-phase use (the primary case, given phases already
  export as separate files) matters more; a chaining user can trim the
  repeated reveal on phases 2/3's frame layers, or extend phase 1's, same as
  they'd already handle the documented audio-desync-on-retiming caveat.
- **5 elements had no Lottie builder at all**: phase-1 power-cell bar+label
  (draw.js:202-218, `powerCellLayers`), phase-1 free-form intro lines
  (draw.js:283-326, `introLinesLayers` — needed a new
  `measureIntroLineMetrics` canvas-measurement helper in `exporter-lottie.js`,
  same pattern as the existing per-letter name metrics), phase-2 "BOOT
  PROGRESS" bar (draw.js:489-507, `checklistProgressBarLayers` — the live
  `done/total` fraction is a step function of each system line's own
  completion time, so it's baked as 42 independent closed-form
  threshold-crossing segments, same bucket as `gaugesLayers`' per-cell
  reveal), phase-3 HUD nameplate title+subtitle (draw-hud.js:36-57,
  `hudNameplateLayers`), and phase-3 "launch when ready" bottom status line +
  flanking ticks (draw-hud.js:79-105, `hudLaunchLineLayers`).
- **A 7th gap found while implementing the above, not in the owner's original
  report**: beat 3's small emblem + version-string readout, bottom-left
  (draw-hud.js:107-123) also had no builder. Added `hudSmallEmblemLayers`,
  guarded by `cfg.emblem` same as beat 1's `emblemLayers`. Since phase 3 is
  its own independent Bodymovin doc, this required duplicating the
  `emblem_img` image-asset declaration into phase 3's `assets` array too
  (previously only attached to phase 1's doc) — each phase doc needs its own
  copy of any asset it references, there's no cross-file asset sharing in
  this per-phase-file layout.
- **One real bug found and fixed during implementation**: an early draft of
  `powerCellLayers`' growing fill bar passed an already-built animated
  property (`closedFormKf(...)`'s return value) into `rectItem({size: ...})`,
  which double-wraps it in another `staticProp()` — silently produces a
  malformed keyframe track that only manifests as `NaN` path coordinates at
  certain frames (caught via the `test/lottie-harness-main.js` +
  `DUMP_SVG=1` verification harness, not by JSON inspection — the bad value
  only appears after lottie-web's own interpolation, not in the static
  JSON). Fixed by building the rect shape item manually (`{ty:'rc', ..., s:
  sizeProp}`) instead of routing an animated size through `rectItem`, same
  pattern `nameRuleLayer` already used correctly. Also had to animate the
  fill rect's own x-position alongside its width, not just its width alone —
  a Lottie rect's `p` is its *center*, so a width-only animation grows
  symmetrically outward from a fixed center, not left-anchored like the
  canvas version's `fillRect(x, y, width*p, h)`.
- Verified via a full frame sweep (every 5th frame across all 3 phases, ~150
  Electron harness invocations) after the fix — zero `NaN`/malformed-path
  errors anywhere, and `DUMP_SVG=1` text-content inspection confirmed real
  strings render correctly (nameplate title/subtitle, launch line, power
  cell label+percent, intro line values) rather than just checking the JSON
  contains the expected layer names.

## 2026-07-24: Name-prefixed output for HTML/Lottie/stills exports
Only the MP4/alpha-WebM paths used the project name in their output
(`{name}-startup.mp4`); HTML and Lottie wrote into fixed-name subfolders
(`export_html/`, `export_lottie/`) and stills wrote fixed-name files
(`export_phase1.png` etc.) flat into the picked folder. If a user reused the
same destination folder across two different machine configs (a plausible
"I keep everything in one exports folder" workflow), the second export would
silently overwrite the first's, or overwrite raw PNGs with no warning at all
for stills, since nothing in the name carried project identity.
- HTML now writes to `{sanitizeFilename(name)}-html/`, Lottie to
  `{sanitizeFilename(name)}-lottie/` — the renderer computes `rootName` and
  passes it over IPC; `main.js`'s `export-html-write`/`export-lottie-write`
  handlers fall back to the old fixed names only if `rootName` is omitted
  (kept for handler robustness, not because anything still calls it that
  way).
- Stills use a prefix instead of a subfolder (`{name}-phase1.png` etc.),
  since a stills export has no sibling files worth grouping — matches the
  owner's call that a subfolder would be overkill for 3 loose images.
- Fixed a latent gap surfaced while testing this: `export-stills-write` never
  created `destDir` itself (the GUI picker's `createDirectory` flag masked
  this — the folder always existed by the time IPC fired); the
  `--autoexportstills` CLI path passing a not-yet-existing folder threw
  `ENOENT`. Added `fs.mkdirSync(destDir, {recursive:true})` to the handler.

## 2026-07-24: Replaced Lottie preview harness with tools/lottie-preview/
`preview_lottie.bat` + `test/lottie-preview.html` + `test/serve-lottie-preview.js`
required manually copying an exported JSON (and `images/`, if used) into
`test/` before previewing, used an interactive console picker plus a
separately-spawned server window, and had no scrubber (DevTools-console
`jumpToFrame(n)` only) — awkward enough in practice that it wasn't a usable
workflow for the owner.
- New `tools/lottie-preview/index.html` (+ vendored `lottie.min.js`, copied
  from the existing `lottie-web` devDependency) loads directly from a real
  `{name}-lottie/` export folder via a plain `<input type="file"
  webkitdirectory>` picker — no copying required, fonts/images load from
  that folder's own `fonts/`/`images/`. Adds a play/pause button and a frame
  scrubber. `export.wav` is deliberately not wired to playback (Lottie has
  no audio-sync spec, so a synced play button would be misleading, not
  helpful).
- First attempt used the File System Access API's `showDirectoryPicker()`
  instead — reads better ("give me a folder handle") but it's
  Chromium-only (no Firefox support at all) and even in Brave came back
  "not supported," almost certainly Brave's shields blocking the API by
  default. Replaced with `webkitdirectory`, which every mainstream browser
  (including Firefox) supports and which works over plain `file://` too, so
  `preview_lottie.bat` no longer needs to run a local server at all — it
  just opens `tools/lottie-preview/index.html` directly. The one thing lost
  by switching is a live write-back folder handle, which this tool never
  needed anyway (read-only preview).
- Font family matching: a JSON's `fonts.list[].fFamily` can be either a
  builtin family name (matched against a static copy of `config.js`'s
  `FONT_FILES` table, since that module's other imports don't resolve
  standalone) or the `UF_<sanitized filename>` pattern `fonts.js`'s
  `registerFontFile()` uses for user-picked custom fonts — the viewer
  registers each file in `fonts/` under both candidate names rather than
  guessing which applies.
- `test/lottie-harness-main.js` (the separate CLI screenshot harness used
  for scripted/headless frame verification, kept since it serves automated
  capture rather than interactive preview) was rewritten to match: it now
  reads a JSON's sibling `fonts/`/`images/` directly via `fs` and embeds them
  as base64 `data:` URIs in a generated page, rather than depending on the
  now-deleted `lottie-preview.html`. Note: `file://` asset references don't
  load from a `data:`-URL page in Electron (blocked as a disallowed local
  resource) — base64-embedding sidesteps that entirely rather than fighting
  CSP/origin rules.
- Also removed as superseded: `test/lottie-build-harness.html` +
  `test/lottie-build-main.js` (build-logic-only harness — previewing real
  exports now covers this) and stale leftover fixture JSONs in `test/`.
- Verified end-to-end: `--autoexportlottie` export of the default ARES-7
  config (2 builtin fonts + emblem image) rendered correctly via the CLI
  harness — real fonts, real emblem, no fallback-font overflow artifacts.
- The new viewer's fit-to-frame was itself wrong on first landing:
  `#stage` was a fixed 1920x1080 div inside an `overflow:auto` wrapper, so
  most of the frame scrolled off-screen instead of scaling down to fit.
  Fixed with a `fitStage()` that reads `#stageWrap`'s actual box and applies
  `translate(-50%,-50%) scale(min(w/1920, h/1080, 1))` to `#stage` (capped
  at 1x so it never upscales on a large monitor), recalculated on window
  resize and after each JSON load (the status-bar text length/JSON dropdown
  can reflow the top bar's height).

## 2026-07-24: Lottie text/box alignment bugs (justify:2 declared where canvas right/left-anchors)
Using the new viewer surfaced real misalignment in the export itself, not
the viewer — the CLASS/PILOT intro-line tag rectangles sat offset from
their own labels, and the owner separately flagged the power-cell % and
altimeter/depth readout looking off too. Root cause, same shape in every
case: a canvas element drawn with `ctx.textAlign = 'right'` (anchor point is
the text's right edge) or a `strokeRect(x, y, w, h)` (canvas rects are
top/left-anchored) got exported with Lottie `justify: 2` (center-anchored)
or a rect `p` (Lottie rects are always CENTER-anchored) using the same raw
x-value canvas used for its own, differently-anchored origin — the values
were reused verbatim across two coordinate systems that don't share an
anchor convention.

Audited every `justify: 2` call site (21 total) across `lottie-widgets.js`/
`lottie-widgets-nav.js`/`lottie-widgets-catalog.js` against its canvas
`ctx.textAlign` counterpart in `draw.js`/`draw-hud.js`/`draw-widgets.js`.
Fixed 9 real mismatches (`justify: 2`→`1` for right-anchored text: power
cell label, altimeter/depth `navv_readout_value`, horizon-ladder left-side
pitch labels, subsystem spotlight status, targets distance readout,
datalink signal %, checklist "N/N SUBSYSTEMS" count; the intro-chip
rectangle's `position` needed `+ (chipW-14)/2` to convert canvas's left
edge into Lottie's required center). The other 12 sites were already
correct (canvas `textAlign='center'` genuinely matching `justify:2`) —
left untouched rather than "fixed" on the assumption that every `justify:2`
was suspect.

One case needed more than a justify flip: the checklist `[ STATUS ]` slam
text (`checklistStatusLayers`) grows from a **fixed left edge**
(`ctx.translate(statusX + stW/2, ...)`, where `stW` is the measured string
width) rather than a fixed center — Lottie's `justify:2` has no "anchor to
an edge, then center" concept, so the fix needed the actual center
(`statusX + halfWidth`), not just a justify value change. Added
`measureChecklistStatusMetrics()` in `exporter-lottie.js` (same
canvas-measurement pattern as the existing `measureIntroLineMetrics`/
`measureLetterMetrics`) to compute each status string's half-width and pass
it into `checklistStatusLayers` as a new `statusHalfWidths` param.

## 2026-07-24: Lottie emblem was bundled untinted/unmasked
Owner noticed the emblem icon in the new preview viewer showed original
(black-and-white) colors instead of the video's accent-color tint, and
wasn't masked (source icons are black-on-white; the canvas video treats
black as transparent so only the white glyph shows). Confirmed a real
export gap, not a viewer bug: `state.js`'s `tintEmblem()` (luminance→alpha,
then recolor every remaining pixel to the theme's bright color — the same
transform `export-html-template.js` already duplicates locally for the same
reason) runs before `renderFrame` ever sees the icon, but
`exporter-lottie.js`'s `loadEmblemImage()` only ever measured the RAW source
PNG's dimensions, and the write step (`copyFiles`) copied that same raw
file into `images/` verbatim.

Fixed by duplicating `tintEmblem()` into `exporter-lottie.js` (third copy of
this function now — `state.js`, `export-html-template.js`, this one — each
export target needs its own since none of them can import the live editor's
in-memory canvas asset) and switching the emblem from `copyFiles` (verbatim
file copy) to `binaryFiles` (in-memory PNG data, same category `export.wav`
already uses) via a new `tintedEmblemPng()` that renders the tint into an
`OffscreenCanvas` and reads it back out as a PNG blob.

One follow-on fix required: `emblemLayers`/`hudSmallEmblemLayers`'s
scale-to-fit math (`(s / imageWidth) * 100`) needs the ACTUAL bundled
file's pixel dimensions, since Lottie image layers render at native
resolution with no destination-size parameter — `tintEmblem()` always
renders into a fixed 512x512 canvas regardless of the source icon's native
size, so `loadEmblemImage()` was changed to report `512, 512` unconditionally
(not `img.naturalWidth/Height`) whenever an emblem is set, matching what's
actually written to disk. Verified via `--autoexportlottie` on the default
ARES-7 config: the bundled `images/*.png` is now 512x512 RGBA with the
theme's bright color applied and the background transparent, matching the
canvas video exactly.

## 2026-07-24: tools/lottie-preview/ shipped in the release, not just a dev tool
Owner wants a layperson exporting Lottie/JSON to be able to actually look at
what they got without installing anything — the "drag into a random online
Lottie tool" fallback in guide.md/README.txt shows wrong fonts/no emblem
(see the export's own `README_TEXT`), and there's no other zero-install
faithful preview path.

Considered bundling a `server.exe` (a Cesanta Mongoose static-file-server
build, ~110KB, the owner had used it for a different project's "Nexus" tool
that needed a server for `fetch()`-based text-list loading) as a `python -m
http.server` alternative that doesn't require Python on the end user's
machine. Turned out unnecessary: `tools/lottie-preview/index.html` was
already rebuilt on `webkitdirectory` (see the entry above) specifically so
it works over plain `file://` with zero server — bundling a server binary
would've solved a problem this tool doesn't have. Also flagged upfront:
Mongoose is GPLv2/commercial dual-licensed, and bundling a GPLv2 binary
inside an otherwise-closed-source MIT-licensed release would've been a real
compliance question — moot once the server route was dropped, but the
owner separately confirmed IGNITION's source will also be published on
GitHub alongside the itch.io build, which would have resolved it anyway had
the server route been kept.

Shipped via `package.json`'s `build.extraFiles` (same mechanism the existing
`promo/` folder entry already uses): added `preview_lottie.bat` and a new
`{from:"tools", to:"tools"}` folder entry, so `dist/win-unpacked/` gets
`tools/lottie-preview/{index.html,lottie.min.js}` and `preview_lottie.bat`
alongside `IGNITION.exe`. `preview_lottie.bat` itself needed no changes —
its `cd /d "%~dp0"` + relative path already resolves correctly wherever the
packaged app root ends up.

Kept `preview_lottie.bat` as a thin launcher (`start ""
"tools\lottie-preview\index.html"`) even though double-clicking the HTML
file directly does the exact same thing — a top-level, obviously-named
`.bat` is more discoverable for a layperson digging through a release
folder than "go find index.html three folders deep," and sidesteps
double-click-a-.html-file file-association surprises on some Windows setups.

Documented in three places a user might land: `guide.md`'s "Just want to
peek at it?" paragraph (now points at `preview_lottie.bat` first, generic
online tools second, with the same fallback-font-overflow caveat carried
over), and the export's own bundled `README_TEXT` in `exporter-lottie.js`
(same edit, since that's the doc sitting right next to the files when
someone opens the export folder without guide.md open).

## 2026-07-24: HTML export previewer — server.exe bundled after all
Same "layperson can't preview their export without reading anything" problem
as the Lottie tool above, but for the HTML export this time — and here the
outcome is the opposite. `{name}-html/export.html` uses `<script
type="module">` with relative imports; unlike Lottie's JSON-plus-blob-URLs
approach, ES module loading is unconditionally blocked by every browser
under a `file://` path (a real CORS/module-loading restriction, not
something a picker-API trick can route around client-side). Double-clicking
`export.html` shows a black screen, and until now the only documented fix
(`guide.md`) was telling the user to open a terminal and run `python -m
http.server` or `npx serve .` themselves — exactly the "reading and typing
commands" experience this app tries to avoid.

So this time the server.exe idea from the entry above (rejected there as
solving a problem the Lottie tool didn't have) is the right call: bundled
the same Cesanta Mongoose static-file-server build (~110KB, GPLv2/commercial
dual-licensed — same GitHub-source-alongside-itch.io-build resolution the
owner had already confirmed applies) at `tools/html-preview/server.exe`,
re-fetched from wherever the owner had it stashed for their separate "Nexus"
project (a plain Mongoose v7 build taking `-d <dir>`/`-l <addr>` CLI flags,
no config file needed — confirmed by running it with no args, since its
actual flag names turned out to differ from the `-document_root`/
`-listening_port` assumed during planning).

Kept the tool fully standalone, same as `tools/lottie-preview/` — no
Electron/IPC involvement, works even with IGNITION closed. This was a real
design fork worth recording: an in-app "Preview in browser" button right
after HTML export finishes would get a nicer native folder dialog for free
via Electron's existing `pick-export-folder` IPC pattern, at the cost of
only working while IGNITION itself is open. Owner chose standalone to match
the Lottie tool's independence (a user should be able to come back and
preview an old export days later without relaunching the whole app).

Since a standalone tool can't reuse Electron's `dialog.showOpenDialog`, folder
selection uses a `System.Windows.Forms.FolderBrowserDialog` shown by a small
`tools/html-preview/pick-and-serve.ps1`, invoked from a new root-level
`preview_html.bat` (mirrors `preview_lottie.bat`'s launcher role). The
script validates the picked folder actually contains `export.html` before
spawning anything (friendly `MessageBox` if not — the folder either wasn't
an IGNITION HTML export or the wrong one was picked), then launches
`server.exe -d <path> -l http://0.0.0.0:8000` as its own visible
console window and opens the browser to `http://localhost:8000/export.html`
after a 1s pause for the server to bind. The user closes that console window
to stop the server — same "just close it" lifecycle the Lottie tool's
picker gets away without needing at all, since it never spawns a server
process. Port 8000 is hardcoded, no probing/retry: a collision (e.g. a
stray console window left open from an earlier preview) makes `server.exe`
fail to bind and print that into its own visible window, which is a
self-evident, self-correcting failure — not worth a batch/PowerShell
free-port probe for how rarely and obviously it'd occur.

Also added a bundled `README.txt` to the HTML export folder itself (it had
none before — `exporter-html.js`'s `textFiles` only wrote
`export_config.json`, `export.html`, and `export_assets/js/audio.js`),
mirroring the Lottie export's existing `README_TEXT` pattern: explains the
black-screen restriction, points at `preview_html.bat` first, and lists
itch.io/GitHub Pages/manual-server as the actual-deployment paths. `guide.md`
updated the same way (`preview_html.bat` first, manual `python`/`npx serve`
kept as a fallback for anyone who'd rather not use it).

Shipped via `package.json`'s `build.extraFiles`: added `preview_html.bat`
next to the existing `preview_lottie.bat` entry — `server.exe` and
`pick-and-serve.ps1` need no separate entry since the existing
`{from:"tools", to:"tools"}` folder entry already covers all of `tools/**`.
Added `tools/html-preview/LICENSE` (GPLv2 text) and a `CREDITS.txt` line,
same treatment the game-icons.net assets already get.

Two designs considered and rejected during this session, worth recording so
they aren't re-tried:
- **Lottie-style single-page UI** (top bar picker + fit-to-screen iframe,
  matching `tools/lottie-preview/`'s look): not feasible without either
  writing into the user's real Videos folder (to plant a custom picker page
  alongside it so both share one Mongoose origin) or an NTFS junction hack
  (`tools/html-preview/videos` → `%USERPROFILE%\Videos`, confirmed
  technically working — no admin rights needed, transparent to Mongoose's
  plain file APIs — but adds real complexity for a cosmetic-only win).
  Rejected once the owner saw it was solving a problem Lottie's tool didn't
  actually have: Lottie's picker reads files into memory and hands them to
  a JS library directly (no server needed), while `export.html` needs the
  *browser's own module loader* to fetch files over a real URL — a
  `webkitdirectory` input's `File` objects never expose a real absolute
  path a server could be pointed at (deliberate browser security), so
  there's no way to reuse Lottie's exact trick here.
- **`file://` picker page fetching a separately-served origin**: confirmed
  broken by direct test (a `file://` page's `fetch('http://localhost:8000/')`
  fails outright in Chromium/Edge — no CORS headers, and this build of
  `server.exe` has no flag to add any), not just theorized.

Settled on the simpler native-dialog flow instead (folder picker → spawn
server → open browser to the export directly), same shape as originally
planned, with three refinements added after hands-on testing surfaced real
issues:
- `Start-Process -ArgumentList` does not quote array elements — a folder
  path containing spaces (e.g. this repo's own path,
  "...Mecha Startup Sequencer Spinoff...") was silently split on whitespace
  by `server.exe`'s own arg parser, making it bind the wrong (truncated)
  directory and exit 1. Fixed by building one pre-quoted argument string
  instead of passing an array.
- This Mongoose v7.20 build's real flags are `-d`/`-l`, not the
  `-document_root`/`-listening_port` assumed during planning (confirmed by
  running the exe with no args) — `pick-and-serve.ps1` uses the real ones.
- A PowerShell-hosted `FolderBrowserDialog`/`MessageBox` launched from a
  minimized console window has no window of its own to inherit foreground
  focus from, and could open behind other windows entirely — confirmed by
  the owner hitting this on the invalid-folder warning (had to alt-tab to
  find it, easily read as "nothing happened" by a layperson). Fixed with an
  invisible, `TopMost`, zero-size owner `Form` passed to both
  `ShowDialog()`/`MessageBox.Show()` so they're reliably forced to the
  front.

Also found and fixed a real pre-existing bug in `export-html-template.js`
while hands-on-testing the previewer against a real user-made export (not
something the previewer itself introduced — it would have affected the
documented manual-`python`-server path too): `audio.ctx.resume()`'s promise
can simply never settle at all in some browsers (observed in the owner's
Firefox) rather than resolving to a still-`'suspended'` state as MDN's
autoplay-policy docs imply. The old code's bare `.then()/.catch()` on that
promise meant neither branch ever ran when it hung — the click-to-play
overlay stayed permanently `display:none` (unclickable) and the canvas
render loop, gated behind the overlay's click handler, never started
either: a genuine, permanent black screen with no way to recover, exactly
matching what the owner saw. Fixed with `Promise.race([resume, timeout(300ms)])`
so the overlay is now guaranteed to appear if `resume()` hasn't settled
promptly. Verified via a scripted Electron harness that overrides
`AudioContext.resume` to simulate the hang. While fixing this, also added a
"PRESS F5 TO REPLAY" hint (bottom-center, shown once the sequence finishes)
per the owner's request — a layperson who watches the export to the end had
no visible cue for how to watch it again.

That first version of the replay hint was plain text with no background,
placed bottom-center — the owner found it "nigh invisible" sitting right
next to Phase III's own HUD text at that same screen position, especially
against light-colored export themes. Redesigned to match `#start`'s own
treatment exactly: a full-screen `rgba(0,0,0,0.6)` dark overlay, centered
text, `display:flex` — guaranteed legible regardless of the export's own
palette, not just "dark text hoping for a dark background." Also added a
second, persistent hint (`#replayHint`, small text in a dark rounded-corner
"island" pinned to the bottom-right corner) that appears as soon as
playback actually starts (in `begin()`) and stays up for the whole runtime,
not just at the end — hidden again the moment the end-of-sequence overlay
takes over, so exactly one restart hint is ever visible at a time.

## 2026-07-24: HTML preview server no longer steals focus from the browser
`pick-and-serve.ps1` started the bundled preview server (`server.exe`) with
`-WindowStyle Normal`, then opened the browser afterward. The console window
ended up as the foreground window (nothing forces focus back onto a
subsequently-launched default-browser process — `SetForegroundWindow` is
notoriously unreliable for this on Windows, and a URL launch often hands off
to an existing browser process anyway), so the user picked their export
folder and landed on an unexplained console window full of a file listing,
with their actual preview hidden behind it. Rather than fight Windows'
foreground-lock rules with P/Invoke, changed the server launch to
`-WindowStyle Minimized` — it never takes focus in the first place, so the
browser (the only thing left requesting attention) simply stays in front.
Updated `preview_html.bat`'s comment block to match.

That alone wasn't enough when a browser was *already running*: opening a URL
then just hands off to the existing process/window rather than launching a
fresh one, and Windows' focus-stealing prevention still suppressed bringing
it forward in that case. Fixed with one added P/Invoke call,
`AllowSetForegroundWindow(-1)` (`ASFW_ANY`) right before the browser
`Start-Process`, which tells Windows to allow the *next* foreground request
from any process — covers the hand-off case without needing to hunt down
which window/process ends up actually owning the tab.

## 2026-07-25: build_exe.bat's nested-zip repack step removed
`build_exe.bat` used to `del` electron-builder's flat `dist/IGNITION-<ver>-
win.zip` and rebuild it via a PowerShell one-liner (stage a `_zipstage/
IGNITION/` folder, copy `win-unpacked/` into it, `Compress-Archive`) so
extraction nested everything under an `IGNITION\` folder instead of spilling
loose files into the user's Downloads. A run of the script produced no zip
at all — the repack step failed silently past `errorlevel`, and the root
cause was never actually isolated (the zip may have been open in another
program at the time; re-running the repack logic by hand afterward succeeded
without any changes). Rather than chase a one-time, unreproduced failure in
a step that exists purely for extraction-tidiness, the owner opted to drop
the step: `npm run dist` now stands as the whole build, its flat zip is the
final artifact, and re-nesting under a folder (if wanted for a given release)
is a manual post-step in WinRAR/7-Zip rather than an automated one. The
`extraFiles` bundling (README/guide/promo.md/CREDITS.txt/promo/tools) is
unaffected — that was always electron-builder's job via `package.json`, not
`build_exe.bat`'s.
