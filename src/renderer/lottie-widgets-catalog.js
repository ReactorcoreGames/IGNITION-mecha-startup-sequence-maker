// Lottie description layer: the batched pass over the remaining LOTTIE_OK
// widgets (config.js's WIDGETS catalog, minus gauges/radar/clock — those
// three "one per bucket" worked examples stayed in lottie-widgets.js — and
// minus the nav-domain/reticle elements, which live in lottie-widgets-nav.js
// since they're not widget-slot content). Same conventions as
// lottie-widgets.js: every function takes
// (cfg, tl, theme, phaseStart, phaseEnd, slotIndex, ...) and returns
// Bodymovin layer objects with baked keyframes. Reuses `widgetFrameLayers`/
// `SLOT_RECTS` from lottie-widgets.js for the shared corner-bracket chrome +
// slot entry slide/fade — every widget function should call
// `widgetFrameLayers(...)` first, exactly like gaugesLayers/radarLayers/
// clockLayers already do, then push its own content layers.
//
// Per the plan's per-widget spot-check note: the 15 of 23 LOTTIE_OK widgets
// not individually re-read during planning (`spotlight`, `minilist`,
// `targets`, `hexgrid`, `keypad`, `schematic`, `dataflow`, `spiral`,
// `entangle`, `systemtree`, `dna`, `network`, `globe`, `biorhythm`,
// `collision`) need a read of their draw-widgets.js source before writing a
// function here — reclassify to LOTTIE_DROP (config.js) if any hides a
// shadowBlur/hash-flicker pattern not worth the AE-editing cost, same
// standing simplification permission used throughout this feature.
//
// Nothing exported here yet — this file is a placeholder scaffold for the
// next session's batched widget pass (export-implementation-checklist.md
// item 4, "Remaining LOTTIE_OK widgets, batched").

import { hash, flickerIn } from './draw-util.js';
import {
  shapeLayer, textLayer, textDocument, textAnimatedProp, shapeGroup, rectItem, pathItem, fillItem,
  strokeItem, closedFormKf, collapsedLinearKf, collapsedSineKf, denseWindowKf, staticProp, animatedProp,
  ellipseItem, trimItem,
} from './lottie-build.js';
import { widgetFrameLayers, SLOT_RECTS } from './lottie-widgets.js';

// arc path in Lottie vertex/tangent form (no bezier handles — a polyline
// approximation of the arc, matching how the other catalog/nav widgets build
// curved strokes without relying on `ty:'sh'` circular-arc bodymovin sugar
// that isn't part of the shape spec).
function arcVerts(r, a0, a1, steps = 24) {
  const v = [];
  for (let i = 0; i <= steps; i++) {
    const a = a0 + (a1 - a0) * (i / steps);
    v.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return v;
}

// ---- arcgauge (closed-form trim-path reveal) ----
// draw-widgets.js:71-92: a background track arc + a filled arc growing via
// easeOutCubic(seg(t, b.counters, 1.6)), with a small sine wobble
// (0.08*sin(t*0.8+seed)) riding on top of the ramp. Per the idle-sway rule
// the wobble is dropped (barely perceptible against the ramp, not the
// widget's identity) — the ramp itself uses the settled cp=1 endpoint value
// (0.62 baseline, no wobble) as its final value. The fill arc is a correct
// trim-path use (same pattern as techFrameLayers' corner brackets), growing
// end-percent 0->100 along a path drawn at its full final sweep. Readout
// number freezes at the same settled value (frozen-numeric decision).
export function arcgaugeLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'LOAD');
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 14;
  const r = Math.min(rect.w, rect.h) * 0.33;
  const a0 = Math.PI * 0.75, aFull = Math.PI * 0.75 + Math.PI * 1.5;
  const rampT0 = tl.b3.counters - phaseStart;
  const rampDur = 1.6;
  const finalVal = 0.62; // settled cp=1, wobble dropped per idle-sway rule
  layers.push(shapeLayer({
    name: 'arcgauge_track',
    ip: Math.max(0, frameT0),
    op: precompDur,
    transform: { o: staticProp(35), r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('track', [pathItem(arcVerts(r, a0, aFull), false), strokeItem(theme.accent, 8, 100)])],
  }));
  // fill arc: drawn at its full final sweep (a0 -> a0+1.5*pi*finalVal), with
  // a trim-path end-percent growing closed-form from 0->100 — the same
  // "L-shaped stroke growing outward" pattern techFrameLayers already uses,
  // just applied to an arc path instead of a corner bracket.
  layers.push(shapeLayer({
    name: 'arcgauge_fill',
    ip: Math.max(0, rampT0),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('fill', [
      pathItem(arcVerts(r, a0, a0 + Math.PI * 1.5 * finalVal), false),
      strokeItem(theme.accent, 8, 100),
      trimItem(staticProp(0), closedFormKf(rampT0, rampDur, 0, 100, 'easeOutCubic')),
    ])],
  }));
  layers.push(textLayer({
    name: 'arcgauge_val',
    ip: Math.max(0, rampT0 + rampDur),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([cx, cy + r * 0.2, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument(`${Math.round(finalVal * 100)}`, { fontFamily: theme.monoFont, fontSize: Math.round(r * 0.62), fillColor: theme.bright, justify: 2 }) }]),
  }));
  return layers;
}

