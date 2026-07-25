// Lottie description layer: mirrors draw.js/draw-hud.js/draw-widgets.js's
// per-element choreography, but emits Bodymovin shape/text layers with baked
// keyframes instead of canvas calls. Imports the SAME timing/easing helpers
// from draw-util.js (seg/lerp/hash/easeOutCubic/flickerIn/typeCount) so
// keyframed motion matches the live preview exactly, not a drifting
// reimplementation. See export-output-expansions.md item 4 and the approved
// plan (C:\Users\Mongoose\.claude\plans\implement-item-4-from-eventual-pizza.md)
// for full decided scope, drops, and the three keyframe strategies used here.
//
// Every function takes (cfg, tl, theme, t0local) where t0local is the
// element's own start time relative to its containing precomp (precomps are
// built per-phase in exporter-lottie.js at each phase's own canonical
// [c0, c1] window, so all times here are canonical-time minus that phase's c0).
//
// Split across three files as the widget count grew (this one was becoming
// unwieldy): this file holds beat 1/2 fixed chrome (tech frame, name reveal,
// boot log, checklist labels/status, finale stamp), the widget-slot shared
// helpers (SLOT_RECTS, slotEntryTransform, widgetFrameLayers), and the first
// 3 catalog widgets (gauges/radar/clock — the "one per bucket" worked
// examples). `lottie-widgets-nav.js` holds nav-domain instruments + reticles
// (not slot content, their own fixed screen position).
// `lottie-widgets-catalog.js` holds the batched remaining LOTTIE_OK widgets
// (scaffolded, not yet populated). Nav/reticle functions are re-exported
// below so existing single-module import sites keep working.

import { hash } from './draw-util.js';
import { DEFAULT_BOOT_LOG, versionText } from './config.js';
import {
  shapeLayer, textLayer, textDocument, textAnimatedProp, typewriterTextKf, shapeGroup, rectItem, pathItem, fillItem,
  strokeItem, trimItem, closedFormKf, collapsedLinearKf, denseWindowKf, staticProp, imageLayer,
} from './lottie-build.js';

