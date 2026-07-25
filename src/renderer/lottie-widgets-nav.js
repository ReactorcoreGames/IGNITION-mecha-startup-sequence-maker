// Lottie description layer, split out of lottie-widgets.js (which was
// growing unwieldy as the batched widget pass approached): nav-domain
// instruments + reticles. Same conventions as lottie-widgets.js — every
// function takes (cfg, tl, theme, phaseStart, phaseEnd, ...) and returns
// Bodymovin layer objects with baked keyframes; see that file's header
// comment and export-output-expansions.md item 4 / the approved plan for
// full scope. Re-exported from lottie-widgets.js so existing import sites
// don't need to change.

import { hash } from './draw-util.js';
import {
  shapeLayer, textLayer, textDocument, textAnimatedProp, shapeGroup, rectItem, pathItem, fillItem,
  strokeItem, closedFormKf, collapsedLinearKf, collapsedSineKf, denseWindowKf, staticProp, animatedProp,
  ellipseItem,
} from './lottie-build.js';

// ---------------------------------------------------------------- nav domains
// draw-hud.js's drawNav/drawTape/drawVTape/drawHorizonLadder/drawNavSphere/
// drawOrbitReadouts + drawReticle are NOT in a widget slot — they have their
// own fixed screen position (not from SLOT_RECTS) and their own entrance
// timing (inP(0.0) for nav, inP(0.85, 0.7) for the reticle, vs a slot's own
// inP(0.45+i*0.13)). None of the shared slot helpers in lottie-widgets.js
// apply here.
//
// env.t in draw-hud.js is CANONICAL (absolute) time throughout — confirmed,
// no phaseStart subtraction exists anywhere in that file. Every raw
// Math.sin(t*rate+phase)/t*rate call here needs the same phaseStart-added-back
// treatment radarLayers already established (see angAt() there): evaluate the
// physics at (localT + phaseStart), then convert any resulting Lottie
// keyframe *time* back to local time by subtracting phaseStart again.
//
// Per the standing simplification permission, this port drops the following
// idle-sway/micro-jitter (barely-perceptible, not core to any instrument's
// identity, same bucket as the already-dropped HUD drift wobble and radar's
// trail-fan gradient): drawHorizonLadder's roll/pitch drift (frozen at
// roll=0/pitch=0), drawNavSphere's 4 meridian ellipses' rotation (frozen at
// their entrance-time phase), and the reticle-wide idle position sway +
// breathing scale pulse (frozen centered, breathe=1). It also extends the
// frozen-numeric decision (originally scoped to just the readout digits) to
// the tick-tape geometry those readouts sit inside of: once DEPTH/ALT/ORBITAL
// TRACK's digits are frozen at a settled value, animating the tape ticks
// underneath them independently would show inconsistent motion next to a
// static number, so the whole tape (ticks + readout) freezes at the same
// settled instant (phaseEnd). The remaining animated pieces — reticle
// rotation/sweep elements, which ARE each reticle kind's visual identity —
// are kept, via collapsedLinearKf/collapsedSineKf/denseWindowKf exactly as
// radarLayers already proved out.

const NAV_TAPE_Y = 96, NAV_TAPE_LABEL_Y = 88, NAV_TAPE_UNIT_Y = 146; // draw-hud.js:196-209
const NAV_VTAPE_X = 1330, NAV_VTAPE_Y0 = 330, NAV_VTAPE_Y1 = 810; // draw-hud.js:217
const NAV_CENTER_X = 960, NAV_CENTER_Y = 570; // W/2, 570 — draw-hud.js:272,307,356 (horizon/sphere/reticle share this anchor)
const NAV_SPHERE_R = 215; // draw-hud.js:307

export function navOffsets(cfg) {
  const ns = cfg.hud?.navSeed ?? 0;
  return {
    yaw: hash(ns + 1) * 360,
    depth: 60 + hash(ns + 2) * 420,
    alt: 300 + hash(ns + 3) * 9000,
    phase: hash(ns + 4) * Math.PI * 2,
    orbit: hash(ns + 5) * 360,
  };
}

// shared entrance: opacity 0->100, closed-form easeOutExpo (draw-hud.js's
// inP(delay, dur) = easeOutExpo(seg(t, b.assemble+delay, dur))). Nav/reticle
// fade in place (ctx.globalAlpha = p) — no x-slide at this level (drawTape/
// drawVTape have their OWN slide, handled separately below).
function navEntryOpacity(tl, phaseStart, delay, dur = 0.55) {
  const t0 = tl.b3.assemble - phaseStart + delay;
  return { t0, dur, opacityProp: closedFormKf(t0, dur, 0, 100, 'easeOutExpo') };
}