// ---- spotlight (cell/bar-array bucket) ----
// draw-widgets.js:210-232: a picked subsystem's name as title, a segmented
// bar filling via easeOutCubic(seg(t, b.counters, 1.5)) with a small sine
// wobble (dropped per idle-sway rule, same treatment as arcgauge), a
// percentage readout, and a static status label. Clean closed-form ramp,
// same shape as gauges' cell reveal.
export function spotlightLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const list = cfg.systems.length ? cfg.systems : [{ label: 'CORE', status: 'ONLINE' }];
  const sys = list[Math.floor(hash(seed) * list.length) % list.length];
  const title = (sys.label || 'SUBSYSTEM').toUpperCase().slice(0, 18);
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, title);
  const rampT0 = tl.b3.counters - phaseStart;
  const rampDur = 1.5;
  const finalFrac = 0.86; // wobble dropped, settled at ramp's baseline
  const bx = rect.x + 14, bw = rect.w - 28;
  const by = rect.y + rect.h * 0.55;
  layers.push(shapeLayer({
    name: 'spotlight_track',
    ip: Math.max(0, frameT0),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('track', [rectItem({ size: [bw, 20], position: [bx + bw / 2, by - 4] }), strokeItem(theme.accent, 2, 100)])],
  }));
  const cells = 16;
  const litFinal = Math.round(cells * finalFrac);
  for (let i = 0; i < litFinal; i++) {
    const litAt = rampT0 + rampDur * ((i + 1) / litFinal);
    const cw = (bw - 6) / cells;
    layers.push(shapeLayer({
      name: `spotlight_cell${i}`,
      ip: Math.max(0, litAt),
      op: precompDur,
      transform: { o: closedFormKf(litAt, 0.001, 0, 100, 'linear'), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('cell', [rectItem({ size: [cw - 3, 14], position: [bx + 3 + i * cw + (cw - 3) / 2, by - 4] }), fillItem(theme.accent, 100)])],
    }));
  }
  layers.push(textLayer({
    name: 'spotlight_pct',
    ip: Math.max(0, rampT0 + rampDur),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([bx, by + 34, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument(`${Math.round(finalFrac * 100)}%`, { fontFamily: theme.monoFont, fontSize: 18, fillColor: theme.bright, justify: 0 }) }]),
  }));
  layers.push(textLayer({
    name: 'spotlight_status',
    ip: Math.max(0, frameT0),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + rect.w - 14, by + 34, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument((sys.status || 'ONLINE').toUpperCase(), { fontFamily: theme.monoFont, fontSize: 18, fillColor: theme.accent, justify: 1 }) }]),
  }));
  return layers;
}

// ---- numeric (frozen-numeric bucket) ----
// draw-widgets.js:94-123: a live-wobbling readout number (easeOutCubic ramp
// + sine wobble) and a continuously-redrawn sparkline squiggle. Per the
// owner's frozen-numeric decision the readout freezes at its settled ramp
// value (wobble dropped); per the plan's explicit numeric callout the
// sparkline is rendered as a fixed decorative shape (one representative
// squiggle at t=phaseEnd), not animated.
export function numericLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const kinds = [
    ['CORE TEMP', 'K', 640, 6],
    ['HULL PRESS', 'kPa', 101, 2],
    ['TURBINE', 'RPM', 12400, 300],
    ['BUS VOLT', 'V', 480, 8],
  ];
  const [label, unit, base] = kinds[Math.floor(hash(seed + 1) * kinds.length)];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, label);
  const rampT0 = tl.b3.counters - phaseStart;
  const rampDur = 1.4;
  const val = Math.round(base); // cp settles at 1, wobble dropped
  layers.push(textLayer({
    name: 'numeric_val',
    ip: Math.max(0, rampT0 + rampDur),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + 14, rect.y + rect.h * 0.58, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument(String(val), { fontFamily: theme.monoFont, fontSize: Math.min(44, rect.h * 0.3), fillColor: theme.bright, justify: 0 }) }]),
  }));
  layers.push(textLayer({
    name: 'numeric_unit',
    ip: Math.max(0, frameT0),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + 14, rect.y + rect.h * 0.58 + 26, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument(unit, { fontFamily: theme.monoFont, fontSize: 17, fillColor: theme.accent, justify: 0 }) }]),
  }));
  // fixed decorative sparkline, sampled once at phaseEnd (canonical time)
  const tSample = phaseEnd;
  const sw = rect.w - 28;
  const verts = [];
  for (let i = 0; i <= sw; i += 5) {
    const y = rect.y + rect.h - 24 - Math.abs(Math.sin(i * 0.07 + tSample * 1.6 + seed)) * 14;
    verts.push([rect.x + 14 + i, y]);
  }
  layers.push(shapeLayer({
    name: 'numeric_sparkline',
    ip: Math.max(0, frameT0),
    op: precompDur,
    transform: { o: staticProp(70), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('spark', [pathItem(verts, false), strokeItem(theme.accent, 1.5, 100)])],
  }));
  return layers;
}

// ---- targets (frozen-numeric-adjacent bucket) ----
// draw-widgets.js:392-416: up to 4 target rows, each a hash-seeded distance
// with a small sine wobble and a hash-picked lock-icon shape (square=lock,
// circle=unlocked) — the lock state is a per-target hash constant (not
// t-dependent), so it's already static; only the distance wobbles, dropped
// per idle-sway (frozen at its hash-seeded base distance).
export function targetsLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed, rectOverride, entryT0Override) {
  const rect = rectOverride || SLOT_RECTS[slotIndex];
  const title = rectOverride ? null : 'CONTACTS';
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, title, entryT0Override);
  const n = Math.min(4, Math.floor((rect.h - 42) / 30));
  for (let i = 0; i < n; i++) {
    const y = rect.y + 52 + i * 30;
    const dist = Math.round(hash(seed + i * 3) * 900 + 100);
    layers.push(textLayer({
      name: `targets_id${i}`,
      ip: Math.max(0, frameT0),
      op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + 14, y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(`TGT-${String.fromCharCode(65 + i)}`, { fontFamily: theme.monoFont, fontSize: 16, fillColor: theme.bright, justify: 0 }) }]),
    }));
    layers.push(textLayer({
      name: `targets_dist${i}`,
      ip: Math.max(0, frameT0),
      op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + rect.w - 14, y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(`${dist}m`, { fontFamily: theme.monoFont, fontSize: 16, fillColor: theme.accent, justify: 1 }) }]),
    }));
    const lock = hash(seed + i * 9) > 0.5;
    const cx = rect.x + rect.w * 0.52 + 5, cy = y - 5;
    layers.push(shapeLayer({
      name: `targets_icon${i}`,
      ip: Math.max(0, frameT0),
      op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('icon', [
        lock ? rectItem({ size: [10, 10] }) : ellipseItem({ size: [10, 10] }),
        fillItem(lock ? theme.accent : theme.bright, 100),
      ])],
    }));
  }
  return layers;
}

