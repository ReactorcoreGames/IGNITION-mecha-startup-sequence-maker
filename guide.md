# IGNITION — User Guide

## Quick Start

1. Open `IGNITION.exe`. A finished example video is already playing on the right.
2. Type your machine's name in **01 YOUR MACHINE** and pick an emblem (4,000+ to search or browse).
3. Pick an accent color in **05 · LOOK**.
4. Click **EXPORT**, choose where to save, and wait for the progress bar — out comes a ready-to-post MP4.

That's the whole workflow — a first video takes about two minutes. Everything below is for when you want more control.

Feeling lazy or stuck? **🎲 SURPRISE ME** rerolls the entire machine — name, class, colors, fonts, widgets, sounds — and is a great way to discover looks you'd never dial in by hand.

## Export Formats Available
Besides MP4, you can go the section **07 OUTPUT** and choose a different export option for even more usecases:

1. **VIDEO** - "Standard 16:9 MP4 video, for ingame video textures, video/stream intros, green screen overlays, video sharing, etc."
2. **OVERLAY** - "WebM video with transparent background alpha channel - for OBS/Vtuber compositing, no green screen needed."
3. **IMAGE** - "3 PNG still images of each phase at their most complete state - for galleries, wallpapers, textures, reference, etc."
4. **HTML** - "Includes folder with HTML/CSS/JS + assets, autoplay once - for websites, game engines, CodePen galleries, etc."
5. **LOTTIE/JSON** - "Data for importing into After Effects via Bodymovin for further customization or for game engine use, but with reduced/missing features and a flat style."

## What the video is

IGNITION exports a "startup sequence": the boot-up animation a mecha, starship, tank, submarine, or AI core would play across its cockpit screen as it powers on. It tells a three-phase story:

- **Phase I · WELCOME** — the screen flickers to life, tech lineart frames up, your machine's emblem and name make their entrance, followed by your intro lines (class, pilot, version — or anything else).
- **Phase II · POWER UP** — a component checklist marches down the console (`REACTOR CORE … [ ONLINE ]`), capped by a big slamming finale message.
- **Phase III · HUD ONLINE** — a first-person cockpit HUD assembles itself: navigation instruments, gauges, widgets, and a reticle, landing fully powered up.

## The window layout

- **Left panel** — collapsible numbered sections controlling everything. Only the essentials start expanded; open the rest as you need them.
- **Right side** — the live preview with a play/pause button, a timeline you can drag to scrub, and phase markers. It updates instantly as you edit; clicking into most text fields jumps the preview to the exact moment that field affects.

The left panel's sections:

- **01 · YOUR MACHINE** — name and emblem/logo.

- **02 · PHASE I** — intro lines (one per line; `LABEL: text` renders a boxed tag — toggleable), the fully editable boot log (`{VER}` inserts your version), and the charge-meter label. Phase on/off checkbox and speed dial in the header.

- **03 · PHASE II** — the systems checklist (up to 12 rows, each with its own status word), the finale message, and the stamp impact (SUBTLE / STANDARD / HEAVY).

- **04 · PHASE III** — the HUD: environment (Ground / Sea / Air / Space nav instruments), reticle style (12 to pick from), NAV VARIATION (rerolls starting headings/altitudes/tilt), and six widget slots choosing from a 36-widget catalog, with a dice to randomize.

- **05 · LOOK** — accent color (swatches or ANY COLOR — very dark colors flip the video into a bright "blueprint" mode), background (dark cinema, or flat green/blue/magenta for chroma-keying) with a CINEMA TONE slider and CINEMA COLORIZE swatches to fine-tune the cinema background independent of the accent color, and separate title/terminal fonts from a 300+ font library, every one previewed.

- **06 · SOUND** — three sounds power the whole soundtrack: a power-up drone looped under the full video, a major-events sound, and a quick-beeps sound. Each has its own on/off, volume, and file (or dice); one pitch slider re-colors all three.

- **07 · OUTPUT** — a FORMAT chip row picks what the **EXPORT** button produces: VIDEO (standard MP4), OVERLAY (transparent-background WebM for OBS/compositing, no green screen needed), IMAGE (a PNG still of each phase), HTML (a folder you can drop into a website or game engine), or LOTTIE/JSON (Bodymovin/Lottie data for After Effects or any Lottie player). Also: resolution (144p–1080p)/frame rate (5–60 fps), which only apply to VIDEO and OVERLAY.

## Tips & creative uses