// ---- top tape (compass: ground/sea/air; orbit: space) ----
// draw-hud.js:165-212. Frozen at phaseEnd's settled `value` per the
// tape-freeze decision above — once frozen, tick positions/labels are static
// geometry; only the entrance slide+fade remain animated.
export function navTapeLayers(cfg, tl, theme, phaseStart, phaseEnd) {
  const kind = cfg.hud?.nav || 'ground';
  if (kind === 'none') return [];
  const o = navOffsets(cfg);
  const isOrbit = kind === 'space';
  const canonicalEnd = phaseEnd; // env.t at the settled instant
  let value, labelFn, unit = null, step = 5;
  if (isOrbit) {
    value = (o.orbit + canonicalEnd * 3.1) % 360;
    step = 10;
    unit = 'ORBITAL TRACK';
    labelFn = (v) => String(((Math.round(v) % 360) + 360) % 360) + '°';
  } else {
    value = o.yaw + Math.sin(canonicalEnd * 0.3 + o.phase) * 12;
    labelFn = (v) => {
      const norm = ((Math.round(v) % 360) + 360) % 360;
      return { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm] || String(norm);
    };
  }

  const { t0, dur, opacityProp } = navEntryOpacity(tl, phaseStart, 0.0);
  const precompDur = phaseEnd - phaseStart;
  const transform = { o: opacityProp, r: staticProp(0), p: animatedProp([{ t: t0, value: [0, -90, 0], ease: { o: { x: 0.19, y: 1 }, i: { x: 0.22, y: 1 } } }, { t: t0 + dur, value: [0, 0, 0] }]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) };
  const ip = Math.max(0, t0);
  const layers = [];

  const majorTickVerts = [];
  const minorTickVerts = [];
  const labels = [];
  const firstTick = Math.ceil((value - 42 * (step / 5)) / step) * step;
  for (let v = firstTick; v <= value + 42 * (step / 5); v += step) {
    const x = NAV_CENTER_X + ((v - value) / step) * 55;
    if (x < 400 || x > 1920 - 400) continue;
    const major = Math.round(v / step) % 3 === 0;
    const y1 = major ? 110 : 104;
    (major ? majorTickVerts : minorTickVerts).push([x, NAV_TAPE_Y], [x, y1]);
    if (major) labels.push({ x, v });
  }
  if (majorTickVerts.length) {
    layers.push(shapeLayer({
      name: 'nav_tape_ticks_major', ip, op: precompDur, transform,
      shapes: majorTickVerts.reduce((acc, _, i) => {
        if (i % 2 !== 0) return acc;
        acc.push(shapeGroup(`tick${i / 2}`, [pathItem([majorTickVerts[i], majorTickVerts[i + 1]], false), strokeItem(theme.accent, 2.5, 95)]));
        return acc;
      }, []),
    }));
  }
  if (minorTickVerts.length) {
    layers.push(shapeLayer({
      name: 'nav_tape_ticks_minor', ip, op: precompDur, transform,
      shapes: minorTickVerts.reduce((acc, _, i) => {
        if (i % 2 !== 0) return acc;
        acc.push(shapeGroup(`tick${i / 2}`, [pathItem([minorTickVerts[i], minorTickVerts[i + 1]], false), strokeItem(theme.accent, 1.5, 45)]));
        return acc;
      }, []),
    }));
  }
  // labels/unit need their own fixed screen position (transform.p carries the
  // shared slide+fade, not a per-label offset) — same slide+opacity via a
  // per-layer transform built from the shared slideProp/opacityProp, with a
  // static per-label (x,y).
  const labelTransform = (x, y) => ({ o: opacityProp, r: staticProp(0), p: animatedProp([{ t: t0, value: [x, y - 90, 0], ease: { o: { x: 0.19, y: 1 }, i: { x: 0.22, y: 1 } } }, { t: t0 + dur, value: [x, y, 0] }]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) });
  labels.forEach((lb, i) => {
    layers.push(textLayer({
      name: `nav_tape_label${i}`, ip, op: precompDur, transform: labelTransform(lb.x, NAV_TAPE_LABEL_Y),
      textProp: textAnimatedProp([{ t: 0, value: textDocument(labelFn(lb.v), { fontFamily: theme.monoFont, fontSize: 20, fillColor: theme.accent, justify: 2 }) }]),
    }));
  });
  layers.push(shapeLayer({
    name: 'nav_tape_chevron', ip, op: precompDur, transform,
    shapes: [shapeGroup('chevron', [pathItem([[NAV_CENTER_X - 8, 118], [NAV_CENTER_X, 126], [NAV_CENTER_X + 8, 118]], false), strokeItem(theme.accent, 2.5, 100)])],
  }));
  if (unit) {
    layers.push(textLayer({
      name: 'nav_tape_unit', ip, op: precompDur, transform: labelTransform(NAV_CENTER_X, NAV_TAPE_UNIT_Y),
      textProp: textAnimatedProp([{ t: 0, value: textDocument(unit, { fontFamily: theme.monoFont, fontSize: 15, fillColor: theme.accent, justify: 2 }) }]),
    }));
  }
  return layers;
}