// ---------------------------------------------------------------- background
// renderFrame's base fill (draw.js:52-54) before the radial vignette
// (dropped per the plan's flat-fill compromise — Lottie handles flat fills
// natively, the vignette gradient does not translate cleanly and isn't worth
// reproducing via a gradient fill + mask). Must be the backmost layer of
// every phase precomp, same as the live renderer paints it first.
export function backgroundLayer(theme, phaseStart, phaseEnd) {
  return shapeLayer({
    name: 'background',
    ip: 0,
    op: phaseEnd - phaseStart,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([960, 540, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('bg', [
      { ty: 'rc', nm: 'rect', p: staticProp([0, 0]), s: staticProp([1920, 1080]), r: staticProp(0) },
      fillItem(theme.bg, 100),
    ])],
  });
}

// ---------------------------------------------------------------- tech frame
// drawTechFrame (draw.js:106-150): 4 corner L-brackets (each a double stroke,
// outer full-alpha + an inner fainter offset echo) growing outward from each
// corner over seg(t, tl.b1.frame, 1.3) eased with easeOutCubic, plus a row of
// center tick marks straddling the top/bottom margins that fades/spreads in
// over the same window (p-scaled opacity AND spread, not just opacity — see
// tickOffsetsAt below). A correct trim-path use for the brackets — an
// L-shaped stroke path growing from one end.
//
// Called once per phase (welcome/checklist/hud), always re-triggering its own
// 1.3s grow-in at LOCAL time 0.55s (tl.b1.frame's own value, not offset by
// phaseStart) rather than the single absolute canonical instant the frame
// first drew at in the live app. drawTechFrame itself is unconditional
// shared chrome (draw.js:80, runs every frame of every beat), so on canvas
// it only ever plays this reveal once, at the very start of the whole video,
// then stays static; here each phase's own JSON is an independent
// composition with its own local time 0, so re-triggering per phase is the
// closest per-file equivalent to "the frame is already there when this
// phase's content starts" — the alternative (anchoring to the literal
// canonical timestamp) leaves the reveal's keyframes stranded before local
// time 0 for phase 2/3, which bakes to a frame that's simply already fully
// formed and never animates. If phases are later chained back-to-back in an
// editor, trim the repeated reveal on phases 2/3's frame layers (or extend
// phase 1's) — see the phase-per-file rationale in DECISIONS.md.

const FRAME_MARGIN = 42;
const FRAME_LEG = 240;
const FRAME_LOCAL_T0 = 0.55; // tl.b1.frame's own value; re-used as each phase's own local trigger time

function cornerVertices(x, y, dx, dy) {
  // matches draw.js: moveTo(x+L*dx,y) -> lineTo(x,y) -> lineTo(x,y+L*dy)
  return [
    [x + FRAME_LEG * dx, y],
    [x, y],
    [x, y + FRAME_LEG * dy],
  ];
}

// matches draw.js:129-131: the fainter inner echo starts 14px in from the
// corner and its legs are 0.55x the main leg length, same growth phase p.
function cornerEchoVertices(x, y, dx, dy) {
  const ex = x + 14 * dx, ey = y + 14 * dy;
  return [
    [ex + FRAME_LEG * 0.55 * dx, ey],
    [ex, ey],
    [ex, ey + FRAME_LEG * 0.55 * dy],
  ];
}

export function techFrameLayers(theme, phaseEnd, phaseStart = 0) {
  const t0 = FRAME_LOCAL_T0;
  const dur = 1.3;
  const precompDur = phaseEnd - phaseStart;
  const corners = [
    [FRAME_MARGIN, FRAME_MARGIN, 1, 1],
    [1920 - FRAME_MARGIN, FRAME_MARGIN, -1, 1],
    [FRAME_MARGIN, 1080 - FRAME_MARGIN, 1, -1],
    [1920 - FRAME_MARGIN, 1080 - FRAME_MARGIN, -1, -1],
  ];
  const layers = [];
  corners.forEach(([x, y, dx, dy], i) => {
    const trimEnd = closedFormKf(t0, dur, 0, 100, 'easeOutCubic');
    layers.push(shapeLayer({
      name: `techframe_corner${i + 1}`,
      ip: Math.max(0, t0),
      op: precompDur,
      shapes: [
        shapeGroup(`corner${i + 1}`, [
          pathItem(cornerVertices(x, y, dx, dy), false),
          strokeItem(theme.accent, 3, 85),
          trimItem(staticProp(0), trimEnd),
        ]),
      ],
    }));
    const echoTrimEnd = closedFormKf(t0, dur, 0, 100, 'easeOutCubic');
    layers.push(shapeLayer({
      name: `techframe_corner${i + 1}_echo`,
      ip: Math.max(0, t0),
      op: precompDur,
      shapes: [
        shapeGroup(`corner${i + 1}_echo`, [
          pathItem(cornerEchoVertices(x, y, dx, dy), false),
          strokeItem(theme.accent, 3, 40),
          trimItem(staticProp(0), echoTrimEnd),
        ]),
      ],
    }));
  });

  // center tick marks (draw.js:136-148): 9 ticks (4 each side of center,
  // alternating long/short) straddling the top and bottom margins, spreading
  // outward from W/2 and fading in together over the same p ramp as the
  // corners. p = seg(t, t0, dur) is a clamped-linear fraction of time, and
  // both spread (160*p) and opacity (0.5*p) are themselves linear in p, so
  // position and opacity are each genuine 2-keyframe closed-form linear
  // tracks — no dense sampling needed despite depending on the same ramp.
  const tickDur = 1.3;
  for (let i = -4; i <= 4; i++) {
    const big = i % 2 === 0;
    const legLen = big ? 14 : 8;
    [1, -1].forEach((side) => {
      // side=1: top margin ticks pointing down into frame; side=-1: bottom
      // margin ticks pointing up into frame — matches draw.js's two moveTo/
      // lineTo pairs per i.
      const yBase = side === 1 ? FRAME_MARGIN : 1080 - FRAME_MARGIN - legLen;
      const xFrom = 960; // spread=0 at t0
      const xTo = 960 + i * 40; // spread=160 at t0+dur, spread/4 per tick step
      const posProp = closedFormKf(t0, tickDur, [xFrom, yBase + legLen / 2, 0], [xTo, yBase + legLen / 2, 0], 'linear');
      const opacityProp = closedFormKf(t0, tickDur, 0, 50, 'linear');
      layers.push(shapeLayer({
        name: `techframe_tick_${side === 1 ? 'top' : 'bot'}_${i}`,
        ip: Math.max(0, t0),
        op: precompDur,
        transform: { o: opacityProp, r: staticProp(0), p: posProp, a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
        shapes: [shapeGroup('tick', [
          pathItem([[0, -legLen / 2], [0, legLen / 2]], false),
          strokeItem(theme.accent, 2, 100),
        ])],
      }));
    });
  }
  return layers;
}

// ---------------------------------------------------------------- power cell
// drawBeat1's "charging bar, top-right" (draw.js:202-218): a label + percent
// readout (whole-block flickerIn fade-in, not per-char) above an outline bar
// that fills left-to-right via easeOutCubic — closed-form width growth, same
// pattern as nameRuleLayer's underline. The live percent readout is
// live-counting (Math.floor(easeOutCubic(chg)*100)), so per the
// frozen-numeric decision it freezes at its settled 100% value rather than
// getting a text-keyframe track.
export function powerCellLayers(cfg, tl, theme, phaseStart, phaseEnd) {
  const t0 = tl.b1.bootLog - phaseStart;
  const dur = 2.2;
  const precompDur = phaseEnd - phaseStart;
  const lbl = (cfg.chargeLabel || 'PWR CELL CHARGE').toUpperCase();
  const opacityProp = denseWindowKf(t0, t0 + 0.22, precompDur, (t) => {
    const dt = t - t0;
    const fi = Math.floor(dt * 60);
    return (hash(fi) < 0.45 ? 0.25 : 1) * 100;
  }, 100);
  // fillRect(W-327,123,234*p,6) is left-anchored (grows rightward from a
  // fixed left edge), but a Lottie rect's own position is its CENTER — so
  // both the rect's size (0->234 wide) AND its center-x (left-edge+width/2,
  // i.e. also animated) must grow together, not just size alone, or the fill
  // would grow symmetrically outward from a fixed center instead.
  const fillLeftX = 1593, fillW = 234, fillH = 6;
  const sizeProp = closedFormKf(t0, dur, [0, fillH, 100], [fillW, fillH, 100], 'easeOutCubic');
  const fillPosProp = closedFormKf(t0, dur, [fillLeftX, 126, 0], [fillLeftX + fillW / 2, 126, 0], 'easeOutCubic');
  return [
    textLayer({
      name: 'power_cell_label',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([1830, 106, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(`${lbl} 100%`, {
        fontFamily: theme.monoFont, fontSize: 17, fillColor: theme.accent, justify: 1,
      }) }]),
    }),
    shapeLayer({
      name: 'power_cell_outline',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: closedFormKf(t0, 0.01, 0, 90, 'linear'), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('outline', [rectItem({ size: [240, 12], position: [1590 + 120, 126] }), strokeItem(theme.accent, 2, 100)])],
    }),
    shapeLayer({
      name: 'power_cell_fill',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: closedFormKf(t0, 0.01, 0, 90, 'linear'), r: staticProp(0), p: fillPosProp, a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('fill', [{ ty: 'rc', nm: 'rect', p: staticProp([0, 0]), s: sizeProp, r: staticProp(0) }, fillItem(theme.accent, 100)])],
    }),
  ];
}

