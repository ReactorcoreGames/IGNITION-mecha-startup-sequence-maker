// The sequence renderer entry. Pure: renderFrame(ctx, cfg, tl, assets, t)
// draws the exact frame for CANONICAL time t into a 1920x1080 design space.
// Phase speed/toggles are handled by the schedule layer before t gets here.
//
// Module map: draw-util.js (math/text helpers) · draw-widgets.js (HUD widget
// catalog) · draw-hud.js (beat 3, nav domains, reticles) · this file (beats
// 1-2, tech frame, overlays, entry point).

import { makeTheme, BACKGROUNDS, DEFAULT_BOOT_LOG, parseIntroLines, versionText } from './config.js';
import {
  W, H, seg, lerp, hash, flickerIn, typeCount, fitFont,
  easeOutExpo, easeOutCubic, easeInCubic, easeOutBack,
} from './draw-util.js';
import { drawBeat3 } from './draw-hud.js';

export { W, H };

// finale stamp styling per intensity setting
const STAMPS = {
  subtle: { shake: 0, flash: 0, rings: 0, popFrom: 1.25, veil: 0.35, dim: 0.3 },
  standard: { shake: 16, flash: 0.55, rings: 2, popFrom: 2.6, veil: 0.5, dim: 0.22 },
  heavy: { shake: 28, flash: 0.75, rings: 3, popFrom: 3.3, veil: 0.6, dim: 0.16 },
};
const stampStyle = (cfg) => STAMPS[cfg.stamp] || STAMPS.standard;

// ---------------------------------------------------------------- main entry