// ---- vertical tape (altimeter / depth) ----
// draw-hud.js:215-267, shared by sea (DEPTH) and air (ALT). valueAt(canonicalT)
// is the caller's settled-value expression; evaluated once at phaseEnd per
// the frozen-numeric/frozen-tape decision.
export function navVTapeLayers(cfg, tl, theme, phaseStart, phaseEnd, label, unit, valueAt, downward) {
  const value = valueAt(phaseEnd);
  const { t0, dur, opacityProp } = navEntryOpacity(tl, phaseStart, 0.0);
  const precompDur = phaseEnd - phaseStart;
  const ip = Math.max(0, t0);
  const transform = { o: opacityProp, r: staticProp(0), p: animatedProp([{ t: t0, value: [120, 0, 0], ease: { o: { x: 0.19, y: 1 }, i: { x: 0.22, y: 1 } } }, { t: t0 + dur, value: [0, 0, 0] }]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) };
  const x = NAV_VTAPE_X, y0 = NAV_VTAPE_Y0, y1 = NAV_VTAPE_Y1, yc = (y0 + y1) / 2;
  const layers = [];

  layers.push(shapeLayer({
    name: 'navv_baseline', ip, op: precompDur, transform,
    shapes: [shapeGroup('baseline', [pathItem([[x, y0], [x, y1]], false), strokeItem(theme.accent, 2, 100)])],
  }));

  const pxPerUnit = 4.4, step = 10;
  const range = (y1 - y0) / 2 / pxPerUnit;
  const first = Math.ceil((value - range) / step) * step;
  const majorTicks = [], minorTicks = [], labels = [];
  for (let v = first; v <= value + range; v += step) {
    const dy = (v - value) * pxPerUnit * (downward ? 1 : -1);
    const y = yc + dy;
    if (y < y0 + 8 || y > y1 - 8) continue;
    const major = Math.round(v / step) % 5 === 0;
    const x2 = x + (major ? 16 : 9);
    (major ? majorTicks : minorTicks).push([x, y], [x2, y]);
    if (major) labels.push({ y, v });
  }
  if (majorTicks.length) {
    layers.push(shapeLayer({
      name: 'navv_ticks_major', ip, op: precompDur, transform,
      shapes: majorTicks.reduce((acc, _, i) => {
        if (i % 2 !== 0) return acc;
        acc.push(shapeGroup(`t${i / 2}`, [pathItem([majorTicks[i], majorTicks[i + 1]], false), strokeItem(theme.accent, 2.5, 95)]));
        return acc;
      }, []),
    }));
  }
  if (minorTicks.length) {
    layers.push(shapeLayer({
      name: 'navv_ticks_minor', ip, op: precompDur, transform,
      shapes: minorTicks.reduce((acc, _, i) => {
        if (i % 2 !== 0) return acc;
        acc.push(shapeGroup(`t${i / 2}`, [pathItem([minorTicks[i], minorTicks[i + 1]], false), strokeItem(theme.accent, 1.5, 45)]));
        return acc;
      }, []),
    }));
  }
  // text layers need their own fixed screen position — build a per-layer
  // transform carrying the shared slide(x)+fade with a static (x,y) offset,
  // same fix as navTapeLayers' labelTransform.
  const posTransform = (px, py) => ({ o: opacityProp, r: staticProp(0), p: animatedProp([{ t: t0, value: [px + 120, py, 0], ease: { o: { x: 0.19, y: 1 }, i: { x: 0.22, y: 1 } } }, { t: t0 + dur, value: [px, py, 0] }]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) });
  labels.forEach((lb, i) => {
    layers.push(textLayer({
      name: `navv_label${i}`, ip, op: precompDur, transform: posTransform(x + 22, lb.y + 5),
      textProp: textAnimatedProp([{ t: 0, value: textDocument(String(Math.round(lb.v)), { fontFamily: theme.monoFont, fontSize: 16, fillColor: theme.accent, justify: 0 }) }]),
    }));
  });

  // text layers must come BEFORE (= in front of, per Lottie's front-to-back
  // layer array order) the box's opaque fill, or the fill paints over them.
  layers.push(textLayer({
    name: 'navv_readout_value', ip, op: precompDur, transform: posTransform(x - 18, yc + 7),
    textProp: textAnimatedProp([{ t: 0, value: textDocument(String(Math.round(value)), { fontFamily: theme.monoFont, fontSize: 20, fillColor: theme.bright, justify: 1 }) }]),
  }));
  layers.push(shapeLayer({
    name: 'navv_readout_box', ip, op: precompDur, transform,
    shapes: [
      shapeGroup('fill', [rectItem({ size: [88, 36], position: [x - 96 + 44, yc] }), fillItem(theme.bg, 100)]),
      shapeGroup('stroke', [rectItem({ size: [88, 36], position: [x - 96 + 44, yc] }), strokeItem(theme.accent, 2, 100)]),
      shapeGroup('arrow', [pathItem([[x - 8, yc - 6], [x, yc], [x - 8, yc + 6]], false), strokeItem(theme.accent, 2, 100)]),
    ],
  }));
  layers.push(textLayer({
    name: 'navv_readout_label', ip, op: precompDur, transform: posTransform(x - 96, yc - 26),
    textProp: textAnimatedProp([{ t: 0, value: textDocument(`${label} ${unit}`, { fontFamily: theme.monoFont, fontSize: 13, fillColor: theme.accent, justify: 0 }) }]),
  }));
  return layers;
}