- **Phases are optional.** Export just Phase I as an animated title card, just Phase II as a "loading" gag, or just Phase III as an idle HUD loop. Each phase also has a ×0.5–×5 speed dial.
- **Compositing over your own footage is a power feature.** Either chroma-key the green/blue/magenta screen background over your gameplay footage, a talking-head cam, or a 3D render, or skip keying entirely and export the OVERLAY format (a WebM with a true transparent alpha channel) — your machine boots up *on top of* your content either way.
- **It doesn't have to be a war machine.** A coffee machine ("HEATING ELEMENT [ OK ]"), a streaming PC, a fictional company mainframe, a D&D artifact — the checklist text is yours.
- **Where to use the output:** game trailers and devlogs, stream starting-soon screens, YouTube intros/outros, Discord server hype posts, tabletop campaign props, con-booth loops, presentation openers, or April-Fools "OS updates".
- **Sound design in three clicks:** dice-roll each of the three sound slots until it feels right, then nudge the pitch slider. Because the drone is pitch-ramped across the whole video, even silly source sounds become convincing power-up sweeps.
- **Low resolutions are a style.** 240p/15fps exports look like found-footage from a 90s mission recorder — and the files are tiny.

## Adding your own assets

IGNITION reads its libraries from the `resources/app/assets/` folders inside the install (next to `IGNITION.exe`). You can add your own:

- **Fonts** — drop `.ttf`/`.otf` files into `assets/fonts`. They appear in both font pickers automatically (restart the app after adding).
- **Emblems** — drop `.png` files into `assets/images`. White-on-transparent or white-on-black images work best; they're automatically tinted to your accent color.
- **Sounds** — drop `.ogg`/`.wav`/`.mp3` files into `assets/audio`. Short, punchy sounds (under ~2 seconds) work best with the drone/beeps system. Loudness is normalized automatically at load, so you don't need to level-match them.

### How the three sound slots actually turn into a soundtrack

If you browse `assets/audio` or drop in your own clips, you'll notice IGNITION
never just "plays a sound" — the same three source files get reused all over
the video and somehow come out sounding varied. Here's what's actually
happening under the hood:

- **DRONE isn't looped straight — it's stretched and pitch-ramped.** Your
  drone file loops for the entire video's length, but its playback speed
  climbs steadily from slow/low-pitched at the start to fast/high-pitched by
  the end (with a matching filter sweep from muffled to bright). That's what
  turns almost any hum, wind, or engine recording into a convincing "powering
  up" sweep — the effect comes from the ramp, not from the source file being
  special.
- **MAJOR plays twice, at two different speeds.** It plays once at normal
  speed for the power-on moment, and again at half-speed (an octave lower,
  stretched out) under the finale stamp — so the same file gives you a sharp
  "on" hit and a deep "impact" thud.
- **BEEPS covers everything else, mostly sped up.** Every other cue — intro
  beep, emblem sweep, name-slam, checklist "OK" ticks, HUD navigation
  clicks — reuses the BEEPS file played back at roughly double speed (so a
  low clunky sound becomes a crisp, high beep), except the closing "ready"
  ping, which plays it at half speed instead for a lower, more final-sounding
  tone.
- **Every beep cue gets a tiny random speed jitter.** Each checklist tick or
  HUD click nudges the playback rate slightly (a few percent, deterministic
  per-cue rather than truly random) so a row of a dozen identical "OK" beeps
  doesn't sound like the exact same sample copy-pasted twelve times in a row.
- **One pitch slider re-tunes all three at once**, and volumes/on-off are
  independent per slot — so the same three files can sound like a completely
  different machine just by re-rolling the dice or nudging pitch, which is
  why two users' exports rarely sound alike even from similar source packs.
- **Loudness normalization happens automatically when a file loads** (see
  above) — it measures the loudest ~46ms window of the clip and scales it to
  a consistent target level, capped so it won't clip. This is why you can
  drop in wildly mismatched CC0 packs (some recorded quiet, some hot) and not
  have to manually level them yourself.

None of this needs any prep on your part — just drop a file in and dice-roll
it (see "Sound design in three clicks" above). The variety comes entirely
from how the engine reuses and reshapes the three files, not from anything
you need to do to them first.

Generally this system was designed with very short 1-3 second sound clips in mind for all three slots, while longer sounds may end up being obnoxious or overly drawn out.

## Using the HTML export

The HTML export gives you a folder (`export.html` + an `export_assets/`
folder) meant to be dropped into a website or game engine — but if you
double-click `export.html` and open it straight from disk, you'll see a
**black screen**. This is a browser security restriction (not a bug): browsers
block the kind of file-loading `export.html` needs when opened via a
`file://` path. It works fine once the folder is actually served over
`http://`, which happens automatically once you upload it anywhere real:

- **itch.io** — upload the whole `{name}-html` folder as a zip, check "This
  file will be played in the browser," and itch serves it correctly. This is
  the easiest path if your end goal is itch.io anyway.
- **GitHub Pages / Netlify / any web host** — upload the folder's contents;
  it'll work as soon as it's served over `http://`/`https://`.

**Just want to preview it locally?** Run `preview_html.bat` (in the same
folder as IGNITION.exe) — pick the exported `{name}-html` folder in the
dialog that pops up, and it starts a tiny local server and opens your
browser to the preview automatically. No install, no typing commands, no
internet connection needed. A console window stays open while the server is
running — close it when you're done.

