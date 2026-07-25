// Bodymovin/Lottie JSON serialization primitives. This module knows nothing
// about IGNITION's specific widgets/beats — it's the generic "write valid
// Lottie layer/shape/keyframe JSON" layer, analogous to how
// export-html-template.js is the HTML export's serializer. lottie-widgets.js
// is the description layer that calls into this using the real timing math.
//
// Lottie conventions this module encodes:
// - keyframe times ("t") are in FRAME units at the composition's own frame
//   rate, not seconds — callers pass seconds, this module converts.
// - colors are [r,g,b,a] with each channel 0-1, not 0-255/hex.
// - a property that never changes is still a plain static value (no "k"
//   array of keyframes) — Lottie allows both shapes for "k".
// - easing ("i"/"o" bezier handles) is normalized 0-1 in both time and value
//   fraction between two adjacent keyframes, matching AE's own graph editor.

import { hexRgb } from './config.js';

export const LOTTIE_SAMPLE_FPS = 24;

export function toFrame(seconds) {
  return seconds * LOTTIE_SAMPLE_FPS;
}

export function colorArr(hex) {
  const [r, g, b] = hexRgb(hex);
  return [r / 255, g / 255, b / 255, 1];
}

// ---------------------------------------------------------------- easing
// Bodymovin keyframe easing is expressed as bezier handles on the OUTGOING
// keyframe ("o": exit tangent) and the INCOMING keyframe ("i": entry
// tangent) of the segment between them, each {x, y} in 0-1 fractional space.
// These four map draw-util.js's named eases onto that convention as a single
// two-keyframe segment (linear time in, eased value out).
const LINEAR = { o: { x: 0.167, y: 0.167 }, i: { x: 0.833, y: 0.833 } };
const EASE_OUT_CUBIC = { o: { x: 0.215, y: 0.61 }, i: { x: 0.355, y: 1 } };
const EASE_OUT_EXPO = { o: { x: 0.19, y: 1 }, i: { x: 0.22, y: 1 } };
const EASE_IN_CUBIC = { o: { x: 0.55, y: 0.055 }, i: { x: 0.675, y: 0.19 } };
// easeOutBack overshoots past 1 before settling — modeled as a 3-keyframe
// track (see closedFormKf) rather than a single 2-point bezier, since a
// cubic-bezier segment can't reproduce an overshoot-then-settle on its own.
const EASE_OUT_BACK_RISE = { o: { x: 0.17, y: 0.67 }, i: { x: 0.1, y: 1 } };
const EASE_OUT_BACK_SETTLE = { o: { x: 0.35, y: 0 }, i: { x: 0.65, y: 1 } };

export const EASE = {
  linear: LINEAR,
  easeOutCubic: EASE_OUT_CUBIC,
  easeOutExpo: EASE_OUT_EXPO,
  easeInCubic: EASE_IN_CUBIC,
};

// ---------------------------------------------------------------- keyframes
// A Lottie animated property value is {a:1, k:[...keyframe objects]}.
// Each keyframe object is {t: frame, s: [value], o, i} where o/i (omitted on
// the last keyframe) are the outgoing/incoming bezier handles described
// above. Multi-component values (position, color) use arrays; scalar values
// (opacity 0-100, rotation degrees) use single-element arrays too, per spec.

function kfObj(tFrame, value, ease) {
  const o = { t: tFrame, s: Array.isArray(value) ? value : [value] };
  if (ease) { o.o = ease.o; o.i = ease.i; }
  return o;
}

// Wraps a list of {t (seconds), value, ease} points into a Lottie animated
// property. A single point collapses to a static (non-animated) value.
export function animatedProp(points) {
  if (points.length === 0) return { a: 0, k: 0 };
  if (points.length === 1) return { a: 0, k: points[0].value };
  const k = points.map((p, i) =>
    i < points.length - 1 ? kfObj(toFrame(p.t), p.value, p.ease || LINEAR) : kfObj(toFrame(p.t), p.value)
  );
  return { a: 1, k };
}

export function staticProp(value) {
  return { a: 0, k: value };
}