// ---------------------------------------------------------------- intro lines
// Beat 1 free-form intro rows (draw.js:283-326): up to 6 "LABEL: value" or
// plain-value lines, centered, staggered 0.3s apart, each a whole-line
// flickerIn fade-in + typeCount typewriter (same two-part pattern as
// bootLogLayers). Unlike boot log's fixed left position, layout is centered
// and depends on measured text width (label chip + value), so
// exporter-lottie.js pre-measures each row the same way it does for the name
// letters and passes the result in as `rowMetrics`.
export function introLinesLayers(tl, theme, phaseStart, phaseEnd, rows, rowMetrics) {
  const precompDur = phaseEnd - phaseStart;
  const layers = [];
  rows.forEach((row, i) => {
    const m = rowMetrics[i];
    const t0 = tl.b1.info - phaseStart + i * 0.3;
    const value = row.value.toUpperCase();
    const label = row.label ? row.label.toUpperCase() : null;
    const opacityProp = denseWindowKf(t0, t0 + 0.22, precompDur, (t) => {
      const dt = t - t0;
      const fi = Math.floor(dt * 60);
      return (hash(fi + (40 + i) * 91) < 0.45 ? 0.25 : 1) * 100;
    }, 100);
    if (label) {
      layers.push(shapeLayer({
        name: `intro_chip_${i}`,
        ip: Math.max(0, t0),
        op: precompDur,
        transform: { o: opacityProp, r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
        shapes: [shapeGroup('chip', [rectItem({ size: [m.chipW - 14, m.chipH], position: [m.x + (m.chipW - 14) / 2, m.boxTop + m.chipH / 2] }), strokeItem(theme.accent, 1.5, 100)])],
      }));
      layers.push(textLayer({
        name: `intro_chip_label_${i}`,
        ip: Math.max(0, t0),
        op: precompDur,
        transform: { o: opacityProp, r: staticProp(0), p: staticProp([m.x + (m.chipW - 14) / 2, m.boxTop + m.chipH / 2 + m.chipPx * 0.36, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
        textProp: textAnimatedProp([{ t: 0, value: textDocument(label, {
          fontFamily: theme.monoFont, fontSize: m.chipPx, fillColor: theme.accent, justify: 2,
        }) }]),
      }));
    }
    const textProp = typewriterTextKf(value, t0 + 0.1, 30, precompDur, (shown, partial) => textDocument(
      shown + (partial ? '▮' : ''), { fontFamily: theme.monoFont, fontSize: m.vpx, fillColor: theme.bright, justify: 0 }
    ));
    layers.push(textLayer({
      name: `intro_value_${i}`,
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([m.valueX, m.y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp,
    }));
  });
  return layers;
}

// ---------------------------------------------------------------- emblem
// drawEmblem (draw.js:352-396): two concentric spin-in arc rings (trim-path
// reveal, easeOutCubic, closed-form) around the emblem icon, which fades/
// scales in (easeOutCubic, closed-form) once the arcs complete. shadowBlur
// glow and the icon's flickerIn stutter are dropped (glow-family compromise,
// same bucket as name-letter's own dropped RGB-split/glow). Only emitted
// when cfg.emblem is set — Lottie's imageAsset id must match one built by
// exporter-lottie.js's assets array. imageWidth/imageHeight are the source
// PNG's native pixel size (needed to compute the % scale that lands the
// image at the same on-screen size draw.js draws it at, since Lottie image
// layers render at native resolution with no destination-size parameter of
// their own, unlike ctx.drawImage's explicit s/s args).
export function emblemLayers(cfg, tl, theme, phaseStart, phaseEnd, imageRefId, imageWidth, imageHeight) {
  if (!cfg.emblem) return [];
  const t0 = tl.b1.emblem - phaseStart;
  const precompDur = phaseEnd - phaseStart;
  const cx = 1920 / 2, cy = 360, r = 165;
  const layers = [];
  [
    { rr: r, dur: 1.1, opacity: 90, stroke: 4 },
    { rr: r - 14, dur: 1.1, opacity: 55, stroke: 2 },
  ].forEach(({ rr, dur, opacity, stroke }, i) => {
    const trimEnd = closedFormKf(t0, dur, 0, 100, 'easeOutCubic');
    layers.push(shapeLayer({
      name: `emblem_ring${i}`,
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: staticProp(opacity), r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('ring', [
        { ty: 'el', nm: 'ellipse', p: staticProp([0, 0]), s: staticProp([rr * 2, rr * 2]) },
        strokeItem(theme.accent, stroke, 100),
        trimItem(staticProp(0), trimEnd),
      ])],
    }));
  });
  const iconT0 = t0 + 0.55;
  const s = r * 1.16; // on-screen size, matches drawImage(-s/2,-s/2,s,s) in draw.js
  const finalPct = (s / imageWidth) * 100;
  const fromPct = finalPct * 1.25;
  const scaleProp = closedFormKf(iconT0, 0.7, [fromPct, fromPct, 100], [finalPct, finalPct, 100], 'easeOutCubic');
  const opacityProp = closedFormKf(iconT0, 0.7, 0, 100, 'easeOutCubic');
  layers.push(imageLayer({
    name: 'emblem_icon',
    refId: imageRefId,
    ip: Math.max(0, iconT0),
    op: precompDur,
    transform: { o: opacityProp, r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([imageWidth / 2, imageHeight / 2, 0]), s: scaleProp },
  }));
  return layers;
}

// ---------------------------------------------------------------- name reveal
// drawBeat1 NAME section (draw.js:222-264): one text layer per letter.
// Opacity: dense-sampled only within that letter's own flickerIn stutter
// window (dt <= 0.22s), then a hold-at-1 keyframe. Scale: closed-form pop
// (1 + 0.25*(1-easeOutCubic(seg(t,lt,0.16))), jitter-free) from 125 -> 100.
// RGB chromatic-split + shadowBlur glow: dropped (glow-family compromise).

export function nameLetterLayers(cfg, tl, theme, phaseStart, phaseEnd, letterMetrics) {
  const name = (cfg.name || 'UNNAMED').toUpperCase();
  const nameT = tl.b1.name - phaseStart;
  const perLetter = 0.05;
  const layers = [];
  for (let i = 0; i < name.length; i++) {
    if (name[i] === ' ') continue;
    const lt = nameT + i * perLetter;
    const opacityProp = denseWindowKf(lt, lt + 0.22, phaseEnd - phaseStart, (t) => {
      const dt = t - lt;
      if (dt < 0) return 0;
      const fi = Math.floor(dt * 60);
      return (hash(fi + (i + 11) * 91) < 0.45 ? 0.25 : 1) * 100;
    }, 100); // flickerIn always settles at 1 (100%) once dt > 0.22
    const scaleProp = closedFormKf(lt, 0.16, [125, 125, 100], [100, 100, 100], 'easeOutCubic');
    const m = letterMetrics[i];
    layers.push(textLayer({
      name: `name_letter${i}`,
      ip: Math.max(0, lt),
      op: phaseEnd - phaseStart,
      transform: {
        o: staticProp(100), r: staticProp(0),
        p: staticProp([m.x, 660, 0]), a: staticProp([0, 0, 0]), s: scaleProp,
      },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(name[i], {
        fontFamily: theme.displayFont, fontSize: m.px, fillColor: theme.bright, justify: 2,
      }) }]),
    }));
    layers[layers.length - 1].ks.o = opacityProp;
  }
  return layers;
}

// ---------------------------------------------------------------- boot log
// drawBootLog (draw.js:331-350): up to 6 lines in the top-left corner, each
// starting t0 + i*0.28, typed at 60 cps via typeCount, opacity is a flat
// 0.75 * flickerIn(t, lt, 70+i) fade-in (not a per-character stutter — one
// flicker window for the whole line). Text content is character-transition-
// bounded per the plan (NOT trim-path — typeCount is a discrete count, no
// stroke to reveal).
export function bootLogLayers(cfg, theme, phaseStart, phaseEnd) {
  const t0base = 0.8 - phaseStart; // tl.b1.bootLog, relative to this precomp
  const ver = versionText(cfg);
  const lines = (cfg.bootLog || DEFAULT_BOOT_LOG)
    .split('\n')
    .slice(0, 6)
    .map((l) => l.replace('{VER}', ver ? ver.toUpperCase() : 'CORE').toUpperCase());
  const precompDur = phaseEnd - phaseStart;
  return lines.map((line, i) => {
    const lt = t0base + i * 0.28;
    const textProp = typewriterTextKf(line, lt, 60, precompDur, (shown, partial) => textDocument(
      shown + (partial ? '▮' : ''), { fontFamily: theme.monoFont, fontSize: 17, fillColor: theme.accent, justify: 0 }
    ));
    const opacityProp = denseWindowKf(lt, lt + 0.22, precompDur, (t) => {
      const dt = t - lt;
      const fi = Math.floor(dt * 60);
      return (hash(fi + (70 + i) * 91) < 0.45 ? 0.25 : 1) * 75;
    }, 75);
    return textLayer({
      name: `bootlog_${i}`,
      ip: Math.max(0, lt),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([90, 96 + i * 26, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp,
    });
  });
}

// ---------------------------------------------------------------- checklist labels
// Beat 2 system-line label typewriter (draw.js:437-450): one line per
// cfg.systems entry, typed at 55 cps from L.start, opacity a flat
// flickerIn(t, L.start, 100+i) fade-in (whole-line flicker, not per-char).
// '> ' prefix is part of the static-position text, typed content follows it.
export function checklistLabelLayers(cfg, tl, theme, phaseStart, phaseEnd) {
  const b = tl.b2;
  const precompDur = phaseEnd - phaseStart;
  const lineH = Math.min(64, 560 / Math.max(1, cfg.systems.length));
  const yTop = 250;
  const layers = [];
  cfg.systems.forEach((sys, i) => {
    const L = b.lines[i];
    if (!L) return;
    const label = ('' + (sys.label || '—')).toUpperCase();
    const t0 = L.start - phaseStart;
    const y = yTop + i * lineH;
    const textProp = typewriterTextKf(label, t0, 55, precompDur, (shown) => textDocument(
      '> ' + shown, { fontFamily: theme.monoFont, fontSize: 29, fillColor: theme.bright, justify: 0 }
    ));
    const opacityProp = denseWindowKf(t0, t0 + 0.22, precompDur, (t) => {
      const dt = t - t0;
      const fi = Math.floor(dt * 60);
      return (hash(fi + (100 + i) * 91) < 0.45 ? 0.25 : 1) * 100;
    }, 100);
    layers.push(textLayer({
      name: `checklist_label_${i}`,
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([130, y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp,
    }));
  });
  return layers;
}

// underline rule (draw.js:266-281): easeOutExpo width expand, closed-form.
export function nameRuleLayer(tl, theme, phaseStart, phaseEnd) {
  const t0 = tl.b1.rule - phaseStart;
  const widthProp = closedFormKf(t0, 0.5, [0, 4, 100], [840, 4, 100], 'easeOutExpo');
  return shapeLayer({
    name: 'name_rule',
    ip: Math.max(0, t0),
    op: phaseEnd - phaseStart,
    transform: { o: staticProp(95), r: staticProp(0), p: staticProp([960, 706, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('rule', [
      { ty: 'rc', nm: 'rect', p: staticProp([0, 0]), s: widthProp, r: staticProp(0) },
      fillItem(theme.accent, 95),
    ])],
  });
}

// ---------------------------------------------------------------- checklist
// System-line status slam (draw.js:452-483): closed-form easeOutBack scale
// (1.9 -> 1) + opacity ramp. shadowBlur flash dropped. Fading strikethrough
// line kept (cheap, closed-form opacity ramp).

export function checklistStatusLayers(cfg, tl, theme, phaseStart, phaseEnd, statusHalfWidths) {
  const b = tl.b2;
  const layers = [];
  cfg.systems.forEach((sys, i) => {
    const L = b.lines[i];
    if (!L) return;
    const status = ('' + (sys.status || 'ONLINE')).toUpperCase();
    const t0 = L.status - phaseStart;
    const y = 250 + i * Math.min(64, 560 / Math.max(1, cfg.systems.length)) - 10;
    const scaleProp = closedFormKf(t0, 0.2, [190, 190, 100], [100, 100, 100], 'easeOutBack');
    layers.push(textLayer({
      name: `status_${i}`,
      ip: Math.max(0, t0),
      op: phaseEnd - phaseStart,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([1010 + statusHalfWidths[i], y, 0]), a: staticProp([0, 0, 0]), s: scaleProp },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(`[ ${status} ]`, {
        fontFamily: theme.monoFont, fontSize: 29, fillColor: theme.accent, justify: 2,
      }) }]),
    }));
    // fading strikethrough line under the slammed status
    const lineOpacity = closedFormKf(t0, 0.3, 50, 0, 'linear');
    layers.push(shapeLayer({
      name: `status_line_${i}`,
      ip: Math.max(0, t0),
      op: phaseEnd - phaseStart,
      transform: { o: lineOpacity, r: staticProp(0), p: staticProp([750, y + 22, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('line', [
        pathItem([[-630, 0], [630, 0]], false),
        strokeItem(theme.accent, 1.5, 100),
      ])],
    }));
  });
  return layers;
}

// ---------------------------------------------------------------- finale
// Finale stamp (draw.js:511-573): text scale pop-in (easeOutExpo, closed-
// form), corner brackets (opacity stagger), ring pulses (closed-form radius
// + opacity). Dark veil kept (plain opacity ramp, not shadowBlur). shadowBlur
// pulse glow + screen shake: dropped.

// Bodymovin layer array order is FRONT-TO-BACK (index 0 = topmost, same as
// AE's own layer panel) — the opposite of typical SVG paint order. Pushed
// here as: rings (frontmost) -> text -> veil (backmost, sits over the
// checklist content but under the stamp itself) so the veil actually dims
// the console behind it without also dimming the stamp it's meant to
// showcase.
export function finaleStampLayers(cfg, tl, theme, phaseStart, phaseEnd) {
  const b = tl.b2;
  const t0 = b.finale - phaseStart;
  const text = (cfg.finale || 'ALL SYSTEMS NOMINAL').toUpperCase();
  const layers = [];

  // ring pulses: radius grows via easeOutCubic, opacity fades (1-easeOutCubic) — both closed-form
  const ringDefs = [[90, 620], [60, 470], [120, 780]];
  ringDefs.forEach(([r0, spread], i) => {
    const radiusProp = closedFormKf(t0, 0.9, [r0 * 2, r0 * 2], [(r0 + spread) * 2, (r0 + spread) * 2], 'easeOutCubic');
    const opacityProp = closedFormKf(t0, 0.9, 80, 0, 'easeOutCubic');
    layers.push(shapeLayer({
      name: `finale_ring${i}`,
      ip: Math.max(0, t0),
      op: phaseEnd - phaseStart,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([960, 526, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('ring', [
        { ty: 'el', nm: 'ellipse', p: staticProp([0, 0]), s: radiusProp },
        strokeItem(theme.accent, 5, 100),
      ])],
    }));
  });

  // stamp text: scale pop-in via easeOutExpo
  const scaleProp = closedFormKf(t0, 0.32, [260, 260, 100], [100, 100, 100], 'easeOutExpo');
  layers.push(textLayer({
    name: 'finale_text',
    ip: Math.max(0, t0),
    op: phaseEnd - phaseStart,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([960, 520, 0]), a: staticProp([0, 0, 0]), s: scaleProp },
    textProp: textAnimatedProp([{ t: 0, value: textDocument(text, {
      fontFamily: theme.displayFont, fontSize: 92, fillColor: theme.bright, justify: 2,
    }) }]),
  }));

  // dark veil — pushed last (backmost of this group) so it sits over the
  // checklist content underneath but under the stamp text/rings above.
  layers.push(shapeLayer({
    name: 'finale_veil',
    ip: Math.max(0, t0),
    op: phaseEnd - phaseStart,
    transform: { o: closedFormKf(t0, 0.12, 0, 50, 'linear'), r: staticProp(0), p: staticProp([960, 540, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('veil', [
      { ty: 'rc', nm: 'rect', p: staticProp([0, 0]), s: staticProp([1920, 1080]), r: staticProp(0) },
      fillItem(theme.light ? '#ffffff' : '#000000', 100),
    ])],
  }));

  return layers;
}

// ---------------------------------------------------------------- telemetry panel
// drawTelemetryPanel (draw.js:578-619) is unconditional beat-2 chrome, not a
// WIDGETS catalog entry — a scope gap the wishlist doc missed. Per owner
// decision, flattened to a static outline + "TELEMETRY" label + one static
// divider rule; the hex-scramble rows, sine waveform, and sweep arc (all
// continuously-redrawn hash/trig content with no closed form, same bucket as
// scope/plasma) are dropped entirely. The one real animated bit worth
// keeping is the panel's own fade-in (closed-form seg+ease, no jitter).
export function telemetryPanelLayers(tl, theme, phaseStart, phaseEnd) {
  const t0 = tl.b2.header + 0.3 - phaseStart;
  const precompDur = phaseEnd - phaseStart;
  const opacityProp = closedFormKf(t0, 0.6, 0, 50, 'linear');
  return [
    shapeLayer({
      name: 'telemetry_outline',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([1640, 550, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('outline', [rectItem({ size: [320, 640], position: [0, 0] }), strokeItem(theme.accent, 1.5, 100)])],
    }),
    shapeLayer({
      name: 'telemetry_rule',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([1640, 270, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('rule', [pathItem([[-160, 0], [160, 0]], false), strokeItem(theme.accent, 1.5, 100)])],
    }),
    textLayer({
      name: 'telemetry_label',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([1494, 258, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument('TELEMETRY', {
        fontFamily: theme.monoFont, fontSize: 15, fillColor: theme.accent, justify: 0,
      }) }]),
    }),
  ];
}

// ---------------------------------------------------------------- checklist progress bar
// Beat 2 "BOOT PROGRESS" bar (draw.js:489-507): an outline + 42 fill segments
// lighting left-to-right as each system line's status slams in, plus a
// "N/M SUBSYSTEMS" counter. frac = (# lines done)/total is a live-counting
// step function of t (driven by L.status crossings, not a smooth ramp), so
// each of the 42 segments has its own closed-form threshold-crossing opacity
// jump — same pattern as gaugesLayers' per-cell reveal — rather than a single
// animated width/fill property. The "N/M" counter freezes at its final
// settled value (all systems done) per the frozen-numeric decision.
export function checklistProgressBarLayers(cfg, tl, theme, phaseStart, phaseEnd) {
  const b = tl.b2;
  const precompDur = phaseEnd - phaseStart;
  const t0 = b.header - phaseStart;
  const total = Math.max(1, cfg.systems.length);
  const segsN = 42;
  const layers = [];
  const opacityProp = closedFormKf(t0, 0.5, 0, 100, 'linear');
  layers.push(shapeLayer({
    name: 'progress_outline',
    ip: Math.max(0, t0),
    op: precompDur,
    transform: { o: opacityProp, r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('outline', [rectItem({ size: [1680, 26], position: [120 + 840, 950 + 13] }), strokeItem(theme.accent, 2, 100)])],
  }));
  // segment i lights once `lit` (= round(segsN*frac)) reaches i+1, i.e. once
  // (i+1)/segsN <= done/total, i.e. once `done` systems have finished — find
  // the smallest system index whose completion crosses that fraction and use
  // that line's own L.status as the segment's reveal instant.
  for (let i = 0; i < segsN; i++) {
    const neededDone = Math.ceil(((i + 1) / segsN) * total);
    const line = b.lines[Math.min(neededDone, total) - 1];
    if (!line) continue;
    const segT0 = line.status - phaseStart;
    layers.push(shapeLayer({
      name: `progress_seg${i}`,
      ip: Math.max(0, segT0),
      op: precompDur,
      transform: { o: closedFormKf(segT0, 0.001, 0, 100, 'linear'), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('seg', [rectItem({ size: [(1668 / segsN) - 4, 14], position: [126 + i * (1668 / segsN) + ((1668 / segsN) - 4) / 2, 963] }), fillItem(theme.accent, 100)])],
    }));
  }
  layers.push(textLayer({
    name: 'progress_label',
    ip: Math.max(0, t0),
    op: precompDur,
    transform: { o: opacityProp, r: staticProp(0), p: staticProp([120, 940, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument('BOOT PROGRESS', {
      fontFamily: theme.monoFont, fontSize: 18, fillColor: theme.accent, justify: 0,
    }) }]),
  }));
  layers.push(textLayer({
    name: 'progress_count',
    ip: Math.max(0, t0),
    op: precompDur,
    transform: { o: opacityProp, r: staticProp(0), p: staticProp([1800, 940, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument(`${total}/${total} SUBSYSTEMS`, {
      fontFamily: theme.monoFont, fontSize: 18, fillColor: theme.accent, justify: 1,
    }) }]),
  }));
  return layers;
}

// ---------------------------------------------------------------- HUD nameplate
// Beat 3 "name plate, top-left" (draw-hud.js:36-57): title + subtitle text
// sliding in from x=-260 while fading, plus an underline rule fading in at
// the same rate — all driven by one inP(0.25) = easeOutExpo(seg(t,
// b.assemble+0.25, 0.55)), so opacity and x-slide share a single closed-form
// track per layer (same shape as the widget-slot entry transform).
export function hudNameplateLayers(cfg, tl, theme, phaseStart, phaseEnd) {
  const t0 = tl.b3.assemble - phaseStart + 0.25;
  const dur = 0.55;
  const precompDur = phaseEnd - phaseStart;
  const opacityProp = closedFormKf(t0, dur, 0, 100, 'easeOutExpo');
  const name = (cfg.name || '').toUpperCase();
  const subtitle = introValueUpper(cfg);
  return [
    textLayer({
      name: 'hud_nameplate_title',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: closedFormKf(t0, dur, [92 - 260, 116, 0], [92, 116, 0], 'easeOutExpo'), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(name, {
        fontFamily: theme.displayFont, fontSize: 34, fillColor: theme.bright, justify: 0,
      }) }]),
    }),
    textLayer({
      name: 'hud_nameplate_subtitle',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: closedFormKf(t0, dur, [92 - 260, 142, 0], [92, 142, 0], 'easeOutExpo'), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(subtitle, {
        fontFamily: theme.monoFont, fontSize: 17, fillColor: theme.accent, justify: 0,
      }) }]),
    }),
    shapeLayer({
      name: 'hud_nameplate_rule',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: closedFormKf(t0, dur, 0, 70, 'easeOutExpo'), r: staticProp(0), p: closedFormKf(t0, dur, [-260, 0, 0], [0, 0, 0], 'easeOutExpo'), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('rule', [pathItem([[90, 154], [430, 154]], false), strokeItem(theme.accent, 2, 100)])],
    }),
  ];
}

function introValueUpper(cfg) {
  const rows = (cfg.introLines || '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 6);
  if (!rows.length) return '';
  const line = rows[0];
  const i = line.indexOf(':');
  const value = (cfg.introTags !== false && i > 0 && i < 18) ? line.slice(i + 1).trim() : line;
  return value.toUpperCase();
}

// ---------------------------------------------------------------- HUD bottom status line
// Beat 3 "— LAUNCH WHEN READY —" (draw-hud.js:79-105): center text +
// flanking tick-line pairs (2 short segments each side), all driven by one
// inP(1.0) closed-form track — opacity 0->1 and a y-slide from +90 -> 0
// (draw.js translates the whole group down 90px and fades it in together).
export function hudLaunchLineLayers(cfg, theme, tl, phaseStart, phaseEnd) {
  const t0 = tl.b3.assemble - phaseStart + 1.0;
  const dur = 0.55;
  const precompDur = phaseEnd - phaseStart;
  const opacityProp = closedFormKf(t0, dur, 0, 100, 'easeOutExpo');
  const text = (cfg.finale || 'ALL SYSTEMS NOMINAL').toUpperCase();
  const yPos = (x, baseY) => closedFormKf(t0, dur, [x, baseY + 90, 0], [x, baseY, 0], 'easeOutExpo');
  const layers = [
    textLayer({
      name: 'hud_launch_text',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: yPos(960, 1006), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(`— ${text} —`, {
        fontFamily: theme.monoFont, fontSize: 26, fillColor: theme.bright, justify: 2,
      }) }]),
    }),
  ];
  const flankOpacity = closedFormKf(t0, dur, 0, 60, 'easeOutExpo');
  for (const s of [-1, 1]) {
    layers.push(shapeLayer({
      name: `hud_launch_flank_h_${s}`,
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: flankOpacity, r: staticProp(0), p: yPos(960, 998), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('flank_h', [pathItem([[s * 330, 0], [s * 520, 0]], false), strokeItem(theme.accent, 2, 100)])],
    }));
    layers.push(shapeLayer({
      name: `hud_launch_flank_v_${s}`,
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: flankOpacity, r: staticProp(0), p: yPos(960 + s * 520, 998), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('flank_v', [pathItem([[0, -8], [0, 8]], false), strokeItem(theme.accent, 2, 100)])],
    }));
  }
  return layers;
}