// ---- minilist (sinusoidal-pulse bucket) ----
// draw-widgets.js:234-253: a static subsystem name list, each row with a
// pulsing status dot (pure sin(t*3+i*1.3), no hash/jitter) — a clean
// collapsed-sinusoidal opacity track per dot.
export function minilistLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'SUBSYSTEMS');
  const n = Math.min(cfg.systems.length, Math.floor((rect.h - 42) / 30));
  const ip = Math.max(0, frameT0);
  for (let i = 0; i < n; i++) {
    const sys = cfg.systems[i];
    const y = rect.y + 52 + i * 30;
    layers.push(textLayer({
      name: `minilist_label${i}`,
      ip, op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + 14, y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument((sys.label || '').toUpperCase().slice(0, 15), { fontFamily: theme.monoFont, fontSize: 16, fillColor: theme.bright, justify: 0 }) }]),
    }));
    const dotOpacityAt = (t) => (0.55 + 0.45 * Math.sin((t + phaseStart) * 3 + i * 1.3)) * 100;
    layers.push(shapeLayer({
      name: `minilist_dot${i}`,
      ip, op: precompDur,
      transform: {
        o: collapsedSineKf(ip, precompDur, 3, phaseStart * 3 + i * 1.3, dotOpacityAt),
        r: staticProp(0), p: staticProp([rect.x + rect.w - 20, y - 5, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]),
      },
      shapes: [shapeGroup('dot', [ellipseItem({ size: [10, 10] }), fillItem(theme.accent, 100)])],
    }));
  }
  return layers;
}

// ---- orbit (continuously-rotating bucket) ----
// draw-widgets.js:328-356: 2 static concentric ellipses + a fixed center dot
// + 2 markers orbiting at constant rates on the ellipse paths (linear
// rotation, canonical-time). Same phaseStart-correction pattern radarLayers
// established — angle math uses (localT + phaseStart), not localT alone.
export function orbitLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'ORBITAL');
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 10;
  const rx = rect.w * 0.32, ry = rect.h * 0.26;
  const ip = Math.max(0, frameT0);
  [[rx, ry, 0.4], [rx * 0.55, ry * 0.55, -0.3]].forEach(([erx, ery, rot], i) => {
    layers.push(shapeLayer({
      name: `orbit_ring${i}`, ip, op: precompDur,
      transform: { o: staticProp(60), r: staticProp(rot * (180 / Math.PI)), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('ring', [ellipseItem({ size: [erx * 2, ery * 2] }), strokeItem(theme.accent, 1.5, 100)])],
    }));
  });
  layers.push(shapeLayer({
    name: 'orbit_center', ip, op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('dot', [ellipseItem({ size: [14, 14] }), fillItem(theme.accent, 100)])],
  }));
  [[1, 0.9, 0, 0.4], [0.55, -1.4, 2.1, -0.3]].forEach(([rr, sp, ph, rot], i) => {
    const posAt = (localT) => {
      const a = (localT + phaseStart) * sp + ph + seed;
      const px = cx + Math.cos(a) * rx * rr * Math.cos(rot) - Math.sin(a) * ry * rr * Math.sin(rot);
      const py = cy + Math.cos(a) * rx * rr * Math.sin(rot) + Math.sin(a) * ry * rr * Math.cos(rot);
      return [px, py, 0];
    };
    layers.push(shapeLayer({
      name: `orbit_marker${i}`, ip, op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: collapsedSineKf(ip, precompDur, Math.abs(sp), phaseStart * sp + ph + seed, posAt), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('dot', [ellipseItem({ size: [8, 8] }), fillItem(theme.bright, 100)])],
    }));
  });
  return layers;
}

// ---- globe (continuously-rotating bucket) ----
// draw-widgets.js:515-545: a static latitude/equator outline + 4 rotating
// meridian ellipses (width = |cos(ph)|*r, closed-form sinusoidal) + one
// surface blip orbiting at a constant rate with a fast opacity twinkle
// (0.6+0.4*sin(t*5), dropped per idle-sway — frozen at full opacity, the
// twinkle is a barely-perceptible flourish, not the widget's identity).
export function globeLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'GEO PROJECTION');
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 8;
  const r = Math.min(rect.w, rect.h) * 0.33;
  const ip = Math.max(0, frameT0);
  layers.push(shapeLayer({
    name: 'globe_equator', ip, op: precompDur,
    transform: { o: staticProp(80), r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('eq', [ellipseItem({ size: [r * 2, r * 2] }), strokeItem(theme.accent, 1.5, 100)])],
  }));
  for (let i = 0; i < 4; i++) {
    const rxAt = (localT) => Math.abs(Math.cos((localT + phaseStart) * 0.5 + (i / 4) * Math.PI)) * r;
    layers.push(shapeLayer({
      name: `globe_meridian${i}`, ip, op: precompDur,
      transform: {
        o: staticProp(45), r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]),
        s: collapsedSineKf(ip, precompDur, 0.5, phaseStart * 0.5 + (i / 4) * Math.PI, (t) => {
          const rx = rxAt(t);
          return [rx / r * 100, 100, 100];
        }),
      },
      shapes: [shapeGroup('mer', [ellipseItem({ size: [r * 2, r * 2] }), strokeItem(theme.accent, 1.5, 100)])],
    }));
  }
  for (const f of [-0.5, 0, 0.5]) {
    const lr = Math.sqrt(1 - f * f) * r;
    layers.push(shapeLayer({
      name: `globe_lat${f}`, ip, op: precompDur,
      transform: { o: staticProp(45), r: staticProp(0), p: staticProp([cx, cy + f * r, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('lat', [ellipseItem({ size: [lr * 2, lr * 0.4] }), strokeItem(theme.accent, 1.5, 100)])],
    }));
  }
  const blipAt = (localT) => {
    const ba = (localT + phaseStart) * 0.5 + seed;
    return [cx + Math.cos(ba) * r * 0.7, cy - r * 0.3, 0];
  };
  layers.push(shapeLayer({
    name: 'globe_blip', ip, op: precompDur,
    transform: {
      o: staticProp(90), r: staticProp(0),
      p: collapsedSineKf(ip, precompDur, 0.5, phaseStart * 0.5 + seed, blipAt),
      a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]),
    },
    shapes: [shapeGroup('blip', [ellipseItem({ size: [8, 8] }), fillItem(theme.bright, 100)])],
  }));
  return layers;
}