export function renderFrame(ctx, cfg, tl, assets, t) {
  const theme = makeTheme(cfg);
  // Alpha export reuses every existing chroma-key suppression (vignette,
  // glow, flashes, grid, ready-pulse ring — all already gated on `chroma`
  // being truthy, since a flat key color can't composite those cleanly
  // either) instead of threading a second flag through every draw call.
  // It only differs from a real chroma color at the fill step below.
  const alpha = !!cfg.export?.alpha;
  const chroma = alpha ? 'transparent' : (BACKGROUNDS[cfg.background]?.chroma || null);
  const mono = theme.monoFont;
  const env = { ctx, cfg, tl, theme, chroma, assets, t, mono };

  ctx.save();
  ctx.textBaseline = 'alphabetic';
  ctx.lineCap = 'butt';

  if (alpha) {
    // Leave transparent — the exporter reuses one canvas across frames, so
    // this clear (not just "no fill") stops prior frames' pixels bleeding
    // through wherever this frame doesn't repaint.
    ctx.clearRect(0, 0, W, H);
  } else if (chroma) {
    ctx.fillStyle = chroma;
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, W, H);
    const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.2, W / 2, H / 2, H * 0.95);
    if (theme.light) {
      g.addColorStop(0, 'rgba(255,255,255,0.5)');
      g.addColorStop(1, 'rgba(0,0,0,0.07)');
    } else {
      g.addColorStop(0, 'rgba(255,255,255,0.03)');
      g.addColorStop(1, 'rgba(0,0,0,0.35)');
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  const shakeT = t - tl.b2.finale;
  if (shakeT >= 0 && shakeT < 0.55 && stampStyle(cfg).shake > 0) {
    const amp = stampStyle(cfg).shake * Math.pow(1 - shakeT / 0.55, 2);
    ctx.translate(
      (hash(Math.floor(t * 90)) - 0.5) * 2 * amp,
      (hash(Math.floor(t * 90) + 57) - 0.5) * 2 * amp
    );
  }

  if (t < tl.b1.end) drawBeat1(env);
  else if (t < tl.b2.end) drawBeat2(env);
  else drawBeat3(env);

  drawTechFrame(env);

  ctx.restore();

  if (!chroma) drawOverlays(env);

  if (!chroma) {
    const f1 = t - tl.b2.finale;
    const flashAmp = stampStyle(cfg).flash;
    if (f1 >= 0 && f1 < 0.14 && flashAmp > 0) {
      const flash = theme.light ? theme.accent : '#ffffff';
      ctx.save();
      ctx.globalAlpha = flashAmp * (1 - f1 / 0.14);
      ctx.fillStyle = flash;
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (t < tl.b1.powerOn) {
      ctx.fillStyle = theme.light ? theme.bg : '#000';
      ctx.fillRect(0, 0, W, H);
    }
  }
}

// ---------------------------------------------------------------- tech frame

function drawTechFrame(env) {
  const { ctx, tl, theme, t } = env;
  const p = easeOutCubic(seg(t, tl.b1.frame, 1.3));
  if (p <= 0) return;

  const m = 42;
  const L = 240 * p;
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.globalAlpha = 0.85;
  ctx.lineWidth = 3;

  const corners = [
    [m, m, 1, 1], [W - m, m, -1, 1], [m, H - m, 1, -1], [W - m, H - m, -1, -1],
  ];
  for (const [x, y, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(x + L * dx, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + L * dy);
    ctx.stroke();
    ctx.globalAlpha = 0.4;
    ctx.beginPath();
    ctx.moveTo(x + 14 * dx + L * 0.55 * dx, y + 14 * dy);
    ctx.lineTo(x + 14 * dx, y + 14 * dy);
    ctx.lineTo(x + 14 * dx, y + 14 * dy + L * 0.55 * dy);
    ctx.stroke();
    ctx.globalAlpha = 0.85;
  }

  ctx.globalAlpha = 0.5 * p;
  ctx.lineWidth = 2;
  const tickSpread = 160 * p;
  for (let i = -4; i <= 4; i++) {
    const big = i % 2 === 0;
    const off = i * (tickSpread / 4);
    ctx.beginPath();
    ctx.moveTo(W / 2 + off, m);
    ctx.lineTo(W / 2 + off, m + (big ? 14 : 8));
    ctx.moveTo(W / 2 + off, H - m - (big ? 14 : 8));
    ctx.lineTo(W / 2 + off, H - m);
    ctx.stroke();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- overlays

function drawOverlays(env) {
  const { ctx, t, theme } = env;
  ctx.save();
  ctx.globalAlpha = theme.light ? 0.03 : 0.045;
  ctx.fillStyle = '#000';
  for (let y = (Math.floor(t * 30) % 3); y < H; y += 3) ctx.fillRect(0, y, W, 1);
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.45, W / 2, H / 2, H * 1.05);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, theme.light ? 'rgba(0,0,0,0.12)' : 'rgba(0,0,0,0.4)');
  ctx.globalAlpha = 1;
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  ctx.restore();
}

// ---------------------------------------------------------------- beat 1

function drawBeat1(env) {
  const { ctx, cfg, tl, theme, t, chroma, mono } = env;
  const b = tl.b1;

  const pOn = seg(t, b.powerOn, 0.42);
  if (pOn < 1 && pOn > 0 && pOn < 0.35 && !chroma) {
    ctx.save();
    ctx.fillStyle = theme.light ? theme.accent : theme.bright;
    ctx.globalAlpha = 0.9 * (1 - pOn / 0.35);
    ctx.fillRect(0, H / 2 - 2, W, 4);
    ctx.restore();
  }

  const wipeP = seg(t, b.wipe, 0.4);
  ctx.save();
  if (wipeP > 0) ctx.globalAlpha = 1 - easeInCubic(wipeP);

  // faint blueprint grid
  const gridA = 0.9 * seg(t, b.frame, 1.6);
  if (gridA > 0 && !chroma) {
    ctx.save();
    ctx.globalAlpha *= gridA;
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x <= W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (let y = 0; y <= H; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
    ctx.restore();
  }

  drawBootLog(env, b.bootLog);

  // charging bar, top-right
  const chg = seg(t, b.bootLog, 2.2);
  if (chg > 0) {
    ctx.save();
    ctx.globalAlpha *= flickerIn(t, b.bootLog, 3);
    ctx.font = `17px "${mono}"`;
    ctx.fillStyle = theme.accent;
    ctx.textAlign = 'right';
    const pct = Math.floor(easeOutCubic(chg) * 100);
    const lbl = (cfg.chargeLabel || 'PWR CELL CHARGE').toUpperCase();
    ctx.fillText(`${lbl} ${String(pct).padStart(3, ' ')}%`, W - 90, 106);
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha *= 0.9;
    ctx.strokeRect(W - 330, 120, 240, 12);
    ctx.fillRect(W - 327, 123, 234 * easeOutCubic(chg), 6);
    ctx.restore();
  }

  drawEmblem(env, W / 2, 360, 165, b.emblem);

  // NAME
  const name = (cfg.name || 'UNNAMED').toUpperCase();
  const nameT = b.name;
  if (t >= nameT) {
    ctx.save();
    const fam = theme.displayFont;
    const px = fitFont(ctx, name, fam, 150, W * 0.78);
    ctx.font = `${px}px "${fam}"`;
    ctx.textAlign = 'left';
    const total = ctx.measureText(name).width;
    let x = W / 2 - total / 2;
    const yBase = 660;
    const perLetter = 0.05;
    for (let i = 0; i < name.length; i++) {
      const lt = nameT + i * perLetter;
      const a = flickerIn(t, lt, i + 11);
      if (a > 0) {
        ctx.globalAlpha = a * (wipeP > 0 ? 1 - easeInCubic(wipeP) : 1);
        const pop = 1 + 0.25 * (1 - easeOutCubic(seg(t, lt, 0.16)));
        ctx.save();
        const wCh = ctx.measureText(name[i]).width;
        ctx.translate(x + wCh / 2, yBase);
        ctx.scale(pop, pop);
        const split = 1 - seg(t, lt, 0.14);
        if (split > 0.05 && !chroma) {
          ctx.globalAlpha *= 0.55;
          ctx.fillStyle = '#ff2a4a';
          ctx.fillText(name[i], -wCh / 2 - 4 * split, 0);
          ctx.fillStyle = '#2ad0ff';
          ctx.fillText(name[i], -wCh / 2 + 4 * split, 0);
          ctx.globalAlpha /= 0.55;
        }
        ctx.fillStyle = theme.bright;
        ctx.shadowColor = theme.accent;
        ctx.shadowBlur = chroma ? 0 : 26;
        ctx.fillText(name[i], -wCh / 2, 0);
        ctx.restore();
      }
      ctx.font = `${px}px "${fam}"`;
      x += ctx.measureText(name[i]).width;
    }
    ctx.restore();
  }

  // underline rule
  const ruleP = easeOutExpo(seg(t, b.rule, 0.5));
  if (ruleP > 0) {
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 3;
    ctx.globalAlpha *= 0.95;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 420 * ruleP, 706);
    ctx.lineTo(W / 2 + 420 * ruleP, 706);
    ctx.stroke();
    ctx.fillStyle = theme.accent;
    ctx.fillRect(W / 2 - 420 * ruleP - 8, 700, 6, 12);
    ctx.fillRect(W / 2 + 420 * ruleP + 2, 700, 6, 12);
    ctx.restore();
  }

  // free-form intro rows: "LABEL: value" makes a chip, plain lines center
  const rows = parseIntroLines(cfg);
  const rowH = Math.min(58, 232 / Math.max(1, rows.length));
  const valPx0 = Math.min(30, rowH * 0.56);
  rows.forEach((row, i) => {
    const ct = b.info + i * 0.3;
    const a = flickerIn(t, ct, 40 + i);
    if (a <= 0) return;
    const y = 780 + i * rowH;
    ctx.save();
    ctx.globalAlpha = a * (wipeP > 0 ? 1 - easeInCubic(wipeP) : 1);
    const value = row.value.toUpperCase();
    const label = row.label ? row.label.toUpperCase() : null;
    const vpx = fitFont(ctx, value, mono, valPx0, 900);
    ctx.font = `${vpx}px "${mono}"`;
    const vw = ctx.measureText(value).width;
    let chipW = 0;
    const chipPx = Math.max(13, vpx * 0.62);
    if (label) {
      ctx.font = `${chipPx}px "${mono}"`;
      chipW = ctx.measureText(label).width + 24 + 14;
    }
    const total = chipW + vw;
    let x = W / 2 - total / 2;
    if (label) {
      ctx.font = `${chipPx}px "${mono}"`;
      ctx.strokeStyle = theme.accent;
      ctx.fillStyle = theme.accent;
      ctx.lineWidth = 1.5;
      const ch = chipPx + 14;
      const boxTop = y - ch + 4;
      ctx.strokeRect(x, boxTop, chipW - 14, ch);
      ctx.textAlign = 'center';
      // baseline centered inside the box (cap height ≈ 0.72em)
      ctx.fillText(label, x + (chipW - 14) / 2, boxTop + ch / 2 + chipPx * 0.36);
      x += chipW;
    }
    const shown = value.slice(0, typeCount(value, t, ct + 0.1, 30));
    ctx.font = `${vpx}px "${mono}"`;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.bright;
    ctx.fillText(shown + (shown.length < value.length ? '▮' : ''), x, y);
    ctx.restore();
  });

  ctx.restore();
}

function drawBootLog(env, t0) {
  const { ctx, cfg, theme, t, mono } = env;
  const ver = versionText(cfg);
  const lines = (cfg.bootLog || DEFAULT_BOOT_LOG)
    .split('\n')
    .slice(0, 6)
    .map((l) => l.replace('{VER}', ver ? ver.toUpperCase() : 'CORE').toUpperCase());
  ctx.save();
  ctx.font = `17px "${mono}"`;
  ctx.textAlign = 'left';
  ctx.fillStyle = theme.accent;
  lines.forEach((line, i) => {
    const lt = t0 + i * 0.28;
    if (t < lt) return;
    const shown = line.slice(0, typeCount(line, t, lt, 60));
    ctx.globalAlpha = 0.75 * flickerIn(t, lt, 70 + i);
    ctx.fillText(shown, 90, 96 + i * 26);
  });
  ctx.restore();
}

function drawEmblem(env, cx, cy, r, t0) {
  const { ctx, theme, t, assets, chroma } = env;
  const p = seg(t, t0, 1.7);
  if (p <= 0) return;
  ctx.save();
  ctx.translate(cx, cy);

  const arcP = easeOutCubic(seg(t, t0, 1.1));
  const spin = (1 - arcP) * 3.2;
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 4;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.arc(0, 0, r, spin, spin + Math.PI * 2 * arcP);
  ctx.stroke();
  ctx.lineWidth = 2;
  ctx.globalAlpha = 0.55;
  ctx.beginPath();
  ctx.arc(0, 0, r - 14, -spin * 1.4, -spin * 1.4 - Math.PI * 2 * arcP, true);
  ctx.stroke();

  if (arcP >= 1) {
    ctx.globalAlpha = 0.7;
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2 + t * 0.15;
      const big = i % 6 === 0;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * (r + 8), Math.sin(a) * (r + 8));
      ctx.lineTo(Math.cos(a) * (r + (big ? 22 : 14)), Math.sin(a) * (r + (big ? 22 : 14)));
      ctx.stroke();
    }
  }

  const iconP = seg(t, t0 + 0.55, 0.7);
  if (iconP > 0 && assets.emblem) {
    const s = (r * 1.16) * lerp(1.25, 1, easeOutCubic(iconP));
    ctx.globalAlpha = easeOutCubic(iconP) * flickerIn(t, t0 + 0.55, 5);
    if (!chroma) {
      ctx.shadowColor = theme.accent;
      ctx.shadowBlur = 34;
    }
    ctx.drawImage(assets.emblem, -s / 2, -s / 2, s, s);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- beat 2

function drawBeat2(env) {
  const { ctx, cfg, tl, theme, t, chroma, mono } = env;
  const b = tl.b2;
  const finaleActive = t >= b.finale;
  const outP = seg(t, b.end - 0.35, 0.35);

  ctx.save();
  if (outP > 0) ctx.globalAlpha = 1 - easeInCubic(outP);

  const consoleDim = finaleActive ? stampStyle(cfg).dim : 1;

  ctx.save();
  ctx.globalAlpha *= consoleDim;

  if (t >= b.header) {
    ctx.font = `26px "${mono}"`;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.accent;
    const head = 'INITIATING STARTUP SEQUENCE';
    const shown = head.slice(0, typeCount(head, t, b.header, 55));
    ctx.save();
    ctx.globalAlpha *= flickerIn(t, b.header, 21);
    ctx.fillText(shown, 120, 165);
    const hw = ctx.measureText(head).width;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.globalAlpha *= 0.6;
    ctx.beginPath();
    ctx.moveTo(120, 182);
    ctx.lineTo(120 + hw * seg(t, b.header, 0.6), 182);
    ctx.stroke();
    ctx.restore();
  }

  const lineH = Math.min(64, 560 / Math.max(1, cfg.systems.length));
  const yTop = 250;
  const statusX = 1010;
  cfg.systems.forEach((sys, i) => {
    const L = b.lines[i];
    if (!L || t < L.start) return;
    const y = yTop + i * lineH;
    const label = ('' + (sys.label || '—')).toUpperCase();
    const status = ('' + (sys.status || 'ONLINE')).toUpperCase();

    ctx.save();
    ctx.globalAlpha *= flickerIn(t, L.start, 100 + i);
    ctx.font = `29px "${mono}"`;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.bright;
    const shown = label.slice(0, typeCount(label, t, L.start, 55));
    ctx.fillText('> ' + shown, 130, y);

    if (t < L.status) {
      const n = 1 + (Math.floor((t - L.start) * 7) % 4);
      ctx.fillStyle = theme.accent;
      ctx.globalAlpha *= 0.85;
      for (let d = 0; d < n; d++) ctx.fillRect(statusX + d * 22, y - 14, 14, 14);
    } else {
      const sp = seg(t, L.status, 0.2);
      const scale = lerp(1.9, 1, easeOutBack(Math.min(1, sp)));
      ctx.save();
      ctx.font = `29px "${mono}"`;
      const stW = ctx.measureText(`[ ${status} ]`).width;
      ctx.translate(statusX + stW / 2, y - 10);
      ctx.scale(scale, scale);
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.accent;
      if (!chroma && sp < 0.5) {
        ctx.shadowColor = theme.accent;
        ctx.shadowBlur = 30 * (1 - sp * 2);
      }
      ctx.fillText(`[ ${status} ]`, 0, 10);
      ctx.restore();
      const fl = 1 - seg(t, L.status, 0.3);
      if (fl > 0) {
        ctx.globalAlpha *= 0.5 * fl;
        ctx.strokeStyle = theme.accent;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(120, y + 12);
        ctx.lineTo(1380, y + 12);
        ctx.stroke();
      }
    }
    ctx.restore();
  });

  drawTelemetryPanel(env, consoleDim);

  const done = b.lines.filter((L) => t >= L.status).length;
  const frac = done / Math.max(1, b.lines.length);
  ctx.save();
  ctx.globalAlpha *= seg(t, b.header, 0.5);
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(120, 950, 1680, 26);
  ctx.fillStyle = theme.accent;
  const segsN = 42;
  const lit = Math.round(segsN * frac);
  for (let i = 0; i < lit; i++) {
    ctx.fillRect(126 + i * (1668 / segsN), 956, (1668 / segsN) - 4, 14);
  }
  ctx.font = `18px "${mono}"`;
  ctx.textAlign = 'right';
  ctx.fillText(`${done}/${b.lines.length} SUBSYSTEMS`, 1800, 940);
  ctx.textAlign = 'left';
  ctx.fillText('BOOT PROGRESS', 120, 940);
  ctx.restore();

  ctx.restore(); // console dim

  if (finaleActive) {
    const style = stampStyle(cfg);
    const fp = seg(t, b.finale, 0.32);
    const text = (cfg.finale || 'ALL SYSTEMS NOMINAL').toUpperCase();

    // dark veil so the stamp reads clearly over the console
    if (!chroma) {
      ctx.save();
      ctx.globalAlpha *= Math.min(1, fp * 3) * style.veil * (outP > 0 ? 1 - easeInCubic(outP) : 1);
      ctx.fillStyle = theme.light ? '#ffffff' : '#000000';
      ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }

    ctx.save();
    ctx.translate(W / 2, H / 2 - 20);
    const sc = lerp(style.popFrom, 1, easeOutExpo(fp));
    ctx.scale(sc, sc);
    ctx.globalAlpha *= Math.min(1, fp * 3) * (outP > 0 ? 1 - easeInCubic(outP) : 1);

    const ringP = seg(t, b.finale, 0.9);
    if (ringP < 1 && !chroma && style.rings > 0) {
      ctx.save();
      ctx.strokeStyle = theme.accent;
      ctx.globalAlpha *= (1 - ringP) * 0.8;
      ctx.lineWidth = 5 * (1 - ringP);
      const ringDefs = [[90, 620], [60, 470], [120, 780]].slice(0, style.rings);
      for (const [r0, spread] of ringDefs) {
        ctx.beginPath();
        ctx.arc(0, -14, r0 + spread * easeOutCubic(ringP), 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    const px = fitFont(ctx, text, theme.displayFont, 92, 1450);
    ctx.font = `${px}px "${theme.displayFont}"`;
    ctx.textAlign = 'center';
    const pulse = 0.6 + 0.4 * Math.sin((t - b.finale) * 5);
    if (!chroma) {
      ctx.shadowColor = theme.accent;
      ctx.shadowBlur = 30 + 25 * pulse;
    }
    ctx.fillStyle = theme.bright;
    ctx.fillText(text, 0, 0);
    ctx.shadowBlur = 0;

    const bw = ctx.measureText(text).width / 2 + 60;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 4;
    const bp = easeOutExpo(seg(t, b.finale + 0.1, 0.35));
    ctx.globalAlpha *= bp;
    ctx.beginPath();
    ctx.moveTo(-bw, -px * 0.75); ctx.lineTo(-bw + 34, -px * 0.75); ctx.moveTo(-bw, -px * 0.75); ctx.lineTo(-bw, -px * 0.3);
    ctx.moveTo(bw, px * 0.35); ctx.lineTo(bw - 34, px * 0.35); ctx.moveTo(bw, px * 0.35); ctx.lineTo(bw, -px * 0.1);
    ctx.stroke();

    ctx.font = `24px "${mono}"`;
    ctx.globalAlpha *= 0.85;
    ctx.fillStyle = theme.accent;
    ctx.fillText(`${cfg.systems.length}/${cfg.systems.length} CHECKS PASSED — READY FOR OPERATION`, 0, 64);
    ctx.restore();
  }

  ctx.restore();
}

function drawTelemetryPanel(env, dim) {
  const { ctx, tl, theme, t, mono } = env;
  const b = tl.b2;
  const a = seg(t, b.header + 0.3, 0.6);
  if (a <= 0) return;
  ctx.save();
  ctx.globalAlpha = 0.5 * a * dim;
  ctx.strokeStyle = theme.accent;
  ctx.fillStyle = theme.accent;
  ctx.lineWidth = 1.5;

  ctx.strokeRect(1480, 230, 320, 640);
  ctx.font = `15px "${mono}"`;
  ctx.textAlign = 'left';
  ctx.fillText('TELEMETRY', 1494, 258);
  ctx.beginPath(); ctx.moveTo(1480, 270); ctx.lineTo(1800, 270); ctx.stroke();

  const rows = 14;
  for (let i = 0; i < rows; i++) {
    const rowIdx = Math.floor(t * 6) + i;
    let s = '';
    for (let j = 0; j < 4; j++) {
      s += Math.floor(hash(rowIdx * 13 + j) * 0xffff).toString(16).padStart(4, '0').toUpperCase() + ' ';
    }
    ctx.globalAlpha = (0.16 + 0.3 * hash(rowIdx)) * a * dim;
    ctx.fillText(s, 1494, 300 + i * 24);
  }

  ctx.globalAlpha = 0.65 * a * dim;
  ctx.beginPath();
  for (let x = 0; x <= 280; x += 4) {
    const y = 700 + Math.sin(x * 0.09 + t * 7) * 18 * Math.sin(x * 0.023 + t * 1.7);
    x === 0 ? ctx.moveTo(1500 + x, y) : ctx.lineTo(1500 + x, y);
  }
  ctx.stroke();

  ctx.beginPath();
  ctx.lineWidth = 6;
  const sweep = (t * 1.1) % (Math.PI * 2);
  ctx.arc(1640, 800, 40, sweep, sweep + Math.PI * 1.2);
  ctx.stroke();
  ctx.restore();
}