// ---------------------------------------------------------------- HUD small emblem
// Beat 3 "small emblem bottom-left" (draw-hud.js:107-123): static icon (no
// spin-in, unlike beat 1's drawEmblem) fading in via inP(1.15), plus a
// version-string readout beneath it if cfg.introLines has a VER-labeled row.
// Only emitted when cfg.emblem is set, same guard as beat 1's emblemLayers —
// requires its own imageAsset declared in this phase's doc (phase 3's assets
// array), since each phase is an independent Bodymovin doc with no shared
// asset pool across files.
export function hudSmallEmblemLayers(cfg, tl, theme, phaseStart, phaseEnd, imageRefId, imageWidth, imageHeight) {
  if (!cfg.emblem) return [];
  const t0 = tl.b3.assemble - phaseStart + 1.15;
  const dur = 0.55;
  const precompDur = phaseEnd - phaseStart;
  const opacityProp = closedFormKf(t0, dur, 0, 85, 'easeOutExpo');
  const s = 84; // matches draw-hud.js's fixed 84x84 destination rect (drawImage stretches to fit, not aspect-preserving)
  const pctX = (s / imageWidth) * 100;
  const pctY = (s / imageHeight) * 100;
  const layers = [imageLayer({
    name: 'hud_small_emblem',
    refId: imageRefId,
    ip: Math.max(0, t0),
    op: precompDur,
    transform: { o: opacityProp, r: staticProp(0), p: staticProp([92, 1080 - 174, 0]), a: staticProp([0, 0, 0]), s: staticProp([pctX, pctY, 100]) },
  })];
  const ver = introVersionUpper(cfg);
  if (ver) {
    layers.push(textLayer({
      name: 'hud_small_emblem_ver',
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([96, 1080 - 74, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(ver, {
        fontFamily: theme.monoFont, fontSize: 15, fillColor: theme.accent, justify: 0,
      }) }]),
    }));
  }
  return layers;
}