// ---- network (linear-scroll bucket) ----
// draw-widgets.js:483-513: static hash-seeded node positions + edges, one
// packet dot per edge traveling at a constant linear rate
// (ph = (t*rate+hashOffset) % 1) — a repeating linear scroll, same shape as
// nav-tape scrolling ticks. Bounded to a handful of repeats across the HUD
// phase's ~6.4s duration (rate ~0.4-0.9/s -> a few cycles), baked as
// consecutive 2-keyframe linear segments per cycle rather than one dense
// per-frame track.
export function networkLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'NET TOPOLOGY');
  const ip = Math.max(0, frameT0);
  const nodes = [];
  for (let i = 0; i < 7; i++) {
    nodes.push([
      rect.x + 24 + hash(i * 5 + seed) * (rect.w - 48),
      rect.y + 44 + hash(i * 9 + seed + 3) * (rect.h - 64),
    ]);
  }
  const edges = [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 6], [1, 4]];
  edges.forEach(([a, bIdx], ei) => {
    layers.push(shapeLayer({
      name: `network_edge${ei}`, ip, op: precompDur,
      transform: { o: staticProp(40), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('edge', [pathItem([nodes[a], nodes[bIdx]], false), strokeItem(theme.accent, 1.5, 100)])],
    }));
    const rate = 0.4 + hash(ei + seed) * 0.5;
    const offset = hash(ei * 3);
    const period = 1 / rate;
    const points = [];
    let cycle = 0;
    let tCyc = ip - ((ip * rate + offset) % 1) / rate; // start of the cycle containing ip
    if (tCyc > ip) tCyc -= period;
    for (let tc = tCyc; tc < precompDur; tc += period) {
      const segStart = Math.max(ip, tc);
      const segEnd = Math.min(precompDur, tc + period);
      if (segEnd <= segStart) continue;
      const phStart = ((segStart * rate + offset) % 1 + 1) % 1;
      const phEnd = phStart + (segEnd - segStart) * rate;
      const [px, py] = lerpXY(nodes[a], nodes[bIdx], phStart);
      const [qx, qy] = lerpXY(nodes[a], nodes[bIdx], Math.min(phEnd, 1));
      points.push({ t: segStart, value: [px, py, 0] });
      points.push({ t: segEnd, value: [qx, qy, 0] });
      cycle++;
      if (cycle > 40) break; // sane upper bound, well above what any real phase duration needs
    }
    const posProp = points.length ? animatedProp(points) : staticProp([nodes[a][0], nodes[a][1], 0]);
    layers.push(shapeLayer({
      name: `network_packet${ei}`, ip, op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: posProp, a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('packet', [ellipseItem({ size: [5, 5] }), fillItem(theme.bright, 100)])],
    }));
  });
  nodes.forEach(([x, y], i) => {
    layers.push(shapeLayer({
      name: `network_node${i}`, ip, op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([x, y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('node', [ellipseItem({ size: [i === 0 ? 10 : 7, i === 0 ? 10 : 7] }), fillItem(i === 0 ? theme.bright : theme.accent, 100)])],
    }));
  });
  return layers;
}
function lerpXY(a, b, p) { return [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p]; }

// ---- spiral (continuously-rotating bucket) ----
// draw-widgets.js:906-933: a logarithmic spiral shape that rotates as a
// whole (rot = t*0.5+seed — a literal rotation transform, ideal Lottie
// case) + a tracer dot sweeping outward along the arm on a repeating linear
// phase (tp = (t*0.35+hash)%1), same repeating-linear-segment treatment as
// network's packet dots.
export function spiralLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'LOG SPIRAL');
  const ip = Math.max(0, frameT0);
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 8;
  const rMax = Math.min(rect.w, rect.h) * 0.38;
  const bGrow = 0.16;
  const thMax = Math.log(rMax / 2.5) / bGrow;
  const verts = [];
  for (let th = 0; th <= thMax; th += 0.12) {
    const r = 2.5 * Math.exp(bGrow * th);
    verts.push([Math.cos(th) * r, Math.sin(th) * r]);
  }
  const rotAt = (localT) => (localT + phaseStart) * 0.5 * (180 / Math.PI) + seed * (180 / Math.PI);
  layers.push(shapeLayer({
    name: 'spiral_arm', ip, op: precompDur,
    transform: { o: staticProp(100), r: collapsedLinearKf(ip, precompDur, rotAt), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('arm', [pathItem(verts, false), strokeItem(theme.accent, 1.8, 100)])],
  }));
  const rate = 0.35, offset = hash(seed);
  const period = 1 / rate;
  const posAt = (tp) => {
    const thDot = tp * thMax;
    const rDot = 2.5 * Math.exp(bGrow * thDot);
    return [thDot, rDot];
  };
  let tCyc = ip - ((ip * rate + offset) % 1) / rate;
  if (tCyc > ip) tCyc -= period;
  const points = [];
  let cycle = 0;
  for (let tc = tCyc; tc < precompDur; tc += period) {
    const segStart = Math.max(ip, tc);
    const segEnd = Math.min(precompDur, tc + period);
    if (segEnd <= segStart) continue;
    const phStart = ((segStart * rate + offset) % 1 + 1) % 1;
    const phEnd = phStart + (segEnd - segStart) * rate;
    const [th0, r0] = posAt(phStart);
    const [th1, r1] = posAt(Math.min(phEnd, 1));
    const rot0 = th0 + (segStart + phaseStart) * 0.5 + seed, rot1 = th1 + (segEnd + phaseStart) * 0.5 + seed;
    points.push({ t: segStart, value: [cx + Math.cos(rot0) * r0, cy + Math.sin(rot0) * r0, 0] });
    points.push({ t: segEnd, value: [cx + Math.cos(rot1) * r1, cy + Math.sin(rot1) * r1, 0] });
    cycle++;
    if (cycle > 40) break;
  }
  const posProp = points.length ? animatedProp(points) : staticProp([cx, cy, 0]);
  layers.push(shapeLayer({
    name: 'spiral_tracer', ip, op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: posProp, a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('tracer', [ellipseItem({ size: [7, 7] }), fillItem(theme.bright, 100)])],
  }));
  return layers;
}

