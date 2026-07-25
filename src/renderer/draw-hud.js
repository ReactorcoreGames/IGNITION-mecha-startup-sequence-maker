// Beat 3: the living HUD. Fixed chrome (nameplate, bottom status, emblem) +
// navigation instrument domains + reticle styles + the widget slot system.

import { W, H, lerp, seg, hash, easeOutExpo, easeOutCubic } from './draw-util.js';
import { introValue, versionText } from './config.js';
import { WIDGET_DRAW } from './draw-widgets.js';

// 2 tall slots left, 4 slots right filling the full column height
const SLOT_RECTS = [
  { x: 86, y: 220, w: 300, h: 300 },   // L1
  { x: 86, y: 560, w: 300, h: 300 },   // L2
  { x: 1525, y: 80, w: 300, h: 220 }, // R1
  { x: 1525, y: 305, w: 300, h: 220 }, // R2
  { x: 1525, y: 530, w: 300, h: 220 }, // R3
  { x: 1525, y: 755, w: 300, h: 220 }, // R4
];

export function drawBeat3(env) {
  const { ctx, cfg, tl, theme, t, assets } = env;
  const b = tl.b3;

  const driftX = Math.sin(t * 0.31) * 7;
  const driftY = Math.cos(t * 0.23) * 5;

  ctx.save();
  ctx.translate(driftX, driftY);
  ctx.strokeStyle = theme.accent;
  ctx.fillStyle = theme.accent;

  const inP = (delay, dur = 0.55) => easeOutExpo(seg(t, b.assemble + delay, dur));
  const wenv = { ...env, b, inP };

  // navigation instrument stack for the machine's operating domain
  drawNav(wenv, inP(0.0));

  // ---- name plate, top-left ----
  {
    const p = inP(0.25);
    if (p > 0) {
      ctx.save();
      ctx.translate(lerp(-260, 0, p), 0);
      ctx.globalAlpha = p;
      ctx.textAlign = 'left';
      const nm = (cfg.name || '').toUpperCase();
      ctx.font = `34px "${theme.displayFont}"`;
      ctx.fillStyle = theme.bright;
      ctx.fillText(nm, 92, 116);
      ctx.font = `17px "${env.mono}"`;
      ctx.fillStyle = theme.accent;
      ctx.fillText(introValue(cfg, 0).toUpperCase(), 92, 142);
      ctx.globalAlpha = p * 0.7;
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(90, 154); ctx.lineTo(430, 154); ctx.stroke();
      ctx.restore();
    }
  }

  // ---- widget slots ----
  const slots = cfg.hud?.slots || [];
  slots.forEach((wid, i) => {
    const fn = WIDGET_DRAW[wid];
    if (!fn || wid === 'none') return;
    const rect = SLOT_RECTS[i];
    if (!rect) return;
    const p = inP(0.45 + i * 0.13);
    if (p <= 0) return;
    ctx.save();
    const fromLeft = i < 2;
    ctx.translate(fromLeft ? lerp(-220, 0, p) : lerp(220, 0, p), 0);
    ctx.globalAlpha = p;
    fn(wenv, rect, p, i * 17 + 3);
    ctx.restore();
  });

  // reticle
  drawReticle(wenv, inP(0.85, 0.7), driftX, driftY);

  // ---- bottom status line ----
  {
    const p = inP(1.0);
    if (p > 0) {
      ctx.save();
      ctx.translate(0, lerp(90, 0, p));
      ctx.globalAlpha = p;
      ctx.textAlign = 'center';
      ctx.font = `26px "${env.mono}"`;
      ctx.fillStyle = theme.bright;
      ctx.fillText(`— ${(cfg.finale || 'ALL SYSTEMS NOMINAL').toUpperCase()} —`, W / 2, 1006);
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.globalAlpha = p * 0.6;
      for (const s of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(W / 2 + s * 330, 998);
        ctx.lineTo(W / 2 + s * 520, 998);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(W / 2 + s * 520, 990);
        ctx.lineTo(W / 2 + s * 520, 1006);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // ---- small emblem bottom-left ----
  {
    const p = inP(1.15);
    if (p > 0 && assets.emblem) {
      ctx.save();
      ctx.globalAlpha = p * 0.85;
      ctx.drawImage(assets.emblem, 92, H - 174, 84, 84);
      const ver = versionText(cfg);
      if (ver) {
        ctx.font = `15px "${env.mono}"`;
        ctx.textAlign = 'left';
        ctx.fillStyle = theme.accent;
        ctx.fillText(ver.toUpperCase(), 96, H - 74);
      }
      ctx.restore();
    }
  }

  ctx.restore();
}

// ---------------------------------------------------------------- navigation
// Each domain composes instruments: a top tape, optional vertical side tape,
// and optional center underlays drawn faintly beneath the reticle.
// cfg.hud.navSeed varies starting headings/values/phases between videos.

function navOffsets(cfg) {
  const ns = cfg.hud?.navSeed ?? 0;
  return {
    yaw: hash(ns + 1) * 360,
    depth: 60 + hash(ns + 2) * 420,
    alt: 300 + hash(ns + 3) * 9000,
    phase: hash(ns + 4) * Math.PI * 2,
    orbit: hash(ns + 5) * 360,
  };
}

function drawNav(env, p) {
  const kind = env.cfg.hud?.nav || 'ground';
  if (kind === 'none' || p <= 0) return;
  const o = navOffsets(env.cfg);

  if (kind === 'ground') {
    drawTape(env, p, 'compass', o);
  } else if (kind === 'sea') {
    drawTape(env, p, 'compass', o);
    drawVTape(env, p, 'DEPTH', 'M', o.depth + Math.sin(env.t * 0.19 + o.phase) * 9 + env.t * 0.8, true);
  } else if (kind === 'air') {
    drawTape(env, p, 'compass', o);
    drawVTape(env, p, 'ALT', 'M', o.alt + Math.sin(env.t * 0.22 + o.phase) * 40 + env.t * 2, false);
    drawHorizonLadder(env, p, o);
  } else if (kind === 'space') {
    drawTape(env, p, 'orbit', o);
    drawNavSphere(env, p, o);
    drawOrbitReadouts(env, p, o);
  }
}

function drawTape(env, p, kind, o) {
  const { ctx, theme, t, mono } = env;
  ctx.save();
  ctx.translate(0, lerp(-90, 0, p));
  ctx.globalAlpha = p;
  ctx.strokeStyle = theme.accent;
  ctx.fillStyle = theme.accent;
  ctx.font = `20px "${mono}"`;
  ctx.textAlign = 'center';

  let value, labelFn, unit = null, step = 5;
  if (kind === 'compass') {
    value = o.yaw + Math.sin(t * 0.3 + o.phase) * 12;
    labelFn = (v) => {
      const norm = ((Math.round(v) % 360) + 360) % 360;
      return { 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[norm] || String(norm);
    };
  } else { // orbit
    value = (o.orbit + t * 3.1) % 360;
    step = 10;
    unit = 'ORBITAL TRACK';
    labelFn = (v) => String(((Math.round(v) % 360) + 360) % 360) + '°';
  }

  const firstTick = Math.ceil((value - 42 * (step / 5)) / step) * step;
  for (let v = firstTick; v <= value + 42 * (step / 5); v += step) {
    const x = W / 2 + ((v - value) / step) * 55;
    if (x < 400 || x > W - 400) continue;
    const major = Math.round(v / step) % 3 === 0;
    ctx.globalAlpha = p * (major ? 0.95 : 0.45);
    ctx.beginPath();
    ctx.moveTo(x, 96);
    ctx.lineTo(x, major ? 110 : 104);
    ctx.lineWidth = major ? 2.5 : 1.5;
    ctx.stroke();
    if (major) ctx.fillText(labelFn(v), x, 88);
  }
  ctx.globalAlpha = p;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, 118); ctx.lineTo(W / 2, 126); ctx.lineTo(W / 2 + 8, 118);
  ctx.lineWidth = 2.5;
  ctx.stroke();
  if (unit) {
    ctx.font = `15px "${mono}"`;
    ctx.fillText(unit, W / 2, 146);
  }
  ctx.restore();
}

// vertical tape (altimeter / depth) beside the reticle area
function drawVTape(env, p, label, unit, value, downward) {
  const { ctx, theme, mono } = env;
  const x = 1330, y0 = 330, y1 = 810, yc = (y0 + y1) / 2;
  ctx.save();
  ctx.translate(lerp(120, 0, p), 0);
  ctx.globalAlpha = p;
  ctx.strokeStyle = theme.accent;
  ctx.fillStyle = theme.accent;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(x, y0);
  ctx.lineTo(x, y1);
  ctx.stroke();

  const pxPerUnit = 4.4;
  const step = 10;
  const range = (y1 - y0) / 2 / pxPerUnit;
  const first = Math.ceil((value - range) / step) * step;
  ctx.font = `16px "${mono}"`;
  ctx.textAlign = 'left';
  for (let v = first; v <= value + range; v += step) {
    const dy = (v - value) * pxPerUnit * (downward ? 1 : -1);
    const y = yc + dy;
    if (y < y0 + 8 || y > y1 - 8) continue;
    const major = Math.round(v / step) % 5 === 0;
    ctx.globalAlpha = p * (major ? 0.95 : 0.45);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (major ? 16 : 9), y);
    ctx.lineWidth = major ? 2.5 : 1.5;
    ctx.stroke();
    if (major) ctx.fillText(String(Math.round(v)), x + 22, y + 5);
  }

  ctx.globalAlpha = p;
  ctx.fillStyle = theme.bg;
  ctx.fillRect(x - 96, yc - 18, 88, 36);
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(x - 96, yc - 18, 88, 36);
  ctx.beginPath();
  ctx.moveTo(x - 8, yc - 6); ctx.lineTo(x, yc); ctx.lineTo(x - 8, yc + 6);
  ctx.stroke();
  ctx.fillStyle = theme.bright;
  ctx.font = `20px "${mono}"`;
  ctx.textAlign = 'right';
  ctx.fillText(String(Math.round(value)), x - 18, yc + 7);
  ctx.font = `13px "${mono}"`;
  ctx.fillStyle = theme.accent;
  ctx.textAlign = 'left';
  ctx.fillText(`${label} ${unit}`, x - 96, yc - 26);
  ctx.restore();
}

// aircraft pitch ladder + horizon, faint, behind the reticle
function drawHorizonLadder(env, p, o) {
  const { ctx, theme, t, mono } = env;
  const cx = W / 2, cy = 570;
  const roll = Math.sin(t * 0.13 + o.phase) * 0.07;   // radians
  const pitch = Math.sin(t * 0.21 + o.phase * 1.7) * 3; // degrees drift
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(roll);
  ctx.globalAlpha = p * 0.42;
  ctx.strokeStyle = theme.accent;
  ctx.fillStyle = theme.accent;
  ctx.font = `14px "${mono}"`;
  for (const deg of [-10, -5, 0, 5, 10]) {
    const y = (pitch - deg) * 9;
    if (Math.abs(y) > 240) continue;
    const wSeg = deg === 0 ? 250 : 150;
    const gap = deg === 0 ? 120 : 100;
    ctx.lineWidth = deg === 0 ? 2.5 : 1.5;
    ctx.setLineDash(deg < 0 ? [8, 7] : []);
    ctx.beginPath();
    ctx.moveTo(-gap - wSeg, y); ctx.lineTo(-gap, y);
    ctx.moveTo(gap, y); ctx.lineTo(gap + wSeg, y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (deg !== 0) {
      ctx.textAlign = 'left';
      ctx.fillText(String(Math.abs(deg)), gap + wSeg + 8, y + 5);
      ctx.textAlign = 'right';
      ctx.fillText(String(Math.abs(deg)), -gap - wSeg - 8, y + 5);
    }
  }
  ctx.restore();
}

// wireframe attitude sphere, faint, behind the reticle (deep space)
function drawNavSphere(env, p, o) {
  const { ctx, theme, t } = env;
  const cx = W / 2, cy = 570, r = 215;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.globalAlpha = p * 0.22;
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 4; i++) {
    const ph = t * 0.12 + o.phase + (i / 4) * Math.PI;
    const rx = Math.abs(Math.cos(ph)) * r;
    if (rx < 6) continue;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, r, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const f of [-0.55, 0, 0.55]) {
    const y = f * r;
    const rx = Math.sqrt(1 - f * f) * r;
    ctx.beginPath();
    ctx.ellipse(0, y, rx, rx * 0.16, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}

function drawOrbitReadouts(env, p, o) {
  const { ctx, theme, t, mono } = env;
  ctx.save();
  ctx.globalAlpha = p * 0.9;
  ctx.font = `16px "${mono}"`;
  ctx.textAlign = 'center';
  const apo = 300 + hash((env.cfg.hud?.navSeed ?? 0) + 8) * 900 + Math.sin(t * 0.11) * 2;
  const peri = apo * (0.55 + hash((env.cfg.hud?.navSeed ?? 0) + 9) * 0.3) + Math.sin(t * 0.13 + 1) * 2;
  const vel = 6.5 + hash((env.cfg.hud?.navSeed ?? 0) + 10) * 3 + Math.sin(t * 0.4) * 0.02;
  ctx.fillStyle = theme.accent;
  ctx.fillText(`APO ${apo.toFixed(0)} KM   ·   PERI ${peri.toFixed(0)} KM   ·   VEL ${vel.toFixed(2)} KM/S`, W / 2, 176);
  ctx.restore();
}

// ---------------------------------------------------------------- reticles

function drawReticle(env, p, driftX, driftY) {
  const { ctx, cfg, theme, t, chroma, b } = env;
  const kind = cfg.hud?.reticle || 'classic';
  if (kind === 'none' || p <= 0) return;

  ctx.save();
  ctx.translate(W / 2 - driftX * 1.8 + Math.sin(t * 0.41) * 12, 570 - driftY * 1.8 + Math.cos(t * 0.33) * 9);
  const breathe = 1 + 0.014 * Math.sin(t * 2.1);
  ctx.scale(breathe * lerp(1.6, 1, p), breathe * lerp(1.6, 1, p));
  ctx.globalAlpha = p * 0.95;
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2.5;

  const dot = (r = 3.5) => {
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fillStyle = theme.bright;
    ctx.fill();
  };

  if (kind === 'classic') {
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * Math.PI * 2 + t * 0.18 + 0.18;
      ctx.beginPath();
      ctx.arc(0, 0, 120, a0, a0 + Math.PI / 2 - 0.36);
      ctx.stroke();
    }
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-70, 0); ctx.lineTo(-22, 0);
    ctx.moveTo(70, 0); ctx.lineTo(22, 0);
    ctx.moveTo(0, -70); ctx.lineTo(0, -22);
    ctx.moveTo(0, 70); ctx.lineTo(0, 22);
    ctx.stroke();
    dot();
    const bk = 158;
    ctx.lineWidth = 3;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(dx * bk, dy * bk - dy * 26);
      ctx.lineTo(dx * bk, dy * bk);
      ctx.lineTo(dx * bk - dx * 26, dy * bk);
      ctx.stroke();
    }
  } else if (kind === 'sonar') {
    for (const r of [52, 96, 140]) {
      ctx.globalAlpha = p * 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    const ang = t * 1.5;
    for (let i = 0; i < 18; i++) {
      const a = ang - i * 0.05;
      ctx.globalAlpha = p * 0.5 * (1 - i / 18);
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(Math.cos(a) * 140, Math.sin(a) * 140);
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const ba = hash(i * 7 + 2) * Math.PI * 2;
      const br = 30 + hash(i * 13 + 5) * 100;
      const phase = ((ang - ba) / (Math.PI * 2)) % 1;
      const glow = phase >= 0 && phase < 0.5 ? 1 - phase * 2 : 0;
      if (glow > 0) {
        ctx.globalAlpha = p * glow;
        ctx.fillStyle = theme.bright;
        ctx.beginPath();
        ctx.arc(Math.cos(ba) * br, Math.sin(ba) * br, 5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = p * 0.9;
    dot(3);
  } else if (kind === 'chevron') {
    ctx.lineWidth = 4;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(-46, s * 34);
      ctx.lineTo(0, s * 12);
      ctx.lineTo(46, s * 34);
      ctx.stroke();
    }
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-130, 0); ctx.lineTo(-70, 0);
    ctx.moveTo(130, 0); ctx.lineTo(70, 0);
    ctx.stroke();
    for (const s of [-1, 1]) {
      for (let i = 1; i <= 3; i++) {
        ctx.globalAlpha = p * (0.9 - i * 0.2);
        ctx.beginPath();
        ctx.moveTo(s * (70 + i * 20), -6);
        ctx.lineTo(s * (70 + i * 20), 6);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = p;
    dot();
  } else if (kind === 'duplex') {
    for (const r of [58, 118]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.lineWidth = 2;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 118, Math.sin(a) * 118);
      ctx.lineTo(Math.cos(a) * 134, Math.sin(a) * 134);
      ctx.stroke();
    }
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-58, 0); ctx.lineTo(-14, 0);
    ctx.moveTo(58, 0); ctx.lineTo(14, 0);
    ctx.moveTo(0, -58); ctx.lineTo(0, -14);
    ctx.moveTo(0, 58); ctx.lineTo(0, 14);
    ctx.stroke();
    dot(3);
  } else if (kind === 'delta') {
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(50, 34);
    ctx.lineTo(-50, 34);
    ctx.closePath();
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-120, 0); ctx.lineTo(-68, 0);
    ctx.moveTo(120, 0); ctx.lineTo(68, 0);
    ctx.moveTo(0, 90); ctx.lineTo(0, 52);
    ctx.stroke();
    dot(3);
  } else if (kind === 'iris') {
    // aperture blades breathing open/closed
    const openP = 0.82 + 0.08 * Math.sin(t * 1.3);
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2 + t * 0.1;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 110, a0, a0 + (Math.PI / 4) * 0.72);
      ctx.stroke();
      const aMid = a0 + (Math.PI / 8) * 0.72;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(aMid) * 108, Math.sin(aMid) * 108);
      ctx.lineTo(Math.cos(aMid) * 108 * openP, Math.sin(aMid) * 108 * openP * 0.82);
      ctx.stroke();
    }
    dot(3);
  } else if (kind === 'cross') {
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-150, 0); ctx.lineTo(-12, 0);
    ctx.moveTo(150, 0); ctx.lineTo(12, 0);
    ctx.moveTo(0, -150); ctx.lineTo(0, -12);
    ctx.moveTo(0, 150); ctx.lineTo(0, 12);
    ctx.stroke();
    // serif ticks along the arms
    for (const d of [50, 100]) {
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        ctx.beginPath();
        ctx.moveTo(dx * d - dy * 7, dy * d - dx * 7);
        ctx.lineTo(dx * d + dy * 7, dy * d + dx * 7);
        ctx.stroke();
      }
    }
    dot(3);
  } else if (kind === 'dot') {
    ctx.globalAlpha = p * 0.6;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 0, 30, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = p;
    ctx.lineWidth = 2;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.beginPath();
      ctx.moveTo(dx * 38, dy * 38);
      ctx.lineTo(dx * 52, dy * 52);
      ctx.stroke();
    }
    dot(4);
  } else if (kind === 'arcs') {
    for (const [r, a0, a1] of [[70, 0.35, Math.PI - 0.35], [100, 0.6, Math.PI - 0.6], [130, 0.85, Math.PI - 0.85]]) {
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI + a0, Math.PI * 2 - a0); // upper arcs
      ctx.stroke();
      ctx.globalAlpha = p * 0.55;
      ctx.beginPath();
      ctx.arc(0, 0, r, a1 - (a1 - a0), Math.PI - a0); // faint lower
      ctx.stroke();
      ctx.globalAlpha = p * 0.95;
    }
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 60); ctx.lineTo(0, 84);
    ctx.stroke();
    dot(3);
  } else if (kind === 'brackets') {
    const bk = 120;
    ctx.lineWidth = 5;
    for (const [dx, dy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      ctx.beginPath();
      ctx.moveTo(dx * bk, dy * bk - dy * 44);
      ctx.lineTo(dx * bk, dy * bk);
      ctx.lineTo(dx * bk - dx * 44, dy * bk);
      ctx.stroke();
    }
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-26, 0); ctx.lineTo(26, 0);
    ctx.moveTo(0, -26); ctx.lineTo(0, 26);
    ctx.stroke();
    dot(3);
  } else if (kind === 'hexsight') {
    const hex = (r, rot) => {
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * Math.PI * 2 + rot;
        const x = Math.cos(a) * r, y = Math.sin(a) * r;
        i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.stroke();
    };
    ctx.lineWidth = 2.5;
    hex(112, t * 0.12);
    ctx.lineWidth = 1.8;
    hex(34, -t * 0.2 + Math.PI / 6);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + t * 0.12;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 112, Math.sin(a) * 112);
      ctx.lineTo(Math.cos(a) * 126, Math.sin(a) * 126);
      ctx.stroke();
    }
    dot(3);
  } else if (kind === 'starburst') {
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 34, Math.sin(a) * 34);
      ctx.lineTo(Math.cos(a) * 140, Math.sin(a) * 140);
      ctx.stroke();
    }
    ctx.lineWidth = 2;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      ctx.beginPath();
      ctx.moveTo(dx * 20, dy * 20);
      ctx.lineTo(dx * 46, dy * 46);
      ctx.globalAlpha = p * 0.6;
      ctx.stroke();
      ctx.globalAlpha = p * 0.95;
    }
    dot(4);
  }

  // ready pulse ring (all reticle kinds)
  const rp = seg(t, b.ready, 0.8);
  if (rp > 0 && rp < 1 && !chroma) {
    ctx.globalAlpha = (1 - rp) * 0.8;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 4 * (1 - rp);
    ctx.beginPath();
    ctx.arc(0, 0, 120 + 260 * easeOutCubic(rp), 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();
}