function introVersionUpper(cfg) {
  const rows = (cfg.introLines || '').split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 6);
  for (const line of rows) {
    const i = line.indexOf(':');
    if (i > 0 && i < 18 && /^VER/i.test(line.slice(0, i).trim())) return line.slice(i + 1).trim().toUpperCase();
  }
  return '';
}

// ---------------------------------------------------------------- widget slots
// Beat 3 HUD widget slots (draw-hud.js:59-74): 2 left slots (L1/L2) + 4 right
// slots (R1-R4), each entering via inP(0.45 + i*0.13) = easeOutExpo(seg(t,
// b.assemble + delay, 0.55)) driving both opacity 0->1 and an x-slide (left
// slots from -220, right slots from +220, both to 0) — closed-form, no
// jitter. HUD drift wobble (translate(driftX, driftY) at the whole-HUD level)
// is dropped per the idle-sway rule (not core to any widget's identity).
//
// widgetFrame() (draw-widgets.js:9-31) is shared corner-bracket chrome + a
// static title label, reused verbatim by all 23 LOTTIE_OK widgets: two small
// L-brackets top-left/top-right of the rect, no motion of their own beyond
// the slot's own entry opacity/slide — one shape group + one text layer per
// slot, not per widget.

export const SLOT_RECTS = [
  { x: 86, y: 220, w: 300, h: 300 },
  { x: 86, y: 560, w: 300, h: 300 },
  { x: 1525, y: 80, w: 300, h: 220 },
  { x: 1525, y: 305, w: 300, h: 220 },
  { x: 1525, y: 530, w: 300, h: 220 },
  { x: 1525, y: 755, w: 300, h: 220 },
];