// ---- strategy 1: closed-form, 2-4 explicit keyframes from a named ease ----
// For a single seg(t, t0, dur) + easeXxx(...) call with no jitter mixed in.
// from/to are already-resolved output values (post-lerp), not raw 0-1 eased
// fractions, so callers do their own lerp(from, to, ...) math up front and
// just hand this the two endpoints.
export function closedFormKf(t0, dur, from, to, easeName) {
  if (easeName === 'easeOutBack') {
    // 3-keyframe overshoot-then-settle: 0 -> ~1.15x -> 1x (values scaled
    // relative to the from/to span so this works for any property, not just
    // the literal 1.9->1 scale case in draw.js).
    const overshoot = Array.isArray(to)
      ? to.map((v, i) => v + (v - from[i]) * 0.15)
      : to + (to - from) * 0.15;
    return animatedProp([
      { t: t0, value: from, ease: EASE_OUT_BACK_RISE },
      { t: t0 + dur * 0.7, value: overshoot, ease: EASE_OUT_BACK_SETTLE },
      { t: t0 + dur, value: to },
    ]);
  }
  const ease = EASE[easeName] || LINEAR;
  return animatedProp([
    { t: t0, value: from, ease },
    { t: t0 + dur, value: to },
  ]);
}

// ---- strategy 2: collapsed linear/sinusoidal motion over a window ----
// Pure-linear motion (value = from + rate*(t-t0)) collapses to 2 keyframes.
// Sinusoidal motion (value = center + amp*sin(freq*t+phase)) collapses to
// one keyframe per extrema/zero-crossing per cycle (~4 per cycle), not one
// per output frame.
export function collapsedLinearKf(t0, t1, valueAt) {
  return animatedProp([
    { t: t0, value: valueAt(t0), ease: LINEAR },
    { t: t1, value: valueAt(t1) },
  ]);
}

export function collapsedSineKf(t0, t1, freq, phase, valueAt) {
  // quarter-period landmarks: 0, pi/2, pi, 3pi/2 offsets from the phase's
  // own zero, clipped to [t0, t1]. valueAt(t) gives the actual output value
  // (already center/amp/lerp-resolved) at time t so this stays generic.
  const period = (Math.PI * 2) / freq;
  const quarter = period / 4;
  // time of the first landmark at/after t0: solve freq*t + phase = k*(pi/2)
  const firstK = Math.ceil((freq * t0 + phase) / (Math.PI / 2));
  const points = [];
  for (let k = firstK; ; k++) {
    const t = ((k * Math.PI) / 2 - phase) / freq;
    if (t > t1) break;
    if (t >= t0) points.push({ t, value: valueAt(t), ease: LINEAR });
  }
  if (!points.length || points[0].t > t0) points.unshift({ t: t0, value: valueAt(t0), ease: LINEAR });
  if (points[points.length - 1].t < t1) points.push({ t: t1, value: valueAt(t1), ease: LINEAR });
  delete points[points.length - 1].ease;
  return animatedProp(points);
}

// ---- strategy 3: dense per-sample, restricted to a short event window ----
// For genuinely irregular hash()-driven behavior (flicker stutter, blip
// fire/fade) with no closed form. Samples every frame within [t0, t1) only,
// then holds at holdValue forever after (not continued dense sampling for
// the rest of the precomp).
//
// holdValue is a caller-supplied explicit value, NOT re-derived by calling
// valueAt(t1) — the whole point of a "dense window" is that valueAt's
// behavior right at/after its own boundary is exactly the irregular part
// being sampled (e.g. flickerIn's hash-driven stutter), so re-querying it
// at t1 can land back on an "off" sample instead of the function's true
// settled value. Callers know what the settled value actually is (e.g.
// flickerIn always settles at 1) — pass that directly.
export function denseWindowKf(t0, t1, precompEnd, valueAt, holdValue) {
  const points = [];
  const n = Math.max(1, Math.round((t1 - t0) * LOTTIE_SAMPLE_FPS));
  for (let i = 0; i < n; i++) {
    const t = t0 + (t1 - t0) * (i / n);
    points.push({ t, value: valueAt(t), ease: LINEAR });
  }
  points.push({ t: t1, value: holdValue, ease: LINEAR });
  if (precompEnd > t1) points.push({ t: precompEnd, value: holdValue, ease: LINEAR });
  delete points[points.length - 1].ease;
  return animatedProp(points);
}

// ---------------------------------------------------------------- layers
// Bodymovin layer types used here: 4 = shape layer, 5 = text layer,
// 0 = precomp reference layer. `ip`/`op` (in/out point, frames) bound when
// the layer is visible; `st` (start time) shifts its local clock.

