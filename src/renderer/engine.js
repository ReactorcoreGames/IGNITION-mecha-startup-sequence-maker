// Timeline: turns a config into absolute timings for every animated element
// and a list of audio cues. Pure function of config — deterministic.

import { parseIntroLines } from './config.js';

export function buildTimeline(cfg) {
  const tl = {};

  // ---- Beat 1 · welcome -------------------------------------------------
  tl.b1 = {
    start: 0,
    powerOn: 0.12,       // CRT line flash
    frame: 0.55,         // tech frame begins drawing (1.3s draw)
    bootLog: 0.8,        // corner boot text starts
    emblem: 1.25,        // ring sweep + icon (1.8s)
    name: 2.45,          // big name letters (per-letter)
    rule: 3.1,           // underline expands
    info: 3.45,          // class / pilot / version columns (staggered 0.35)
    wipe: 6.1,           // beat 1 content wipes out
  };
  tl.b1.end = 6.55;

  // ---- Beat 2 · systems check ------------------------------------------
  const sysCount = Math.max(1, cfg.systems.length);
  const b2s = tl.b1.end;
  const header = b2s + 0.25;
  const firstLine = header + 0.95;
  const lineStagger = 0.62;      // time between line starts
  const statusDelay = 0.78;      // typing+dots before status slams

  tl.b2 = { start: b2s, header, lines: [] };
  for (let i = 0; i < sysCount; i++) {
    const t0 = firstLine + i * lineStagger;
    tl.b2.lines.push({ start: t0, status: t0 + statusDelay });
  }
  const lastStatus = tl.b2.lines[sysCount - 1].status;
  tl.b2.preFinale = lastStatus + 0.55;   // breath before the stamp
  tl.b2.finale = tl.b2.preFinale + 0.35; // big center stamp impact
  tl.b2.end = tl.b2.finale + 2.6;        // stamp holds, then wipes

  // ---- Beat 3 · HUD online ---------------------------------------------
  const b3s = tl.b2.end;
  tl.b3 = {
    start: b3s,
    assemble: b3s + 0.15,   // widgets fly in over ~1.6s (staggered)
    counters: b3s + 0.9,    // gauges count up
    ready: b3s + 2.6,       // "READY." blink + reticle pulse
  };
  tl.b3.end = b3s + 6.4;

  tl.duration = tl.b3.end;

  // ---- audio cues -------------------------------------------------------
  const cues = [];
  cues.push({ t: tl.b1.powerOn, kind: 'powerOn' });
  cues.push({ t: tl.b1.emblem, kind: 'emblemSweep' });
  cues.push({ t: tl.b1.name, kind: 'nameSlam' });
  parseIntroLines(cfg).forEach((row, i) => {
    cues.push({ t: tl.b1.info + i * 0.3, kind: 'introBeep', idx: i });
  });
  tl.b2.lines.forEach((L, i) => {
    cues.push({ t: L.status, kind: 'statusOk', idx: i });
  });
  cues.push({ t: tl.b2.finale, kind: 'finale' });
  cues.push({ t: tl.b3.assemble, kind: 'hudAssemble' });
  cues.push({ t: tl.b3.assemble, kind: 'hudNav' });
  cues.push({ t: tl.b3.assemble + 0.45, kind: 'hudLeft' });
  cues.push({ t: tl.b3.assemble + 0.71, kind: 'hudRight' });
  cues.push({ t: tl.b3.ready, kind: 'ready' });
  tl.cues = cues.sort((a, b) => a.t - b.t);

  return tl;
}

// which beat is active at time t (for scrub bar segments)
export function beatAt(tl, t) {
  if (t < tl.b1.end) return 0;
  if (t < tl.b2.end) return 1;
  return 2;
}

// ---------------------------------------------------------------------------
// Schedule: applies phase on/off toggles and per-phase speed (0.5–5.0×) on
// top of the canonical timeline. Rendering stays in canonical time; the
// preview/exporter/audio work in scaled ("video") time and convert.

export function buildSchedule(cfg) {
  const tl = buildTimeline(cfg);
  const ph = cfg.phases || {};
  const on = (k) => ph[k]?.on !== false;
  const speed = (k) => Math.min(5, Math.max(0.5, ph[k]?.speed || 1));

  const spans = [
    { key: 'p1', c0: 0, c1: tl.b1.end },
    { key: 'p2', c0: tl.b1.end, c1: tl.b2.end },
    { key: 'p3', c0: tl.b2.end, c1: tl.b3.end },
  ];

  const segs = [];
  let s = 0;
  for (const sp of spans) {
    if (!on(sp.key)) continue;
    const sp1 = speed(sp.key);
    const sdur = (sp.c1 - sp.c0) / sp1;
    segs.push({ key: sp.key, s0: s, s1: s + sdur, c0: sp.c0, c1: sp.c1, speed: sp1 });
    s += sdur;
  }
  // safety: never allow an empty schedule
  if (!segs.length) segs.push({ key: 'p2', s0: 0, s1: tl.b2.end - tl.b1.end, c0: tl.b1.end, c1: tl.b2.end, speed: 1 });

  const duration = segs[segs.length - 1].s1;

  const toCanonical = (t) => {
    for (const g of segs) {
      if (t < g.s1 || g === segs[segs.length - 1]) {
        return Math.min(g.c1 - 0.0001, g.c0 + Math.max(0, t - g.s0) * g.speed);
      }
    }
    return segs[0].c0;
  };
  const toScaled = (c) => {
    for (const g of segs) {
      if (c >= g.c0 - 1e-6 && c <= g.c1 + 1e-6) return g.s0 + (c - g.c0) / g.speed;
    }
    return null;
  };

  // scaled cue list (cues inside disabled phases vanish)
  const cues = [];
  for (const cue of tl.cues) {
    const t = toScaled(cue.t);
    if (t !== null) cues.push({ ...cue, t });
  }

  // per-phase scaled durations for the scrub bar (0 = hidden)
  const phaseDur = { p1: 0, p2: 0, p3: 0 };
  for (const g of segs) phaseDur[g.key] = g.s1 - g.s0;

  return { tl, segs, duration, toCanonical, toScaled, cues, phaseDur };
}