// ---- horizon ladder (air only), faint underlay behind the reticle ----
// draw-hud.js:270-302. Idle roll/pitch drift dropped per the idle-sway rule
// (frozen at roll=0/pitch=0) — the 5-rung ladder itself is kept, only its
// idle wobble is not.
export function navHorizonLadderLayers(cfg, tl, theme, phaseStart, phaseEnd) {
  const { t0, dur, opacityProp } = navEntryOpacity(tl, phaseStart, 0.0);
  const precompDur = phaseEnd - phaseStart;
  const ip = Math.max(0, t0);
  const cappedOpacity = animatedProp([{ t: t0, value: 0, ease: { o: { x: 0.19, y: 1 }, i: { x: 0.22, y: 1 } } }, { t: t0 + dur, value: 42 }]);
  const transform = { o: cappedOpacity, r: staticProp(0), p: staticProp([NAV_CENTER_X, NAV_CENTER_Y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) };
  const layers = [];
  for (const deg of [-10, -5, 0, 5, 10]) {
    const y = -deg * 9; // pitch frozen at 0
    const wSeg = deg === 0 ? 250 : 150;
    const gap = deg === 0 ? 120 : 100;
    const shapes = [shapeGroup(`rung${deg}`, [
      pathItem([[-gap - wSeg, y], [-gap, y]], false),
      pathItem([[gap, y], [gap + wSeg, y]], false),
      strokeItem(theme.accent, deg === 0 ? 2.5 : 1.5, 100),
    ])];
    layers.push(shapeLayer({ name: `horizon_rung${deg}`, ip, op: precompDur, transform, shapes }));
    if (deg !== 0) {
      layers.push(textLayer({
        name: `horizon_label_r${deg}`, ip, op: precompDur,
        transform: { ...transform, p: staticProp([NAV_CENTER_X + gap + wSeg + 8, NAV_CENTER_Y + y + 5, 0]) },
        textProp: textAnimatedProp([{ t: 0, value: textDocument(String(Math.abs(deg)), { fontFamily: theme.monoFont, fontSize: 14, fillColor: theme.accent, justify: 0 }) }]),
      }));
      layers.push(textLayer({
        name: `horizon_label_l${deg}`, ip, op: precompDur,
        transform: { ...transform, p: staticProp([NAV_CENTER_X - gap - wSeg - 8, NAV_CENTER_Y + y + 5, 0]) },
        textProp: textAnimatedProp([{ t: 0, value: textDocument(String(Math.abs(deg)), { fontFamily: theme.monoFont, fontSize: 14, fillColor: theme.accent, justify: 1 }) }]),
      }));
    }
  }
  return layers;
}

// ---- wireframe nav sphere (space only), faint underlay behind the reticle ----
// draw-hud.js:305-332. The 4 meridian ellipses' rotation is idle-sway
// (not core to the instrument's identity — the sphere reads the same whether
// or not the meridians keep turning) — frozen at their entrance-time (t0)
// phase per the idle-sway drop, avoiding the "4 independently-morphing
// ellipses" AE-editability concern flagged during exploration.
export function navSphereLayers(cfg, tl, theme, phaseStart, phaseEnd) {
  const o = navOffsets(cfg);
  const { t0, dur, opacityProp } = navEntryOpacity(tl, phaseStart, 0.0);
  const precompDur = phaseEnd - phaseStart;
  const ip = Math.max(0, t0);
  const cappedOpacity = animatedProp([{ t: t0, value: 0, ease: { o: { x: 0.19, y: 1 }, i: { x: 0.22, y: 1 } } }, { t: t0 + dur, value: 22 }]);
  const transform = { o: cappedOpacity, r: staticProp(0), p: staticProp([NAV_CENTER_X, NAV_CENTER_Y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) };
  const r = NAV_SPHERE_R;
  const layers = [shapeLayer({
    name: 'navsphere_outer', ip, op: precompDur, transform,
    shapes: [shapeGroup('outer', [ellipseItem({ size: [r * 2, r * 2] }), strokeItem(theme.accent, 1.5, 100)])],
  })];
  // meridians frozen at t0 (canonical t0+phaseStart) — same phaseStart
  // round-trip radarLayers uses, here evaluated once rather than kept live.
  for (let i = 0; i < 4; i++) {
    const ph = (t0 + phaseStart) * 0.12 + o.phase + (i / 4) * Math.PI;
    const rx = Math.abs(Math.cos(ph)) * r;
    if (rx < 6) continue;
    layers.push(shapeLayer({
      name: `navsphere_meridian${i}`, ip, op: precompDur, transform,
      shapes: [shapeGroup('meridian', [ellipseItem({ size: [rx * 2, r * 2] }), strokeItem(theme.accent, 1.5, 100)])],
    }));
  }
  for (const f of [-0.55, 0, 0.55]) {
    const y = f * r;
    const rx = Math.sqrt(1 - f * f) * r;
    layers.push(shapeLayer({
      name: `navsphere_lat${f}`, ip, op: precompDur,
      transform: { ...transform, p: staticProp([NAV_CENTER_X, NAV_CENTER_Y + y, 0]) },
      shapes: [shapeGroup('lat', [ellipseItem({ size: [rx * 2, rx * 0.16 * 2] }), strokeItem(theme.accent, 1.5, 100)])],
    }));
  }
  return layers;
}

// ---- APO/PERI/VEL readout (space only) ----
// draw-hud.js:334-346. Live numeric readout — frozen at phaseEnd's settled
// value per the frozen-numeric decision (the sinusoidal jitter terms are
// cosmetically negligible: +-2km on ~300-1200km, +-0.02 km/s on ~6.5-9.5 km/s).
export function navOrbitReadoutsLayers(cfg, tl, theme, phaseStart, phaseEnd) {
  const ns = cfg.hud?.navSeed ?? 0;
  const t = phaseEnd;
  const apo = 300 + hash(ns + 8) * 900 + Math.sin(t * 0.11) * 2;
  const peri = apo * (0.55 + hash(ns + 9) * 0.3) + Math.sin(t * 0.13 + 1) * 2;
  const vel = 6.5 + hash(ns + 10) * 3 + Math.sin(t * 0.4) * 0.02;
  const { t0, dur, opacityProp } = navEntryOpacity(tl, phaseStart, 0.0);
  const precompDur = phaseEnd - phaseStart;
  const cappedOpacity = animatedProp([{ t: t0, value: 0, ease: { o: { x: 0.19, y: 1 }, i: { x: 0.22, y: 1 } } }, { t: t0 + dur, value: 90 }]);
  return [textLayer({
    name: 'nav_orbit_readouts',
    ip: Math.max(0, t0),
    op: precompDur,
    transform: { o: cappedOpacity, r: staticProp(0), p: staticProp([NAV_CENTER_X, 176, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    textProp: textAnimatedProp([{ t: 0, value: textDocument(`APO ${apo.toFixed(0)} KM   ·   PERI ${peri.toFixed(0)} KM   ·   VEL ${vel.toFixed(2)} KM/S`, { fontFamily: theme.monoFont, fontSize: 16, fillColor: theme.accent, justify: 2 }) }]),
  })];
}

// ---- top-level nav-domain dispatcher (mirrors drawNav's kind switch) ----
export function navDomainLayers(cfg, tl, theme, phaseStart, phaseEnd) {
  const kind = cfg.hud?.nav || 'ground';
  const o = navOffsets(cfg);
  const layers = [...navTapeLayers(cfg, tl, theme, phaseStart, phaseEnd)];
  if (kind === 'sea') {
    layers.push(...navVTapeLayers(cfg, tl, theme, phaseStart, phaseEnd, 'DEPTH', 'M',
      (ct) => o.depth + Math.sin(ct * 0.19 + o.phase) * 9 + ct * 0.8, true));
  } else if (kind === 'air') {
    layers.push(...navVTapeLayers(cfg, tl, theme, phaseStart, phaseEnd, 'ALT', 'M',
      (ct) => o.alt + Math.sin(ct * 0.22 + o.phase) * 40 + ct * 2, false));
    layers.push(...navHorizonLadderLayers(cfg, tl, theme, phaseStart, phaseEnd));
  } else if (kind === 'space') {
    layers.push(...navSphereLayers(cfg, tl, theme, phaseStart, phaseEnd));
    layers.push(...navOrbitReadoutsLayers(cfg, tl, theme, phaseStart, phaseEnd));
  }
  return layers;
}

// ---------------------------------------------------------------- reticles
// draw-hud.js:350-626. Shared setup: fixed center (960,570), no idle sway.
// Idle position sway (Math.sin(t*0.41)/cos(t*0.33)) and the breathing scale
// pulse (1+0.014*sin(t*2.1)) are dropped per the idle-sway rule — frozen
// centered, breathe=1 — leaving only each kind's own rotation/sweep motion
// (which IS that reticle's visual identity) animated.

function readyPulseRingLayer(tl, theme, phaseStart, phaseEnd) {
  const t0 = tl.b3.ready - phaseStart;
  const dur = 0.8;
  const precompDur = phaseEnd - phaseStart;
  const opacityProp = closedFormKf(t0, dur, 80, 0, 'easeOutCubic');
  const radiusProp = closedFormKf(t0, dur, 120, 120 + 260, 'easeOutCubic');
  const widthProp = closedFormKf(t0, dur, 4, 0, 'easeOutCubic');
  return shapeLayer({
    name: 'reticle_ready_pulse',
    ip: Math.max(0, t0),
    op: precompDur,
    transform: { o: staticProp(100), r: staticProp(0), p: staticProp([NAV_CENTER_X, NAV_CENTER_Y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) },
    shapes: [{
      ty: 'gr', nm: 'ring',
      it: [
        { ty: 'el', nm: 'ellipse', p: staticProp([0, 0]), s: animatedProp([{ t: t0, value: [240, 240] }, { t: t0 + dur, value: [(120 + 260) * 2, (120 + 260) * 2] }]) },
        { ty: 'st', nm: 'stroke', c: staticProp([1, 1, 1]), o: opacityProp, w: widthProp },
        { ty: 'tr', ...{ o: staticProp(100), r: staticProp(0), p: staticProp([0, 0]), a: staticProp([0, 0]), s: staticProp([100, 100]) } },
      ],
    }],
  });
}

function reticleTransform(tl, theme, phaseStart) {
  const { t0, dur, opacityProp } = navEntryOpacity(tl, phaseStart, 0.85, 0.7);
  const opacity95 = animatedProp([{ t: t0, value: 0, ease: { o: { x: 0.19, y: 1 }, i: { x: 0.22, y: 1 } } }, { t: t0 + dur, value: 95 }]);
  return { t0, dur, transform: { o: opacity95, r: staticProp(0), p: staticProp([NAV_CENTER_X, NAV_CENTER_Y, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]) } };
}

function dotShape(theme, r = 3.5) {
  return shapeGroup('dot', [ellipseItem({ size: [r * 2, r * 2] }), fillItem(theme.bright, 100)]);
}

function reticleStatic(name, ip, precompDur, transform, groups) {
  return shapeLayer({ name, ip, op: precompDur, transform, shapes: groups });
}

// ---- classic: 4 rotating corner arcs + static crosshair/brackets/dot ----
function reticleClassic(cfg, tl, theme, phaseStart, phaseEnd, seed) {
  const { t0, transform } = reticleTransform(tl, theme, phaseStart);
  const precompDur = phaseEnd - phaseStart;
  const ip = Math.max(0, t0);
  const angAt = (localT) => ((localT + phaseStart) * 0.18) * (180 / Math.PI) + 0.18 * (180 / Math.PI); // draw-hud.js:372, rad->deg
  const layers = [];
  for (let i = 0; i < 4; i++) {
    const staticOffsetDeg = (i / 4) * 360;
    layers.push(shapeLayer({
      name: `classic_arc${i}`, ip, op: precompDur,
      transform: { ...transform, r: collapsedLinearKf(t0, precompDur, (t) => angAt(t) + staticOffsetDeg) },
      shapes: [shapeGroup('arc', [{ ty: 'sh', nm: 'arc', ks: staticProp(arcPathShape(120, 0, Math.PI / 2 - 0.36)) }, strokeItem(theme.accent, 2.5, 100)])],
    }));
  }
  layers.push(reticleStatic('classic_cross', ip, precompDur, transform, [
    shapeGroup('cross', [
      pathItem([[-70, 0], [-22, 0]], false), pathItem([[70, 0], [22, 0]], false),
      pathItem([[0, -70], [0, -22]], false), pathItem([[0, 70], [0, 22]], false),
      strokeItem(theme.accent, 2, 100),
    ]),
  ]));
  const bk = 158, corners = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
  layers.push(reticleStatic('classic_brackets', ip, precompDur, transform,
    corners.map(([dx, dy], i) => shapeGroup(`bk${i}`, [
      pathItem([[dx * bk, dy * bk - dy * 26], [dx * bk, dy * bk], [dx * bk - dx * 26, dy * bk]], false),
      strokeItem(theme.accent, 3, 100),
    ]))));
  layers.push(reticleStatic('classic_dot', ip, precompDur, transform, [dotShape(theme)]));
  return layers;
}

// arc path as a Lottie shape (open path, center at 0,0, radius r, from a0 to a1)
function arcPathShape(r, a0, span, segs = 16) {
  const verts = [];
  for (let i = 0; i <= segs; i++) {
    const a = a0 + span * (i / segs);
    verts.push([Math.cos(a) * r, Math.sin(a) * r]);
  }
  return { i: verts.map(() => [0, 0]), o: verts.map(() => [0, 0]), v: verts, c: false };
}

// ---- sonar: 3 static rings + collapsed sweep + ghost + dense-window blips ----
// draw-hud.js:394-425. Exactly radarLayers' pattern (lottie-widgets.js): an
// 18-line trail collapses to 1 sweep + 1 ghost line; blips are dense-sampled
// only within their own glow window, phaseStart-corrected angle math.
function reticleSonar(cfg, tl, theme, phaseStart, phaseEnd) {
  const { t0, transform } = reticleTransform(tl, theme, phaseStart);
  const precompDur = phaseEnd - phaseStart;
  const ip = Math.max(0, t0);
  const layers = [];
  for (const r of [52, 96, 140]) {
    layers.push(reticleStatic(`sonar_ring${r}`, ip, precompDur, { ...transform, o: staticProp(50) }, [
      shapeGroup('ring', [ellipseItem({ size: [r * 2, r * 2] }), strokeItem(theme.accent, 1.5, 100)]),
    ]));
  }
  const angAt = (localT) => (localT + phaseStart) * 1.5 * (180 / Math.PI); // draw-hud.js:401, rad->deg, no seed offset
  layers.push(shapeLayer({
    name: 'sonar_sweep', ip, op: precompDur,
    transform: { ...transform, o: staticProp(50), r: collapsedLinearKf(t0, precompDur, angAt) },
    shapes: [shapeGroup('sweep', [pathItem([[0, 0], [140, 0]], false), strokeItem(theme.accent, 2, 100)])],
  }));
  layers.push(shapeLayer({
    name: 'sonar_sweep_ghost', ip, op: precompDur,
    transform: { ...transform, o: staticProp(15), r: collapsedLinearKf(t0, precompDur, (t) => angAt(t) - 15) },
    shapes: [shapeGroup('ghost', [pathItem([[0, 0], [140, 0]], false), strokeItem(theme.accent, 2, 100)])],
  }));
  for (let i = 0; i < 4; i++) {
    const ba = hash(i * 7 + 2) * Math.PI * 2;
    const br = 30 + hash(i * 13 + 5) * 100;
    const bx = Math.cos(ba) * br, by = Math.sin(ba) * br;
    const rate = 1.5, period = (Math.PI * 2) / rate;
    const angAtFrameT0Rad = (t0 + phaseStart) * rate;
    const kFirst = Math.ceil((ba - angAtFrameT0Rad) / (Math.PI * 2));
    const sweepPassT = (ba + kFirst * Math.PI * 2) / rate - phaseStart;
    const glowEndT = sweepPassT + 0.5 * period;
    layers.push(shapeLayer({
      name: `sonar_blip${i}`,
      ip: Math.max(0, sweepPassT),
      op: precompDur,
      transform: {
        o: denseWindowKf(Math.max(t0, sweepPassT), Math.min(glowEndT, precompDur), precompDur, (localT) => {
          const phase = (((localT + phaseStart) * rate - ba) / (Math.PI * 2)) % 1;
          return (phase >= 0 && phase < 0.5 ? 1 - phase * 2 : 0) * 100;
        }, 0),
        r: staticProp(0), p: staticProp([NAV_CENTER_X + bx, NAV_CENTER_Y + by, 0]), a: staticProp([0, 0, 0]), s: staticProp([100, 100, 100]),
      },
      shapes: [shapeGroup('blip', [ellipseItem({ size: [10, 10] }), fillItem(theme.bright, 100)])],
    }));
  }
  layers.push(reticleStatic('sonar_dot', ip, precompDur, { ...transform, o: staticProp(90) }, [dotShape(theme, 3)]));
  return layers;
}

// ---- iris: breathing aperture + 8 rotating blades ----
// draw-hud.js:488-504. Both channels are pure closed-form sinusoids/rotation
// — collapsedSineKf + collapsedLinearKf, no jitter, no drop needed.
function reticleIris(cfg, tl, theme, phaseStart, phaseEnd) {
  const { t0, transform } = reticleTransform(tl, theme, phaseStart);
  const precompDur = phaseEnd - phaseStart;
  const ip = Math.max(0, t0);
  const openAt = (localT) => 0.82 + 0.08 * Math.sin((localT + phaseStart) * 1.3);
  const rotAt = (localT) => (localT + phaseStart) * 0.1 * (180 / Math.PI);
  const layers = [];
  for (let i = 0; i < 8; i++) {
    const staticOffsetRad = (i / 8) * Math.PI * 2;
    const staticOffsetDeg = staticOffsetRad * (180 / Math.PI);
    layers.push(shapeLayer({
      name: `iris_blade_arc${i}`, ip, op: precompDur,
      transform: { ...transform, r: collapsedLinearKf(t0, precompDur, (t) => rotAt(t) + staticOffsetDeg) },
      shapes: [shapeGroup('arc', [{ ty: 'sh', nm: 'arc', ks: staticProp(arcPathShape(110, 0, (Math.PI / 4) * 0.72)) }, strokeItem(theme.accent, 3, 100)])],
    }));
    // blade tip: a radial line from the fixed outer point (108,0) to an
    // openP-interpolated inner point, in the blade's own rotated layer space.
    layers.push(shapeLayer({
      name: `iris_blade_tip${i}`, ip, op: precompDur,
      transform: { ...transform, r: collapsedLinearKf(t0, precompDur, (t) => rotAt(t) + staticOffsetDeg + (Math.PI / 8) * 0.72 * (180 / Math.PI)) },
      shapes: [{
        ty: 'gr', nm: 'tip',
        it: [
          { ty: 'sh', nm: 'tipline', ks: collapsedSineKf(t0, precompDur, 1.3, phaseStart * 1.3, (t) => {
            const openP = openAt(t);
            return { i: [[0, 0], [0, 0]], o: [[0, 0], [0, 0]], v: [[108, 0], [108 * openP, 0]], c: false };
          }) },
          strokeItem(theme.accent, 2, 100),
          { ty: 'tr', ...{ o: staticProp(100), r: staticProp(0), p: staticProp([0, 0]), a: staticProp([0, 0]), s: staticProp([100, 100]) } },
        ],
      }],
    }));
  }
  layers.push(reticleStatic('iris_dot', ip, precompDur, transform, [dotShape(theme, 3)]));
  return layers;
}

// ---- hexsight: outer hex rotation + inner counter-rotation + synced ticks ----
// draw-hud.js:570-593. Two independent linear rotation rates — both remain
// closed-form (collapsedLinearKf), not a drop candidate on complexity
// grounds alone (each is a single clean rotation, just at different rates).
function reticleHexsight(cfg, tl, theme, phaseStart, phaseEnd) {
  const { t0, transform } = reticleTransform(tl, theme, phaseStart);
  const precompDur = phaseEnd - phaseStart;
  const ip = Math.max(0, t0);
  const outerAt = (localT) => (localT + phaseStart) * 0.12 * (180 / Math.PI);
  const innerAt = (localT) => (-(localT + phaseStart) * 0.2 + Math.PI / 6) * (180 / Math.PI);
  const hexPath = (r) => {
    const verts = [];
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      verts.push([Math.cos(a) * r, Math.sin(a) * r]);
    }
    return { i: verts.map(() => [0, 0]), o: verts.map(() => [0, 0]), v: verts, c: true };
  };
  const layers = [
    shapeLayer({
      name: 'hex_outer', ip, op: precompDur,
      transform: { ...transform, r: collapsedLinearKf(t0, precompDur, outerAt) },
      shapes: [shapeGroup('hex', [{ ty: 'sh', nm: 'hex', ks: staticProp(hexPath(112)) }, strokeItem(theme.accent, 2.5, 100)])],
    }),
    shapeLayer({
      name: 'hex_inner', ip, op: precompDur,
      transform: { ...transform, r: collapsedLinearKf(t0, precompDur, innerAt) },
      shapes: [shapeGroup('hex', [{ ty: 'sh', nm: 'hex', ks: staticProp(hexPath(34)) }, strokeItem(theme.accent, 1.8, 100)])],
    }),
  ];
  for (let i = 0; i < 6; i++) {
    const staticOffsetDeg = (i / 6) * 360;
    layers.push(shapeLayer({
      name: `hex_tick${i}`, ip, op: precompDur,
      transform: { ...transform, r: collapsedLinearKf(t0, precompDur, (t) => outerAt(t) + staticOffsetDeg) },
      shapes: [shapeGroup('tick', [pathItem([[112, 0], [126, 0]], false), strokeItem(theme.accent, 2, 100)])],
    }));
  }
  layers.push(reticleStatic('hex_dot', ip, precompDur, transform, [dotShape(theme, 3)]));
  return layers;
}

// ---- fully-static reticle kinds (no `t` anywhere in the canvas branch) ----
// draw-hud.js: chevron(426-450), duplex(451-472), delta(473-487),
// cross(505-522), dot(523-537), arcs(538-553), brackets(554-569),
// starburst(594-612). One shared static-shape builder per kind, sharing the
// one entrance-opacity transform — no per-kind keyframing beyond that.
const STATIC_RETICLE_BUILDERS = {
  chevron: (theme) => [
    shapeGroup('wing_up', [pathItem([[-46, -34], [0, -12], [46, -34]], false), strokeItem(theme.accent, 4, 100)]),
    shapeGroup('wing_dn', [pathItem([[-46, 34], [0, 12], [46, 34]], false), strokeItem(theme.accent, 4, 100)]),
    shapeGroup('stubs', [pathItem([[-130, 0], [-70, 0]], false), pathItem([[130, 0], [70, 0]], false), strokeItem(theme.accent, 2, 100)]),
    ...[-1, 1].flatMap((s) => [1, 2, 3].map((i) => shapeGroup(`tick_${s}_${i}`, [pathItem([[s * (70 + i * 20), -6], [s * (70 + i * 20), 6]], false), strokeItem(theme.accent, 2, Math.round((0.9 - i * 0.2) * 100))]))),
  ],
  duplex: (theme) => [
    shapeGroup('ring0', [ellipseItem({ size: [116, 116] }), strokeItem(theme.accent, 2, 100)]),
    shapeGroup('ring1', [ellipseItem({ size: [236, 236] }), strokeItem(theme.accent, 2, 100)]),
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2;
      return shapeGroup(`radial${i}`, [pathItem([[Math.cos(a) * 118, Math.sin(a) * 118], [Math.cos(a) * 134, Math.sin(a) * 134]], false), strokeItem(theme.accent, 2, 100)]);
    }),
    shapeGroup('cross', [
      pathItem([[-58, 0], [-14, 0]], false), pathItem([[58, 0], [14, 0]], false),
      pathItem([[0, -58], [0, -14]], false), pathItem([[0, 58], [0, 14]], false),
      strokeItem(theme.accent, 1.5, 100),
    ]),
  ],
  delta: (theme) => [
    shapeGroup('tri', [pathItem([[0, -44], [50, 34], [-50, 34]], true), strokeItem(theme.accent, 3.5, 100)]),
    shapeGroup('stubs', [
      pathItem([[-120, 0], [-68, 0]], false), pathItem([[120, 0], [68, 0]], false), pathItem([[0, 90], [0, 52]], false),
      strokeItem(theme.accent, 2, 100),
    ]),
  ],
  cross: (theme) => [
    shapeGroup('arms', [
      pathItem([[-150, 0], [-12, 0]], false), pathItem([[150, 0], [12, 0]], false),
      pathItem([[0, -150], [0, -12]], false), pathItem([[0, 150], [0, 12]], false),
      strokeItem(theme.accent, 2, 100),
    ]),
    ...[50, 100].flatMap((d) => [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy], i) =>
      shapeGroup(`serif_${d}_${i}`, [pathItem([[dx * d - dy * 7, dy * d - dx * 7], [dx * d + dy * 7, dy * d + dx * 7]], false), strokeItem(theme.accent, 2, 100)]))),
  ],
  dot: (theme) => [
    shapeGroup('faint_ring', [ellipseItem({ size: [60, 60] }), strokeItem(theme.accent, 1.5, 60)]),
    ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy], i) =>
      shapeGroup(`tick${i}`, [pathItem([[dx * 38, dy * 38], [dx * 52, dy * 52]], false), strokeItem(theme.accent, 2, 100)])),
  ],
  arcs: (theme) => [
    ...[[70, 0.35], [100, 0.6], [130, 0.85]].flatMap(([r, a0]) => [
      shapeGroup(`arc_up_${r}`, [{ ty: 'sh', nm: 'arc', ks: staticProp(arcPathShape(r, Math.PI + a0, Math.PI - 2 * a0)) }, strokeItem(theme.accent, 2, 100)]),
      shapeGroup(`arc_lo_${r}`, [{ ty: 'sh', nm: 'arc', ks: staticProp(arcPathShape(r, a0, Math.PI - 2 * a0)) }, strokeItem(theme.accent, 2, 55)]),
    ]),
    shapeGroup('stub', [pathItem([[0, 60], [0, 84]], false), strokeItem(theme.accent, 2, 100)]),
  ],
  brackets: (theme) => [
    ...[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([dx, dy], i) =>
      shapeGroup(`bk${i}`, [pathItem([[dx * 120, dy * 120 - dy * 44], [dx * 120, dy * 120], [dx * 120 - dx * 44, dy * 120]], false), strokeItem(theme.accent, 5, 100)])),
    shapeGroup('cross', [pathItem([[-26, 0], [26, 0]], false), pathItem([[0, -26], [0, 26]], false), strokeItem(theme.accent, 2, 100)]),
  ],
  starburst: (theme) => [
    ...Array.from({ length: 4 }, (_, i) => {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      return shapeGroup(`spoke${i}`, [pathItem([[Math.cos(a) * 34, Math.sin(a) * 34], [Math.cos(a) * 140, Math.sin(a) * 140]], false), strokeItem(theme.accent, 2.5, 100)]);
    }),
    ...[[1, 0], [-1, 0], [0, 1], [0, -1]].map(([dx, dy], i) =>
      shapeGroup(`tick${i}`, [pathItem([[dx * 20, dy * 20], [dx * 46, dy * 46]], false), strokeItem(theme.accent, 2, 60)])),
  ],
};