let _layerId = 1;
function nextId() { return _layerId++; }
export function resetLayerIds() { _layerId = 1; }

export function transformDefault() {
  return {
    o: staticProp(100),
    r: staticProp(0),
    p: staticProp([0, 0, 0]),
    a: staticProp([0, 0, 0]),
    s: staticProp([100, 100, 100]),
  };
}

export function shapeLayer({ name, shapes, transform, ip = 0, op = Infinity, st = 0 }) {
  return {
    ddd: 0, ty: 4, ind: nextId(), nm: name,
    sr: 1, ks: transform || transformDefault(),
    ip: toFrame(ip), op: op === Infinity ? op : toFrame(op), st: toFrame(st),
    shapes,
  };
}

export function textLayer({ name, textProp, transform, ip = 0, op = Infinity, st = 0, fontFamily, fontSize, fillColor, justify = 0 }) {
  return {
    ddd: 0, ty: 5, ind: nextId(), nm: name,
    sr: 1, ks: transform || transformDefault(),
    ip: toFrame(ip), op: op === Infinity ? op : toFrame(op), st: toFrame(st),
    t: {
      d: textProp,
      p: {},
      m: { g: 1, a: staticProp([0, 0]) },
      a: [],
    },
    _fontFamily: fontFamily, _fontSize: fontSize, _fillColor: fillColor, _justify: justify, // consumed by textDocument() below
  };
}

// Builds the Lottie "text document" value used inside a text layer's keyframes.
// `f` (font name) must match a top-level fonts.list[].fName entry exactly
// (see fontEntry/fontsDoc below) — lottie-web's font manager hangs
// indefinitely if a text layer references a font name with no matching
// top-level declaration, rather than erroring cleanly.
export function textDocument(str, { fontFamily, fontSize, fillColor, justify = 0 }) {
  return {
    t: str, f: fontFamily, s: fontSize, fc: colorArr(fillColor).slice(0, 3),
    j: justify, tr: 0, lh: fontSize * 1.2,
  };
}

// A text layer's `t.d` property uses a DIFFERENT keyframe shape than every
// other animated property in the format: {k: [{s: textDocument, t: frame},
// ...]} with NO top-level `a` flag and no easing handles — text documents
// hold instantaneously (no interpolation between two different strings),
// so each entry is just "this string, starting at this frame." Using
// animatedProp()'s {a:1, k:[{t,s,o,i}]} shape here (this module's other
// keyframe shape) silently hangs lottie-web's DOMLoaded instead of erroring.
export function textAnimatedProp(points) {
  return { k: points.map((p) => ({ s: p.value, t: toFrame(p.t) })) };
}

// Character-transition-bounded typewriter text track: one textDocument
// keyframe per typeCount() step change (not one per output frame), plus a
// final hold keyframe once the full string is revealed. `cps` matches the
// same typeCount() call site in draw.js so revealed-character-count lines up
// exactly with the live preview. `docAt(shownStr)` builds the textDocument
// (with or without the trailing cursor glyph) for a given revealed substring.
export function typewriterTextKf(text, t0, cps, precompEnd, docAt) {
  const full = text.length;
  const points = [];
  for (let count = 0; count <= full; count++) {
    const tAt = t0 + count / cps; // first instant typeCount() reaches this count
    const shown = text.slice(0, count);
    points.push({ t: tAt, value: docAt(shown, count < full) });
  }
  const doneT = t0 + full / cps;
  if (precompEnd > doneT) points.push({ t: precompEnd, value: docAt(text, false) });
  return textAnimatedProp(points);
}

// One entry in the top-level `fonts.list` array. `fName` must match every
// textDocument()'s `f` that uses this font; `fFamily` is the actual CSS
// font-family lottie-web hands to the browser to render with (same family
// id IGNITION already registers via FontFace, e.g. "Nulshock").
// origin:0/fOrigin:'n' tells lottie-web's font manager this is already a
// loaded/normal font needing no load-detection polling — without it,
// lottie-web polls offsetWidth waiting for a web-font swap that (since
// IGNITION always pre-registers the font via FontFace before building the
// Lottie doc) never happens, hanging DOMLoaded forever.
export function fontEntry(fontFamily) {
  return { fName: fontFamily, fFamily: fontFamily, fStyle: 'Regular', fWeight: 'Regular', ascent: 75, fOrigin: 'n', origin: 0 };
}