// ---- datalink (mostly-static bucket, simplified) ----
// draw-widgets.js:142-169: 5 signal bars (4 always lit, 5th flickers via
// sin(t*1.7+seed)>0 — a coarse on/off, not a smooth ramp), a signal-%
// readout wobbling via sine, and a REC indicator blinking via
// floor(t*1.4)%2. Per the idle-sway/frozen-numeric rules: the 5th bar and
// signal% freeze at their settled sine-positive state (both sit at a
// generic "healthy" reading most of the time); the REC blink is dropped to
// a static "on" dot + label — a blinking REC light isn't core to the
// widget's identity, same bucket as clock's dropped LIVE blink.
export function datalinkLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'DATALINK');
  const ip = Math.max(0, frameT0);
  const bx = rect.x + 16, by = rect.y + rect.h * 0.62;
  for (let i = 0; i < 5; i++) {
    const bh = 8 + i * 7;
    layers.push(shapeLayer({
      name: `datalink_bar${i}`, ip, op: precompDur,
      transform: { o: staticProp(95), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('bar', [rectItem({ size: [10, bh], position: [bx + i * 16 + 5, by - bh / 2] }), fillItem(theme.accent, 100)])],
    }));
  }
  layers.push(textLayer({
    name: 'datalink_sig', ip, op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + rect.w - 16, by, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument('98.6%', { fontFamily: theme.monoFont, fontSize: Math.min(26, rect.h * 0.2), fillColor: theme.bright, justify: 1 }) }]),
  }));
  layers.push(shapeLayer({
    name: 'datalink_rec_dot', ip, op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([bx + 6, by + 26, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('dot', [ellipseItem({ size: [12, 12] }), fillItem(theme.accent, 100)])],
  }));
  layers.push(textLayer({
    name: 'datalink_rec_label', ip, op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([bx + 18, by + 31, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument('REC', { fontFamily: theme.monoFont, fontSize: 15, fillColor: theme.accent, justify: 0 }) }]),
  }));
  return layers;
}

// ---- starmap (twinkle bucket) ----
// draw-widgets.js:358-390: 12 hash-seeded static star positions + 5
// hash-picked connecting lines (both fixed, not t-dependent) + a per-star
// twinkle opacity (0.5+0.5*sin(t*2+i*1.7)) — a clean collapsed-sinusoidal
// track per star, same shape as minilist's pulse dots.
export function starmapLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'STARMAP');
  const ip = Math.max(0, frameT0);
  const n = 12;
  const pts = [];
  for (let i = 0; i < n; i++) {
    pts.push([
      rect.x + 16 + hash(i * 3 + seed) * (rect.w - 32),
      rect.y + 40 + hash(i * 7 + seed + 1) * (rect.h - 56),
    ]);
  }
  const lineVerts = [];
  for (let i = 0; i < 5; i++) {
    const a = pts[Math.floor(hash(i * 13 + seed) * n)];
    const b = pts[Math.floor(hash(i * 17 + seed + 2) * n)];
    lineVerts.push([a, b]);
  }
  lineVerts.forEach(([a, b], i) => {
    layers.push(shapeLayer({
      name: `starmap_line${i}`, ip, op: precompDur,
      transform: { o: staticProp(45), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('line', [pathItem([a, b], false), strokeItem(theme.accent, 1, 100)])],
    }));
  });
  pts.forEach(([x, y], i) => {
    const bright = i % 4 === 0;
    const twinkleAt = (t) => (0.4 + 0.6 * (0.5 + 0.5 * Math.sin((t + phaseStart) * 2 + i * 1.7))) * 100;
    layers.push(shapeLayer({
      name: `starmap_star${i}`, ip, op: precompDur,
      transform: {
        o: collapsedSineKf(ip, precompDur, 2, phaseStart * 2 + i * 1.7, twinkleAt),
        r: staticProp(0), p: staticProp([x, y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]),
      },
      shapes: [shapeGroup('star', [ellipseItem({ size: [bright ? 6 : 3.6, bright ? 6 : 3.6] }), fillItem(bright ? theme.bright : theme.accent, 100)])],
    }));
  });
  return layers;
}

