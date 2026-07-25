# IGNITION — startup sequence studio

<img width="1280" height="720" alt="cover_1280x720_img" src="https://github.com/user-attachments/assets/af3a2d30-98c4-41db-af5e-c8f0ee5e0a5e" />

<img width="1920" height="1020" alt="screenshot (1)" src="https://github.com/user-attachments/assets/2c1b2dc4-4037-4dec-8ab1-aa6a0907910e" />

## VIDEO:
https://www.youtube.com/watch?v=Q2czJLADIas

## GET IT HERE:
https://reactorcore.itch.io/ignition-mecha-startup-sequence-maker

## About

Make a cinematic boot-up video for your machine — mecha, starship, tank,
battle-station, gaming rig, anything with a reactor and an attitude.

Type a name, pick an emblem and a color theme, tweak the systems checklist,
hit **EXPORT**. Out comes a ~20-second 1080p60 video in three beats:

1. **WELCOME** — the screen powers on, tech lineart frames up, your machine's
   name, emblem, class, pilot and version present themselves.
2. **POWER UP** — a MechWarrior-style checklist marches down the screen
   (`REACTOR CORE … [ ONLINE ]`), capped by a huge **ALL SYSTEMS NOMINAL**.
3. **HUD ONLINE** — a first-person cockpit HUD assembles itself: compass,
   gauges, subsystem readouts, reticle. `READY.`

There are five export formats; MP4, WEBM (for OBS), PNG Images, HTML Animation, and Lottie/JSON Animation  — see "Export formats" below.

This is a Windows desktop app (Electron). The packaged build (`build_exe.bat`,
`dist/`) and the included `.bat` helper scripts are Windows-only, and some
file-path handling is written assuming a Windows filesystem. Running from
source on macOS/Linux may work but isn't tested or supported.

## Running from source

```
npm install
npm start
```

Fully offline once installed — no accounts, no telemetry, no server.

About 600 MB of disk space required for the dev version.
The final compiled exe is only 170 MB though.

Works smoothly on a medium-tier consumer-grade gaming laptop (ASUS TUF Gaming A15, for example.)

## Building the packaged app

```
npm run dist
```

(or double-click `build_exe.bat`, which also prompts you to bump the version
number first). Produces a zip in `dist/` containing the portable app plus
`guide.md` (the in-depth user guide), `promo.md`, `CREDITS.txt`, and a
`promo/` folder of screenshots. Unzip it and run `IGNITION.exe` — no
installer, no admin rights needed. Users can drop their own fonts, icons, and
sounds into the `resources/app/assets/` folder next to the exe; see
`guide.md` for details.

## Tips

- **SURPRISE ME** rerolls the whole machine — great for a starting point.
- Each phase (beat) can be switched off and has its own speed dial
  (×0.5–×5) — export just the welcome card, just the checklist, or the
  whole ride.
- Any accent color works; very dark colors flip the video into a bright
  "blueprint" mode. Title and terminal fonts are picked separately from the
  full bundled font library.
- **Signature sound**: pick (or dice-roll) three short sound clips — a
  power-up drone, a "major event" hit, and a quick-beeps sound — and the app
  builds the entire soundtrack from just those three. The drone gets
  stretched and pitched up gradually across the whole video into a
  power-up sweep, the major-event sound plays once normally and again
  slowed down under the finale, and the beeps sound covers every other
  click/ping, sped up and with tiny per-cue variation so identical beeps
  don't sound copy-pasted. One pitch knob re-tunes all three at once. (Full
  breakdown in `guide.md`.)
- Phase III (the HUD) is modular: 6 widget slots from a 37-widget catalog,
  12 reticle styles, and 4 navigation types (compass, sea, air, space) —
  sonar and depth for submarines, orbital trackers for spaceships, alien
  glyph feeds for the weird stuff.
- The **GREEN SCREEN / BLUE SCREEN / MAGENTA SCREEN** backgrounds export a
  flat key color so you can chroma-key the sequence over your own footage.
- The default CINEMA background can be fine-tuned independent of the accent
  color: a tone slider and colorize swatches in the LOOK section of the
  editor.
- Click any field and the preview jumps to the moment it affects.
- Space bar toggles playback; drag the timeline to scrub.

## Export formats

The OUTPUT section of the editor lets you pick what the **EXPORT** button
produces, by clicking one of five buttons:

- **VIDEO** — a standard MP4, for video textures, stream/trailer intros,
  green-screen overlays, or just sharing directly.
- **OVERLAY** — a WebM with a real transparent alpha channel, for
  OBS/VTuber-style compositing with no green screen needed.
- **IMAGE** — 3 PNG stills, one per phase at its most complete moment, for
  galleries, wallpapers, or reference.
- **HTML** — a self-contained folder that autoplays once when opened in a
  browser, for websites, game engines, or embedding elsewhere.
- **LOTTIE/JSON** — a Bodymovin/Lottie animation, editable in After Effects
  or usable directly in any Lottie player (web, mobile, Figma) — no video
  re-render needed to tweak it. Ships with a one-click offline preview tool
  (`preview_lottie.bat`) so you can check it without installing anything
  else.

Includes a previewer tool for both HTML and Lottie exports via separate .bat files.

## Running headless from the command line

Every export format can also be produced without opening the editor UI at
all, by launching the app with a command-line flag. This is meant for
testing and automation (e.g. scripting a batch of videos, or verifying a
change didn't break an export), not something a typical user needs — the
in-app EXPORT button covers normal use.

```
electron . --autoexport out.mp4 [--config machine.json]        # MP4 video
electron . --autoexportalpha out.webm [--config machine.json]   # alpha WebM (OVERLAY)
electron . --autoexportstills out_dir [--config machine.json]   # PNG stills (IMAGE)
electron . --autoexporthtml out_dir [--config machine.json]     # HTML folder
electron . --autoexportlottie out_dir [--config machine.json]   # Lottie/JSON folder
electron . --screenshot ui.png                                  # screenshot the editor itself
```

Notes:

- Run these from the project folder with `npm start`-style tooling, or
  against a packaged build via `IGNITION.exe --autoexport out.mp4` etc.
- `out.mp4` / `out.webm` / `out_dir` can be any path you want the output
  written to.
- `--config machine.json` is optional. Without it, the export uses
  IGNITION's default machine (the same one you see when you first open the
  app). With it, the export applies your own settings from a JSON file
  first — this is how automated tests can produce a video with a specific
  name, colors, widgets, etc. without clicking through the UI. The JSON
  shape matches the app's internal config; the easiest way to get one is to
  set up a machine in the editor and inspect what gets saved, or to modify
  a small patch on top of the defaults (only the fields you list are
  overridden).
- The app quits automatically once a headless export finishes.

See `DECISIONS.md` for design rationale and `CREDITS.txt` for asset
attribution (bundled icons are CC BY 3.0 from game-icons.net contributors).

## Contact

Have feedback, ideas, or found a bug? Contact me here:
Email: reactorcoregames@gmail.com

---

Made by Reactorcore
https://linktr.ee/reactorcore
(check out all my other cool stuff!)