// entry transform shared by every slot's layers: opacity 0->100 and an
// x-slide from ±220 -> 0, both closed-form easeOutExpo over 0.55s starting
// at b.assemble + 0.45 + i*0.13 (draw-hud.js's inP(0.45 + i*0.13)).
function slotEntryTransform(tl, phaseStart, i, baseX, baseY) {
  const t0 = tl.b3.assemble - phaseStart + 0.45 + i * 0.13;
  const dur = 0.55;
  const fromLeft = i < 2;
  const opacityProp = closedFormKf(t0, dur, 0, 100, 'easeOutExpo');
  const xProp = closedFormKf(t0, dur, baseX + (fromLeft ? -220 : 220), baseX, 'easeOutExpo');
  return { t0, dur, opacityProp, xProp };
}

export function widgetFrameLayers(tl, theme, phaseStart, phaseEnd, i, rect, title, entryT0Override) {
  const { t0: slotT0, opacityProp: slotOpacityProp } = slotEntryTransform(tl, phaseStart, i, 0, 0);
  const t0 = entryT0Override ?? slotT0;
  const opacityProp = entryT0Override != null ? closedFormKf(Math.max(0, t0), 0.55, 0, 100, 'easeOutExpo') : slotOpacityProp;
  const precompDur = phaseEnd - phaseStart;
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
  const layers = [];
  if (title !== null) {
    layers.push(shapeLayer({
      name: `slot${i}_frame`,
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [
        shapeGroup('bracket_tl', [pathItem([[rect.x, rect.y + 8], [rect.x, rect.y], [rect.x + 26, rect.y]], false), strokeItem(theme.accent, 1.5, 55)]),
        shapeGroup('bracket_tr', [pathItem([[rect.x + rect.w - 26, rect.y], [rect.x + rect.w, rect.y], [rect.x + rect.w, rect.y + 8]], false), strokeItem(theme.accent, 1.5, 55)]),
      ],
    }));
  }
  if (title) {
    layers.push(textLayer({
      name: `slot${i}_title`,
      ip: Math.max(0, t0),
      op: precompDur,
      transform: { o: opacityProp, r: staticProp(0), p: staticProp([rect.x + 2, rect.y + 24, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(title, {
        fontFamily: theme.monoFont, fontSize: 14, fillColor: theme.accent, justify: 0,
      }) }]),
    }));
  }
  return { layers, t0, precompDur, cx, cy, opacityProp };
}