// ---- schematic (ping-pong linear bucket) ----
// draw-widgets.js:692-718: 6 static hash-seeded bent traces (moveTo -> midX
// -> y2 -> end) + a dot that ping-pongs along each trace's two legs on a
// repeating linear phase (ph = (t*0.5+hash)%1: first half of the cycle
// travels leg 1, second half travels leg 2) — same repeating-linear-segment
// treatment as network/spiral, but the position function is itself
// piecewise (two legs) rather than one lerp.
export function schematicLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed, rectOverride, entryT0Override) {
  const rect = rectOverride || SLOT_RECTS[slotIndex];
  const title = rectOverride ? null : 'SCHEMATIC';
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, title, entryT0Override);
  const ip = Math.max(0, frameT0);
  for (let i = 0; i < 6; i++) {
    const y = rect.y + 44 + hash(i * 3 + seed) * (rect.h - 66);
    const midX = rect.x + 30 + hash(i * 7 + seed) * (rect.w - 70);
    const y2 = rect.y + 44 + hash(i * 11 + seed + 1) * (rect.h - 66);
    const p0 = [rect.x + 14, y], p1 = [midX, y], p2 = [midX, y2], p3 = [rect.x + rect.w - 14, y2];
    layers.push(shapeLayer({
      name: `schematic_trace${i}`, ip, op: precompDur,
      transform: { o: staticProp(55), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('trace', [pathItem([p0, p1, p2, p3], false), strokeItem(theme.accent, 1.5, 100)])],
    }));
    layers.push(shapeLayer({
      name: `schematic_junction${i}`, ip, op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([midX, y2, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('j', [rectItem({ size: [6, 6] }), fillItem(theme.accent, 100)])],
    }));
    const rate = 0.5, offset = hash(i * 13);
    const period = 1 / rate;
    const posAt = (ph) => ph < 0.5 ? lerpXY(p0, p1, ph * 2) : lerpXY(p2, p3, (ph - 0.5) * 2);
    let tCyc = ip - ((ip * rate + offset) % 1) / rate;
    if (tCyc > ip) tCyc -= period;
    const points = [];
    let cycle = 0;
    for (let tc = tCyc; tc < precompDur; tc += period) {
      const segStart = Math.max(ip, tc), segEnd = Math.min(precompDur, tc + period);
      if (segEnd <= segStart) continue;
      const phStart = ((segStart * rate + offset) % 1 + 1) % 1;
      // sample densely enough within this cycle to catch the leg switch at ph=0.5
      const steps = 6;
      for (let s = 0; s <= steps; s++) {
        const localPh = phStart + (s / steps) * (segEnd - segStart) * rate;
        const tt = segStart + (s / steps) * (segEnd - segStart);
        if (tt > precompDur) break;
        const [px, py] = posAt(Math.min(localPh, 1));
        points.push({ t: tt, value: [px, py, 0] });
      }
      cycle++;
      if (cycle > 20) break;
    }
    const posProp = points.length ? animatedProp(points) : staticProp([p0[0], p0[1], 0]);
    layers.push(shapeLayer({
      name: `schematic_dot${i}`, ip, op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: posProp, a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('dot', [ellipseItem({ size: [5, 5] }), fillItem(theme.bright, 100)])],
    }));
  }
  return layers;
}

// ---- dataflow (linear-scroll + frozen-numeric bucket) ----
// draw-widgets.js:878-904: 4 static boxes connected by lines, a packet dot
// per segment traveling at a constant linear rate (same repeating-linear
// treatment as network), and a per-box load% wobbling via
// 40+55*|sin(t*0.7+i*1.4+seed)| — frozen at its settled sine-positive
// reading per the frozen-numeric/idle-sway rules (a wobbling percentage
// isn't the widget's identity, the flowing packets are).
export function dataflowLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'DATA FLOW');
  const ip = Math.max(0, frameT0);
  const n = 4;
  const y = rect.y + rect.h / 2 + 6;
  const xs = [];
  for (let i = 0; i < n; i++) xs.push(rect.x + 24 + (i / (n - 1)) * (rect.w - 48));
  for (let i = 0; i < n - 1; i++) {
    layers.push(shapeLayer({
      name: `dataflow_line${i}`, ip, op: precompDur,
      transform: { o: staticProp(50), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('line', [pathItem([[xs[i] + 9, y], [xs[i + 1] - 9, y]], false), strokeItem(theme.accent, 1.5, 100)])],
    }));
    const rate = 0.9, offset = i * 0.3 + seed;
    const period = 1 / rate;
    let tCyc = ip - ((ip * rate + offset) % 1) / rate;
    if (tCyc > ip) tCyc -= period;
    const points = [];
    let cycle = 0;
    for (let tc = tCyc; tc < precompDur; tc += period) {
      const segStart = Math.max(ip, tc), segEnd = Math.min(precompDur, tc + period);
      if (segEnd <= segStart) continue;
      const phStart = ((segStart * rate + offset) % 1 + 1) % 1;
      const phEnd = phStart + (segEnd - segStart) * rate;
      const [px, py] = lerpXY([xs[i] + 9, y], [xs[i + 1] - 9, y], phStart);
      const [qx, qy] = lerpXY([xs[i] + 9, y], [xs[i + 1] - 9, y], Math.min(phEnd, 1));
      points.push({ t: segStart, value: [px, py, 0] });
      points.push({ t: segEnd, value: [qx, qy, 0] });
      cycle++;
      if (cycle > 40) break;
    }
    const posProp = points.length ? animatedProp(points) : staticProp([xs[i] + 9, y, 0]);
    layers.push(shapeLayer({
      name: `dataflow_packet${i}`, ip, op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: posProp, a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('packet', [ellipseItem({ size: [5, 5] }), fillItem(theme.bright, 100)])],
    }));
  }
  xs.forEach((x, i) => {
    layers.push(shapeLayer({
      name: `dataflow_box${i}`, ip, op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('box', [rectItem({ size: [18, 18], position: [x, y] }), strokeItem(theme.accent, 1.5, 100)])],
    }));
    const load = Math.round(40 + 55 * 0.85); // settled sine-positive reading, wobble dropped
    layers.push(textLayer({
      name: `dataflow_load${i}`, ip, op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([x, y + 30, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      textProp: textAnimatedProp([{ t: 0, value: textDocument(`${load}%`, { fontFamily: theme.monoFont, fontSize: 12, fillColor: theme.accent, justify: 2 }) }]),
    }));
  });
  return layers;
}