function reticleStaticKind(kind, cfg, tl, theme, phaseStart, phaseEnd) {
  const { t0, transform } = reticleTransform(tl, theme, phaseStart);
  const precompDur = phaseEnd - phaseStart;
  const ip = Math.max(0, t0);
  const dotR = kind === 'dot' || kind === 'starburst' ? 4 : 3;
  const shapes = STATIC_RETICLE_BUILDERS[kind](theme);
  return [
    shapeLayer({ name: `${kind}_shapes`, ip, op: precompDur, transform, shapes }),
    reticleStatic(`${kind}_dot`, ip, precompDur, transform, [dotShape(theme, dotR)]),
  ];
}

// ---- top-level reticle dispatcher (mirrors drawReticle's kind switch) ----
export function reticleLayers(cfg, tl, theme, phaseStart, phaseEnd, seed) {
  const kind = cfg.hud?.reticle || 'classic';
  if (kind === 'none') return [];
  let layers;
  if (kind === 'classic') layers = reticleClassic(cfg, tl, theme, phaseStart, phaseEnd, seed);
  else if (kind === 'sonar') layers = reticleSonar(cfg, tl, theme, phaseStart, phaseEnd);
  else if (kind === 'iris') layers = reticleIris(cfg, tl, theme, phaseStart, phaseEnd);
  else if (kind === 'hexsight') layers = reticleHexsight(cfg, tl, theme, phaseStart, phaseEnd);
  else if (STATIC_RETICLE_BUILDERS[kind]) layers = reticleStaticKind(kind, cfg, tl, theme, phaseStart, phaseEnd);
  else layers = [];
  // ready-pulse ring draws LAST (on top) in canvas — front-to-back array
  // order means "on top" is index 0, so unshift rather than push.
  layers.unshift(readyPulseRingLayer(tl, theme, phaseStart, phaseEnd));
  return layers;
}