// ---- gauges (cell/bar-array bucket) ----
// draw-widgets.js:40-69: 2 vertical cell columns (PWR/INTG), cells lit
// bottom-up as cp = easeOutCubic(seg(t, b.counters, 1.6)) ramps 0->1 — a
// clean per-cell opacity/reveal-threshold case, no hash/jitter. Percentage
// readout freezes at its settled 100% value per the frozen-numeric decision
// (it's cp-driven, same ramp as the cells, not a live-counting readout, but
// kept static text at final value for consistency/simplicity — the ramp
// itself is what's worth keeping, not a redundant separately-animated number).
export function gaugesLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'OUTPUT');
  const rampT0 = tl.b3.counters - phaseStart;
  const rampDur = 1.6;
  const gY = rect.y + 44, gH = rect.h - 60;
  const names = ['PWR', 'INTG'];
  names.forEach((nm, gi) => {
    const x = rect.x + 16 + gi * 66;
    layers.push(shapeLayer({
      name: `gauges_col${gi}_outline`,
      ip: Math.max(0, frameT0),
      op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('outline', [rectItem({ size: [30, gH], position: [x + 15, gY + gH / 2] }), strokeItem(theme.accent, 2, 100)])],
    }));
    const cells = Math.max(6, Math.floor(gH / 21));
    for (let i = 0; i < cells; i++) {
      const cy = gY + gH - 5 - i * (gH / cells) - (gH / cells - 5) / 2 + 3.5;
      const litAt = rampT0 + rampDur * ((i + 1) / cells); // cp reaches (i+1)/cells here (easeOutCubic monotonic, closed-form threshold-cross)
      const opacityProp = closedFormKf(litAt, 0.001, 0, (0.45 + 0.55 * (i / cells)) * 100, 'linear');
      layers.push(shapeLayer({
        name: `gauges_col${gi}_cell${i}`,
        ip: Math.max(0, litAt),
        op: precompDur,
        transform: { o: opacityProp, r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
        shapes: [shapeGroup('cell', [rectItem({ size: [22, gH / cells - 5], position: [x + 15, cy] }), fillItem(theme.accent, 100)])],
      }));
    }
    layers.push(textLayer({
      name: `gauges_col${gi}_label`,
      ip: Math.max(0, frameT0),
      op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([x + 15, gY + gH + 18, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(nm, { fontFamily: theme.monoFont, fontSize: 14, fillColor: theme.accent, justify: 2 }) }]),
    }));
  });
  layers.push(textLayer({
    name: 'gauges_pct',
    ip: Math.max(0, rampT0 + rampDur),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + 156, rect.y + rect.h / 2, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument('100%', { fontFamily: theme.monoFont, fontSize: 26, fillColor: theme.bright, justify: 0 }) }]),
  }));
  return layers;
}