// ---- collision (repeating-cycle bucket) ----
// draw-widgets.js:793-822: a static outer ring + a repeating 2-phase cycle
// (period 1.8s): phase 1 (ph<0.6) 8 particles converge inward from the ring
// toward center; phase 2 (ph>=0.6) an expanding/fading shockwave ring. Both
// sub-phases are closed-form per-cycle (linear convergence, easeOutCubic-
// like fade), so the whole thing bakes cleanly as N repeated closed-form
// keyframe groups (N = ceil(precompDur/cycle), typically 3-4 for the HUD
// phase's ~6.4s) rather than a dense per-frame bake or an outright drop.
export function collisionLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'COLLIDER');
  const ip = Math.max(0, frameT0);
  const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 8;
  const cycle = 1.8;
  const rMax = Math.min(rect.w, rect.h) * 0.36;
  layers.push(shapeLayer({
    name: 'collision_ring', ip, op: precompDur,
    transform: { o: staticProp(40), r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('ring', [ellipseItem({ size: [rMax * 2, rMax * 2] }), strokeItem(theme.accent, 1, 100)])],
  }));
  // first cycle boundary at/after ip (cycles are (t+seed)%cycle, phase-locked to seed)
  let cyc0 = Math.floor((ip + seed) / cycle) * cycle - seed;
  if (cyc0 > ip) cyc0 -= cycle;
  const cycles = [];
  for (let c = cyc0; c < precompDur; c += cycle) cycles.push(c);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + seed;
    const points = [];
    cycles.forEach((c0) => {
      const inStart = Math.max(ip, c0), inEnd = Math.min(precompDur, c0 + cycle * 0.6);
      if (inEnd > inStart) {
        points.push({ t: inStart, value: [cx + Math.cos(a) * rMax, cy + Math.sin(a) * rMax, 0] });
        points.push({ t: inEnd, value: [cx, cy, 0] });
      }
    });
    if (!points.length) return; // whole precomp before/after any visible cycle window (shouldn't happen for a >=cycle-length precomp)
    layers.push(shapeLayer({
      name: `collision_particle${i}`, ip, op: precompDur,
      transform: {
        o: staticProp(100), r: staticProp(0),
        p: animatedProp(points),
        a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]),
      },
      shapes: [shapeGroup('p', [ellipseItem({ size: [5, 5] }), fillItem(theme.bright, 100)])],
    }));
  }
  const wavePoints = [];
  cycles.forEach((c0) => {
    const waveStart = Math.max(ip, c0 + cycle * 0.6), waveEnd = Math.min(precompDur, c0 + cycle);
    if (waveEnd > waveStart) {
      wavePoints.push({ t: waveStart, value: [0, 0, 100], opacityAt: 100 });
      wavePoints.push({ t: waveEnd, value: [200, 200, 100], opacityAt: 0 });
    }
  });
  if (wavePoints.length) {
    layers.push(shapeLayer({
      name: 'collision_wave', ip, op: precompDur,
      transform: {
        o: animatedProp(wavePoints.map((p) => ({ t: p.t, value: p.opacityAt }))),
        r: staticProp(0), p: staticProp([cx, cy, 0]), a: staticProp([0, 0, 0]),
        s: animatedProp(wavePoints.map((p) => ({ t: p.t, value: p.value }))),
      },
      shapes: [shapeGroup('wave', [ellipseItem({ size: [rMax * 2, rMax * 2] }), strokeItem(theme.bright, 3, 100)])],
    }));
  }
  return layers;
}

// ---- entangle (continuously-rotating bucket, wavy link simplified) ----
// draw-widgets.js:935-973: 2 particles orbiting in anti-phase on small
// static ellipse tracks (collapsed sinusoidal, same treatment as orbit's
// markers) joined by a "wavy link" shape that is fully recomputed every
// frame (24 vertices, each with its own sin(k*pi*4+t*9) ripple riding on
// top of the two endpoints' own motion) — a continuously-redrawn procedural
// line with no closed form, the exact "dense unreadable bake" case the plan
// calls out. Per the standing simplification permission: the link freezes
// at its shape at the precomp's settled end instant (still following the
// two endpoints via a plain 2-point path recomputed per keyframe would
// require the same dense bake, so instead the link is a static shape at the
// phase's final settled endpoint positions) — the orbiting dots (the
// widget's actual visual identity) stay fully animated. Sync% readout
// freezes per the frozen-numeric rule.
export function entangleLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'ENTANGLE');
  const ip = Math.max(0, frameT0);
  const cy = rect.y + rect.h * 0.52;
  const x1 = rect.x + rect.w * 0.28, x2 = rect.x + rect.w * 0.72;
  const orbR = Math.min(rect.w * 0.12, rect.h * 0.16);
  [x1, x2].forEach((x, i) => {
    layers.push(shapeLayer({
      name: `entangle_track${i}`, ip, op: precompDur,
      transform: { o: staticProp(40), r: staticProp(0), p: staticProp([x, cy, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('track', [ellipseItem({ size: [orbR * 2, orbR * 1.2] }), strokeItem(theme.accent, 1, 100)])],
    }));
  });
  const posAt = (localT, phOffset) => {
    const a = (localT + phaseStart) * 2.2 + seed + phOffset;
    return [Math.cos(a) * orbR, Math.sin(a) * orbR * 0.6];
  };
  const p1At = (t) => { const [dx, dy] = posAt(t, 0); return [x1 + dx, cy + dy, 0]; };
  const p2At = (t) => { const [dx, dy] = posAt(t, Math.PI); return [x2 + dx, cy + dy, 0]; };
  layers.push(shapeLayer({
    name: 'entangle_p1', ip, op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: collapsedSineKf(ip, precompDur, 2.2, phaseStart * 2.2 + seed, p1At), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('p1', [ellipseItem({ size: [8, 8] }), fillItem(theme.bright, 100)])],
  }));
  layers.push(shapeLayer({
    name: 'entangle_p2', ip, op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: collapsedSineKf(ip, precompDur, 2.2, phaseStart * 2.2 + seed + Math.PI, p2At), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('p2', [ellipseItem({ size: [8, 8] }), fillItem(theme.bright, 100)])],
  }));
  // link frozen at its settled shape at phaseEnd (canonical time)
  const p1f = p1At(phaseEnd - phaseStart), p2f = p2At(phaseEnd - phaseStart);
  const linkVerts = [];
  for (let i = 0; i <= 24; i++) {
    const k = i / 24;
    const x = p1f[0] + (p2f[0] - p1f[0]) * k;
    const y = p1f[1] + (p2f[1] - p1f[1]) * k + Math.sin(k * Math.PI * 4 + (phaseEnd) * 9) * 5 * Math.sin(k * Math.PI);
    linkVerts.push([x, y]);
  }
  layers.push(shapeLayer({
    name: 'entangle_link', ip, op: precompDur,
    transform: { o: staticProp(70), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('link', [pathItem(linkVerts, false), strokeItem(theme.accent, 1.5, 100)])],
  }));
  layers.push(textLayer({
    name: 'entangle_sync', ip, op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rect.x + rect.w / 2, rect.y + rect.h - 14, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument('SYNC 98.4%', { fontFamily: theme.monoFont, fontSize: 15, fillColor: theme.accent, justify: 2 }) }]),
  }));
  return layers;
}