If you'd rather not use that: open a terminal in the exported folder and
run a tiny local server yourself, e.g. `python -m http.server 8000` (if
Python is installed) or `npx serve .` (if Node is installed), then visit
`http://localhost:8000/export.html` in your browser. Closing the terminal
stops the server. (`preview_html.bat` is for previewing only — for actually
publishing the export, use one of the itch.io/GitHub Pages/web-host paths
above.)

Once you're looking at it, click anywhere on the page to start playback —
your browser requires a click before it'll allow sound to play. A small
"PRESS F5 TO RESTART" hint stays in the corner the whole time it's playing,
and a bigger "PRESS F5 TO REPLAY" screen appears once the sequence
finishes; refresh the page to watch it again either way.

## Using the Lottie/JSON export

Lottie is an animation-data format — a description of shapes/text/keyframes,
not a video — mainly used with Adobe After Effects (via the Bodymovin
plugin) or embedded directly in websites/apps/game engines via a Lottie
player library (lottie-web, React Native, Flutter, Figma all support it
natively, no After Effects required). If you've never touched Lottie
before, here's what you actually got and how to use it:

- **Three JSON files, one per phase** — `export_lottie_welcome.json`,
  `_checklist.json`, `_hud.json` (Phase I/II/III). Each is a fully
  independent animation starting at its own time 0; only enabled phases are
  included. There's no single combined file — import/play them separately.
- **`fonts/`** — the actual font files your export used. Lottie's format
  only stores font *names* in a text layer, never the glyph data, so a
  player needs these bundled alongside the JSON to render text correctly.
- **`images/`** — your emblem PNG, if you set one.
- **`export.wav`** — the full audio mix, baked once as an ordinary sibling
  file. Lottie has no audio-sync mechanism at all, so this file is **not**
  linked to the JSON's keyframes — you sync it up yourself afterward (e.g.
  in a video editor, or manually in AE).
- **`README.txt`** — a copy of this same information, for when you're
  looking at the export folder without the guide open.

**To use in After Effects:** import one of the phase `.json` files with
Adobe's free Bodymovin/Lottie plugin — you get a live, editable
shape/text-layer composition you can retime, recolor, or add to.

**For anything else** (a website, a game engine, an app): hand the JSON to
a Lottie player library directly — no AE needed. This is the "as data"
path; the specifics depend entirely on where you're embedding it, so
consult that platform's own Lottie-loading docs.

**Just want to peek at it?** Run `preview_lottie.bat` (in the same folder as
IGNITION.exe) — it opens a small built-in preview page in your browser.
Click "Pick export folder…" and select the exported `*-lottie` folder
directly; it plays back with your real fonts, your real emblem (correctly
tinted/masked, same as the video), and a play/pause + scrubber. No install,
no server, no internet connection needed.

This is different from dragging a `.json` file into a random *online*
Lottie preview tool — those only ever see the single file you drop in, not
the `fonts/`/`images/` siblings next to it, so expect **fallback fonts**
(your chosen fonts won't load) and **no emblem image** (broken image
reference) from those. Fine for a rough shape/timing check, but use
`preview_lottie.bat` (or After Effects) for anything you actually want to
judge visually.

A few quirks specific to this export:

- **Phase-speed dials are ignored.** Lottie always bakes natural 1x timing
  regardless of what you set in IGNITION's per-phase speed dial. Retime it
  afterward in AE (precomp speed) if you want it faster/slower — and if you
  do, re-export the WAV too, since retiming does **not** resync the bundled
  audio.
- **Live-counting numbers freeze** at their final value (clocks, gauge %,
  APO/PERI/VEL, etc.) rather than animating a tick-up, to keep file size
  sane.
- **A few HUD widgets get auto-swapped.** Not every widget translates
  cleanly to Lottie's keyframe format; if your HUD used one that doesn't,
  the export silently substitutes a similar compatible widget into that
  slot. Worth a glance at the exported HUD to confirm you're happy with it.

## Technical notes

- Exports are **frame-perfect and deterministic**: the exporter re-renders every frame rather than recording the preview, so a slow machine produces the identical output, just slower.
- The VIDEO format is always 16:9 MP4 (H.264 + AAC), compatible with every editor and platform. OVERLAY is 16:9 WebM (VP9 + Opus) with a true alpha channel.
- **Fully offline.** No accounts, no telemetry, no network access. Nothing leaves your machine.
- If a sound slot is disabled or its file missing, the rest of the mix still works.
- The `{VER}` placeholder in the boot log pulls from an intro line whose label starts with "VER" (e.g. `VERSION: MK.IV`).

## Contact

Have feedback, ideas, or found a bug? Contact me here:
Email: reactorcoregames@gmail.com

---

Made by Reactorcore
https://linktr.ee/reactorcore
(check out all my other cool stuff!)