// ---- radar (continuously-rotating bucket) ----
// draw-widgets.js:288-326: 3 static range rings + a sweep. Live version fans
// 14 trailing lines with decaying opacity per frame (a dense per-frame
// gradient, not a clean keyframe target) plus 3 hash-seeded blips that glow
// only while the sweep passes near them. Per the standing simplification
// permission: the 14-line trail collapses to a SINGLE sweep line on
// collapsed-linear rotation (2 keyframes for the whole precomp — the sweep
// IS the widget's visual identity, so it's kept, but the trail-fan gradient
// is the "dense unreadable bake" case the plan calls out, not worth an AE
// artist's time) plus a fixed low-opacity ghost line at a quarter-turn behind
// it standing in for "there was a trail" without per-frame density. Blips
// dense-sampled only in their own glow window (phase in [0,0.6) of one sweep
// revolution), same treatment as name-letter flicker/sonar blips.
export function radarLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed, rectOverride, entryT0Override) {
  const rect = rectOverride || SLOT_RECTS[slotIndex];
  const title = rectOverride ? null : 'PROXIMITY';
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, title, entryT0Override);
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 10;
  const r = Math.min(rect.w, rect.h) * 0.36;
  [r * 0.4, r * 0.7, r].forEach((rr, i) => {
    layers.push(shapeLayer({
      name: `radar_ring${i}`,
      ip: Math.max(0, frameT0),
      op: precompDur,
      transform: { o: staticProp(50), r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('ring', [{ ty: 'el', nm: 'ellipse', p: staticProp([0, 0]), s: staticProp([rr * 2, rr * 2]) }, strokeItem(theme.accent, 1.5, 100)])],
    }));
  });
  // draw-widgets.js's `t` is CANONICAL (absolute) time, not precomp-local —
  // env.t is the same value renderFrame/buildTimeline work in throughout, so
  // ang = t*1.8+seed must be evaluated at (localT + phaseStart), not localT
  // alone, or the sweep starts at the wrong angle (off by phaseStart*1.8 rad
  // — very visible, this HUD phase starts ~16s in).
  const angAt = (localT) => ((localT + phaseStart) * 1.8 + seed) * (180 / Math.PI); // rad -> deg, Lottie rotation is degrees
  const sweepStart = Math.max(0, frameT0);
  layers.push(shapeLayer({
    name: 'radar_sweep',
    ip: sweepStart,
    op: precompDur,
    transform: { o: staticProp(60), r: collapsedLinearKf(sweepStart, precompDur, angAt), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('sweep', [pathItem([[0, 0], [r, 0]], false), strokeItem(theme.accent, 2, 100)])],
  }));
  layers.push(shapeLayer({
    name: 'radar_sweep_ghost',
    ip: sweepStart,
    op: precompDur,
    transform: { o: staticProp(18), r: collapsedLinearKf(sweepStart, precompDur, (t) => angAt(t) - 22), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('sweep_ghost', [pathItem([[0, 0], [r, 0]], false), strokeItem(theme.accent, 2, 100)])],
  }));
  for (let i = 0; i < 3; i++) {
    const ba = hash(i * 5 + seed) * Math.PI * 2;
    const br = r * (0.3 + hash(i * 11 + seed) * 0.65);
    const bx = cx + Math.cos(ba) * br, by = cy + Math.sin(ba) * br;
    // glow window: phase in [0, 0.6) of the ang-vs-ba wrap, once per
    // revolution (period = 2*pi/1.8s) — dense-sample only the first
    // occurrence after frameT0, then hold at 0 (same bounded-window
    // treatment as name-letter flickerIn, not continued for the whole precomp).
    // All angle math here is canonical time (localT + phaseStart), matching
    // angAt() above and draw.js's own `t` — see the comment there.
    const period = (Math.PI * 2) / 1.8;
    const angAtFrameT0 = (frameT0 + phaseStart) * 1.8 + seed;
    const kFirst = Math.ceil((ba - angAtFrameT0) / (Math.PI * 2));
    const sweepPassT = (ba + kFirst * Math.PI * 2 - seed) / 1.8 - phaseStart;
    const glowEndT = sweepPassT + 0.6 * period;
    layers.push(shapeLayer({
      name: `radar_blip${i}`,
      ip: Math.max(0, sweepPassT),
      op: precompDur,
      transform: {
        o: denseWindowKf(Math.max(frameT0, sweepPassT), Math.min(glowEndT, precompDur), precompDur, (localT) => {
          const p = (((localT + phaseStart) * 1.8 + seed - ba) / (Math.PI * 2)) % 1;
          return (p >= 0 && p < 0.6 ? 1 - p / 0.6 : 0) * 100;
        }, 0),
        r: staticProp(0), p: staticProp([bx, by, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]),
      },
      shapes: [shapeGroup('blip', [{ ty: 'el', nm: 'ellipse', p: staticProp([0, 0]), s: staticProp([7, 7]) }, fillItem(theme.bright, 100)])],
    }));
  }
  return layers;
}

// ---- clock (frozen-numeric bucket) ----
// draw-widgets.js:125-140: live T+MM:SS.FF counter + a blinking "LIVE" dot.
// Per the owner's frozen-numeric decision, the counter freezes at its
// settled export-duration value (no per-frame text-keyframe track — would be
// one keyframe per sample frame for a live counting number, exactly the
// blowup the decision exists to avoid). The blink dot collapses to a static
// "on" dot (idle/decorative blink, same bucket as the already-dropped
// idle-sway wobble) rather than a dense per-frame on/off track.
export function clockLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'MISSION CLOCK');
  const mt = Math.max(0, phaseEnd - tl.b3.start); // settled value at precomp's own end (draw.js: t - b.start, evaluated at t = phaseEnd)
  const mm = String(Math.floor(mt / 60)).padStart(2, '0');
  const ss = String(Math.floor(mt % 60)).padStart(2, '0');
  const ff = String(Math.floor((mt % 1) * 60)).padStart(2, '0');
  layers.push(textLayer({
    name: 'clock_time',
    ip: Math.max(0, frameT0),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + rect.w / 2, rect.y + rect.h * 0.55, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument(`T+${mm}:${ss}.${ff}`, { fontFamily: theme.monoFont, fontSize: 34, fillColor: theme.bright, justify: 2 }) }]),
  }));
  layers.push(textLayer({
    name: 'clock_live',
    ip: Math.max(0, frameT0),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + rect.w / 2, rect.y + rect.h * 0.55 + 26, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument('● LIVE', { fontFamily: theme.monoFont, fontSize: 13, fillColor: theme.accent, justify: 2 }) }]),
  }));
  return layers;
}

// ---------------------------------------------------------------- re-exports
// Nav-domain instruments + reticles live in lottie-widgets-nav.js (split out
// once this file got unwieldy); the batched pass over the remaining
// LOTTIE_OK widgets belongs in lottie-widgets-catalog.js (scaffolded, still
// empty — add its exports to the re-export list below as functions land
// there). Re-exported here so existing import sites
// (test/lottie-build-harness.html, the eventual exporter-lottie.js) can pull
// everything from one module if that reads easier, though importing
// directly from lottie-widgets-nav.js / lottie-widgets-catalog.js is equally
// fine — both use widgetFrameLayers/SLOT_RECTS exported from this file.
export {
  navOffsets, navTapeLayers, navVTapeLayers, navHorizonLadderLayers,
  navSphereLayers, navOrbitReadoutsLayers, navDomainLayers, reticleLayers,
} from './lottie-widgets-nav.js';
export {
  arcgaugeLayers, spotlightLayers, numericLayers, targetsLayers, minilistLayers,
  orbitLayers, globeLayers, networkLayers, spiralLayers, datalinkLayers,
  starmapLayers, schematicLayers, dataflowLayers, collisionLayers,
  entangleLayers, keypadLayers, systemtreeLayers,
} from './lottie-widgets-catalog.js';