// ---- keypad (frozen bucket, simplified) ----
// draw-widgets.js:666-690: a 3-column keypad grid where a single "pressed"
// key jumps to a new hash-picked cell every ~0.625s
// (floor(t*1.6)) forever — a discrete, unbounded hash-driven state change
// with no closed form and no short event window to dense-sample within (it
// never settles). Per the standing simplification permission: simplified
// to a static grid with ONE key frozen in the "pressed" state (the
// precomp's settled instant's pick) — reads as "a key was just pressed"
// without an endless random-highlight bake.
export function keypadLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed) {
  const rect = SLOT_RECTS[slotIndex];
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, 'AUTH PAD');
  const ip = Math.max(0, frameT0);
  const cols = 3, rows = Math.min(4, Math.floor((rect.h - 50) / 34));
  const kw = (rect.w - 28 - (cols - 1) * 6) / cols;
  const tSample = phaseEnd - phaseStart;
  const pressed = Math.floor(hash(Math.floor(tSample * 1.6) + seed) * (cols * rows));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c;
      const x = rect.x + 14 + c * (kw + 6) + kw / 2, y = rect.y + 38 + r * 34 + 14;
      const hot = i === pressed;
      const glyph = String.fromCharCode(65 + Math.floor(hash((i + seed) * 31) * 26));
      layers.push(shapeLayer({
        name: `keypad_key${i}`, ip, op: precompDur,
        transform: { o: staticProp(hot ? 90 : 50), r: staticProp(0), p: staticProp([x, y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
        shapes: [shapeGroup('key', [
          rectItem({ size: [kw, 28] }),
          ...(hot ? [fillItem(theme.accent, 100)] : []),
          strokeItem(theme.accent, 1.5, 100),
        ])],
      }));
      layers.push(textLayer({
        name: `keypad_glyph${i}`, ip, op: precompDur,
        transform: { o: staticProp(hot ? 90 : 50), r: staticProp(0), p: staticProp([x, y + 5, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
        textProp: textAnimatedProp([{ t: 0, value: textDocument(glyph, { fontFamily: theme.monoFont, fontSize: 15, fillColor: hot ? theme.bg : theme.accent, justify: 2 }) }]),
      }));
    }
  }
  return layers;
}

// ---- systemtree (static geometry, flattened) ----
// draw-widgets.js:843-876: a static root/branch/leaf tree structure (all
// positions hash-seeded but fixed, not t-dependent) with a per-node stepped
// hash blink (floor(t)/floor(t*2)) toggling each node between "on"/"dim".
// The structure itself is clean static geometry, so — per the standing
// simplification permission — this flattens to the tree fully lit/static
// (dropping only the blink, same bucket as clock's dropped LIVE blink)
// rather than moving the whole widget to LOTTIE_DROP.
export function systemtreeLayers(cfg, tl, theme, phaseStart, phaseEnd, slotIndex, seed, rectOverride, entryT0Override) {
  const rect = rectOverride || SLOT_RECTS[slotIndex];
  const title = rectOverride ? null : 'SYS TREE';
  const { layers, t0: frameT0, precompDur } = widgetFrameLayers(tl, theme, phaseStart, phaseEnd, slotIndex, rect, title, entryT0Override);
  const ip = Math.max(0, frameT0);
  const rootX = rect.x + 24, rootY = rect.y + rect.h / 2 + 6;
  layers.push(shapeLayer({
    name: 'systemtree_root', ip, op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([rootX, rootY, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [shapeGroup('root', [ellipseItem({ size: [10, 10] }), fillItem(theme.accent, 100)])],
  }));
  const l1 = 3;
  for (let i = 0; i < l1; i++) {
    const y1 = rect.y + 46 + (i / (l1 - 1)) * (rect.h - 72);
    const x1 = rect.x + rect.w * 0.45;
    layers.push(shapeLayer({
      name: `systemtree_branch${i}`, ip, op: precompDur,
      transform: { o: staticProp(55), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('branch', [pathItem([[rootX, rootY], [x1 - 6, y1]], false), strokeItem(theme.accent, 1.5, 100)])],
    }));
    layers.push(shapeLayer({
      name: `systemtree_node${i}`, ip, op: precompDur,
      transform: { o: staticProp(100), r: staticProp(0), p: staticProp([x1, y1, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
      shapes: [shapeGroup('node', [ellipseItem({ size: [8, 8] }), fillItem(theme.accent, 100)])],
    }));
    for (let j = 0; j < 2; j++) {
      const y2 = y1 + (j ? 14 : -14);
      const x2 = rect.x + rect.w - 34;
      layers.push(shapeLayer({
        name: `systemtree_twig${i}_${j}`, ip, op: precompDur,
        transform: { o: staticProp(45), r: staticProp(0), p: staticProp([0, 0, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
        shapes: [shapeGroup('twig', [pathItem([[x1, y1], [x2 - 5, y2]], false), strokeItem(theme.accent, 1.5, 100)])],
      }));
      layers.push(shapeLayer({
        name: `systemtree_leaf${i}_${j}`, ip, op: precompDur,
        transform: { o: staticProp(95), r: staticProp(0), p: staticProp([x2, y2, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
        shapes: [shapeGroup('leaf', [rectItem({ size: [6, 6] }), fillItem(theme.bright, 100)])],
      }));
    }
  }
  return layers;
}