// Top-level `fonts` object. Required whenever ANY text layer is present —
// lottie-web's fontManager has no clean "no fonts declared" fallback path.
export function fontsDoc(fontFamilies) {
  const unique = [...new Set(fontFamilies)];
  return { list: unique.map(fontEntry) };
}

// wraps a plain rect/ellipse/path/stroke/fill list into the "it" (items)
// array of one shape-layer group, with its own transform.
export function shapeGroup(name, items, transform) {
  return { ty: 'gr', nm: name, it: [...items, { ty: 'tr', ...(transform || transformDefault()) }] };
}

export function rectItem({ size, position = [0, 0], roundness = 0 }) {
  return { ty: 'rc', nm: 'rect', p: staticProp(position), s: staticProp(size), r: staticProp(roundness) };
}

export function ellipseItem({ size, position = [0, 0] }) {
  return { ty: 'el', nm: 'ellipse', p: staticProp(position), s: staticProp(size) };
}

// path in Lottie's own vertex/tangent form: closed polyline/curve with no
// bezier handles (straight segments) unless inTangents/outTangents given.
export function pathItem(vertices, closed = false) {
  const zeros = vertices.map(() => [0, 0]);
  return {
    ty: 'sh', nm: 'path',
    ks: staticProp({ i: zeros, o: zeros, v: vertices, c: closed }),
  };
}

export function fillItem(color, opacity = 100) {
  return { ty: 'fl', nm: 'fill', c: staticProp(colorArr(color).slice(0, 3)), o: staticProp(opacity) };
}

export function strokeItem(color, width, opacity = 100) {
  return { ty: 'st', nm: 'stroke', c: staticProp(colorArr(color).slice(0, 3)), o: staticProp(opacity), w: staticProp(width) };
}

// trim-path: s/e are 0-100 percent-along-path, animatable. Used for the
// tech-frame corner "growing outward" reveal — a correct use of trim-path,
// unlike the boot-log typewriter (discrete char count, no path concept).
export function trimItem(startProp, endProp) {
  return { ty: 'tm', nm: 'trim', s: startProp, e: endProp, o: staticProp(0), m: 1 };
}

// ---------------------------------------------------------------- precomps

export function precompAsset(id, name, layers, durationSec) {
  return { id, nm: name, fr: LOTTIE_SAMPLE_FPS, layers, w: 1920, h: 1080, _durationSec: durationSec };
}

// Lottie image asset entry ("u"=path prefix, "p"=filename, both relative to
// the JSON — Bodymovin resolves u+p as one path). No base64 inlining here,
// consistent with the HTML export's "swappable files over one opaque blob"
// bundling choice.
export function imageAsset(id, name, width, height) {
  return { id, w: width, h: height, u: 'images/', p: name, e: 0 };
}

// Bodymovin image-reference layer (ty:2) — a static picture, no shape/text
// content of its own; transform still applies (used for the emblem).
export function imageLayer({ name, refId, transform, ip = 0, op = Infinity, st = 0 }) {
  return {
    ddd: 0, ty: 2, ind: nextId(), nm: name, refId,
    sr: 1, ks: transform || transformDefault(),
    ip: toFrame(ip), op: op === Infinity ? op : toFrame(op), st: toFrame(st),
  };
}

export function precompLayer({ name, refId, ip = 0, op, st = 0, durationSec }) {
  return {
    ddd: 0, ty: 0, ind: nextId(), nm: name, refId,
    sr: 1, ks: transformDefault(),
    ip: toFrame(ip), op: toFrame(op ?? durationSec), st: toFrame(st),
    w: 1920, h: 1080,
  };
}

// ---------------------------------------------------------------- document

export function bodymovinDoc({ name, durationSec, assets, layers, markers, fonts }) {
  resetLayerIds();
  const doc = {
    v: '5.9.0', fr: LOTTIE_SAMPLE_FPS, ip: 0, op: toFrame(durationSec),
    w: 1920, h: 1080, nm: name, ddd: 0,
    assets, layers, markers: markers || [],
  };
  if (fonts) doc.fonts = fonts;
  return doc;
}

export function marker(name, tSeconds) {
  return { cm: name, tm: toFrame(tSeconds), dr: 0 };
}
