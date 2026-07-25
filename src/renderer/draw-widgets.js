// HUD widget catalog. Every widget draws inside rect {x,y,w,h} using the env
// from drawBeat3 ({ctx, theme, t, b, cfg, chroma, mono, inP}). Text uses the
// mono font; sizes scale with rect so widgets work in tall L and R slots.
// Concepts largely ported from the owner's "Alien Computer" dashboard —
// reimplemented natively for canvas (never its DOM code).

import { lerp, seg, hash, easeOutCubic, sgaWord } from './draw-util.js';

export function widgetFrame(env, rect, title) {
  const { ctx, theme, mono } = env;
  ctx.save();
  ctx.strokeStyle = theme.accent;
  ctx.lineWidth = 1.5;
  ctx.globalAlpha *= 0.55;
  ctx.beginPath();
  ctx.moveTo(rect.x, rect.y + 8);
  ctx.lineTo(rect.x, rect.y);
  ctx.lineTo(rect.x + 26, rect.y);
  ctx.moveTo(rect.x + rect.w - 26, rect.y);
  ctx.lineTo(rect.x + rect.w, rect.y);
  ctx.lineTo(rect.x + rect.w, rect.y + 8);
  ctx.stroke();
  ctx.globalAlpha /= 0.55;
  if (title) {
    ctx.font = `14px "${mono}"`;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.accent;
    ctx.fillText(title, rect.x + 2, rect.y + 24);
  }
  ctx.restore();
}

// pick a subsystem deterministically for widgets that feature one
function pickSystem(cfg, seed) {
  const list = cfg.systems.length ? cfg.systems : [{ label: 'CORE', status: 'ONLINE' }];
  return list[Math.floor(hash(seed) * list.length) % list.length];
}

export const WIDGET_DRAW = {
  gauges(env, rect, p, seed) {
    const { ctx, theme, t, b, chroma, mono } = env;
    widgetFrame(env, rect, 'OUTPUT');
    const cp = easeOutCubic(seg(t, b.counters, 1.6));
    const gY = rect.y + 44, gH = rect.h - 60;
    const names = ['PWR', 'INTG'];
    names.forEach((nm, gi) => {
      const x = rect.x + 16 + gi * 66;
      ctx.strokeStyle = theme.accent;
      ctx.lineWidth = 2;
      ctx.strokeRect(x, gY, 30, gH);
      const cells = Math.max(6, Math.floor(gH / 21));
      const lit = Math.round(cells * cp);
      for (let i = 0; i < lit; i++) {
        const cy = gY + gH - 5 - i * (gH / cells);
        ctx.globalAlpha *= (chroma ? 1 : 0.45 + 0.55 * (i / cells));
        ctx.fillStyle = theme.accent;
        ctx.fillRect(x + 4, cy - (gH / cells) + 7, 22, (gH / cells) - 5);
        ctx.globalAlpha /= (chroma ? 1 : 0.45 + 0.55 * (i / cells));
      }
      ctx.font = `14px "${mono}"`;
      ctx.textAlign = 'center';
      ctx.fillStyle = theme.accent;
      ctx.fillText(nm, x + 15, gY + gH + 18);
    });
    ctx.font = `26px "${mono}"`;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.bright;
    ctx.fillText(`${Math.round(cp * 100)}%`, rect.x + 156, rect.y + rect.h / 2);
  },

  arcgauge(env, rect, p, seed) {
    const { ctx, theme, t, b, mono } = env;
    widgetFrame(env, rect, 'LOAD');
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 14;
    const r = Math.min(rect.w, rect.h) * 0.33;
    const cp = easeOutCubic(seg(t, b.counters, 1.6));
    const val = cp * (0.62 + 0.08 * Math.sin(t * 0.8 + seed));
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha *= 0.35;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 2.25);
    ctx.stroke();
    ctx.globalAlpha /= 0.35;
    ctx.beginPath();
    ctx.arc(cx, cy, r, Math.PI * 0.75, Math.PI * 0.75 + Math.PI * 1.5 * val);
    ctx.stroke();
    ctx.font = `${Math.round(r * 0.62)}px "${mono}"`;
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.bright;
    ctx.fillText(`${Math.round(val * 100)}`, cx, cy + r * 0.2);
  },

  numeric(env, rect, p, seed) {
    const { ctx, theme, t, b, mono } = env;
    const kinds = [
      ['CORE TEMP', 'K', 640, 6],
      ['HULL PRESS', 'kPa', 101, 2],
      ['TURBINE', 'RPM', 12400, 300],
      ['BUS VOLT', 'V', 480, 8],
    ];
    const [label, unit, base, wob] = kinds[Math.floor(hash(seed + 1) * kinds.length)];
    widgetFrame(env, rect, label);
    const cp = easeOutCubic(seg(t, b.counters, 1.4));
    const val = Math.round(base * cp + Math.sin(t * 0.9 + seed) * wob);
    ctx.font = `${Math.min(44, rect.h * 0.3)}px "${mono}"`;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.bright;
    ctx.fillText(String(val), rect.x + 14, rect.y + rect.h * 0.58);
    ctx.font = `17px "${mono}"`;
    ctx.fillStyle = theme.accent;
    ctx.fillText(unit, rect.x + 14, rect.y + rect.h * 0.58 + 26);
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha *= 0.7;
    ctx.beginPath();
    const sw = rect.w - 28;
    for (let i = 0; i <= sw; i += 5) {
      const y = rect.y + rect.h - 24 - Math.abs(Math.sin(i * 0.07 + t * 1.6 + seed)) * 14;
      i === 0 ? ctx.moveTo(rect.x + 14 + i, y) : ctx.lineTo(rect.x + 14 + i, y);
    }
    ctx.stroke();
  },

  clock(env, rect, p, seed) {
    const { ctx, theme, t, b, mono } = env;
    widgetFrame(env, rect, 'MISSION CLOCK');
    const mt = Math.max(0, t - b.start);
    const mm = String(Math.floor(mt / 60)).padStart(2, '0');
    const ss = String(Math.floor(mt % 60)).padStart(2, '0');
    const ff = String(Math.floor((mt % 1) * 60)).padStart(2, '0');
    ctx.font = `${Math.min(34, rect.h * 0.24)}px "${mono}"`;
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.bright;
    ctx.fillText(`T+${mm}:${ss}.${ff}`, rect.x + rect.w / 2, rect.y + rect.h * 0.55);
    ctx.font = `13px "${mono}"`;
    ctx.fillStyle = theme.accent;
    const blink = Math.floor(t * 2) % 2 === 0;
    ctx.fillText(blink ? '● LIVE' : '  LIVE', rect.x + rect.w / 2, rect.y + rect.h * 0.55 + 26);
  },

  datalink(env, rect, p, seed) {
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'DATALINK');
    const bx = rect.x + 16, by = rect.y + rect.h * 0.62;
    for (let i = 0; i < 5; i++) {
      const bh = 8 + i * 7;
      const on = i < 4 || Math.sin(t * 1.7 + seed) > 0;
      ctx.globalAlpha *= on ? 0.95 : 0.3;
      ctx.fillStyle = theme.accent;
      ctx.fillRect(bx + i * 16, by - bh, 10, bh);
      ctx.globalAlpha /= on ? 0.95 : 0.3;
    }
    ctx.font = `${Math.min(26, rect.h * 0.2)}px "${mono}"`;
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.bright;
    const sig = (97.2 + Math.sin(t * 0.7 + seed) * 1.4).toFixed(1);
    ctx.fillText(`${sig}%`, rect.x + rect.w - 16, by);
    const recOn = Math.floor(t * 1.4) % 2 === 0;
    if (recOn) {
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(bx + 6, by + 26, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = `15px "${mono}"`;
      ctx.textAlign = 'left';
      ctx.fillText('REC', bx + 18, by + 31);
    }
  },

  scope(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'SCOPE');
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    const my = rect.y + rect.h * 0.6;
    ctx.beginPath();
    for (let x = 0; x <= rect.w - 28; x += 3) {
      const y = my + Math.sin(x * 0.09 + t * 7 + seed) * (rect.h * 0.16) * Math.sin(x * 0.023 + t * 1.7);
      x === 0 ? ctx.moveTo(rect.x + 14 + x, y) : ctx.lineTo(rect.x + 14 + x, y);
    }
    ctx.stroke();
    ctx.globalAlpha *= 0.4;
    ctx.beginPath();
    ctx.moveTo(rect.x + 14, my);
    ctx.lineTo(rect.x + rect.w - 14, my);
    ctx.lineWidth = 1;
    ctx.stroke();
  },

  telemetry(env, rect, p, seed) {
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'TELEMETRY');
    ctx.font = `14px "${mono}"`;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.accent;
    const rows = Math.floor((rect.h - 40) / 20);
    for (let i = 0; i < rows; i++) {
      const rowIdx = Math.floor(t * 6) + i + seed;
      let s = '';
      for (let j = 0; j < 3; j++) {
        s += Math.floor(hash(rowIdx * 13 + j) * 0xffff).toString(16).padStart(4, '0').toUpperCase() + ' ';
      }
      ctx.globalAlpha *= 0.25 + 0.5 * hash(rowIdx);
      ctx.fillText(s, rect.x + 12, rect.y + 44 + i * 20);
      ctx.globalAlpha /= 0.25 + 0.5 * hash(rowIdx);
    }
  },

  spotlight(env, rect, p, seed) {
    const { ctx, theme, t, b, cfg, mono } = env;
    const sys = pickSystem(cfg, seed);
    widgetFrame(env, rect, (sys.label || 'SUBSYSTEM').toUpperCase().slice(0, 18));
    const cp = easeOutCubic(seg(t, b.counters, 1.5));
    const frac = cp * (0.86 + 0.1 * Math.sin(t * 0.6 + seed));
    const bx = rect.x + 14, bw = rect.w - 28;
    const by = rect.y + rect.h * 0.55;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.strokeRect(bx, by - 14, bw, 20);
    ctx.fillStyle = theme.accent;
    const cells = 16;
    const lit = Math.round(cells * frac);
    for (let i = 0; i < lit; i++) ctx.fillRect(bx + 3 + i * (bw - 6) / cells, by - 11, (bw - 6) / cells - 3, 14);
    ctx.font = `18px "${mono}"`;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.bright;
    ctx.fillText(`${Math.round(frac * 100)}%`, bx, by + 34);
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.accent;
    ctx.fillText((sys.status || 'ONLINE').toUpperCase(), rect.x + rect.w - 14, by + 34);
  },

  minilist(env, rect, p, seed) {
    const { ctx, theme, t, cfg, mono } = env;
    widgetFrame(env, rect, 'SUBSYSTEMS');
    const n = Math.min(cfg.systems.length, Math.floor((rect.h - 42) / 30));
    ctx.font = `16px "${mono}"`;
    for (let i = 0; i < n; i++) {
      const sys = cfg.systems[i];
      const y = rect.y + 52 + i * 30;
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.bright;
      ctx.fillText((sys.label || '').toUpperCase().slice(0, 15), rect.x + 14, y);
      const pulse = 0.55 + 0.45 * Math.sin(t * 3 + i * 1.3);
      ctx.globalAlpha *= pulse;
      ctx.fillStyle = theme.accent;
      ctx.beginPath();
      ctx.arc(rect.x + rect.w - 20, y - 5, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha /= pulse;
    }
  },

  spectrum(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'SPECTRUM');
    const n = 14;
    const bw = (rect.w - 28) / n;
    ctx.fillStyle = theme.accent;
    for (let i = 0; i < n; i++) {
      const v = Math.abs(Math.sin(i * 0.9 + t * 3.1 + seed)) * 0.6 + Math.abs(Math.sin(i * 2.3 - t * 1.8)) * 0.4;
      const bh = v * (rect.h - 56);
      ctx.globalAlpha *= 0.5 + 0.5 * v;
      ctx.fillRect(rect.x + 14 + i * bw, rect.y + rect.h - 14 - bh, bw - 3, bh);
      ctx.globalAlpha /= 0.5 + 0.5 * v;
    }
  },

  statusgrid(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'CELL STATUS');
    const cols = Math.floor((rect.w - 28) / 26);
    const rows = Math.floor((rect.h - 46) / 26);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const idx = r * cols + c + seed;
        const flick = hash(idx * 7 + Math.floor(t * 2.5));
        const ok = flick > 0.12;
        ctx.globalAlpha *= ok ? 0.28 + 0.5 * hash(idx) : 0.95;
        ctx.fillStyle = ok ? theme.accent : theme.bright;
        ctx.fillRect(rect.x + 14 + c * 26, rect.y + 36 + r * 26, 20, 20);
        ctx.globalAlpha /= ok ? 0.28 + 0.5 * hash(idx) : 0.95;
      }
    }
  },

  radar(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'PROXIMITY');
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 10;
    const r = Math.min(rect.w, rect.h) * 0.36;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    for (const rr of [r * 0.4, r * 0.7, r]) {
      ctx.globalAlpha *= 0.5;
      ctx.beginPath();
      ctx.arc(cx, cy, rr, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha /= 0.5;
    }
    const ang = t * 1.8 + seed;
    for (let i = 0; i < 14; i++) {
      const a = ang - i * 0.06;
      ctx.globalAlpha *= 0.6 * (1 - i / 14);
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
      ctx.globalAlpha /= 0.6 * (1 - i / 14);
    }
    for (let i = 0; i < 3; i++) {
      const ba = hash(i * 5 + seed) * Math.PI * 2;
      const br = r * (0.3 + hash(i * 11 + seed) * 0.65);
      const phase = ((ang - ba) / (Math.PI * 2)) % 1;
      const glow = phase >= 0 && phase < 0.6 ? 1 - phase / 0.6 : 0;
      if (glow > 0) {
        ctx.globalAlpha *= glow;
        ctx.fillStyle = theme.bright;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(ba) * br, cy + Math.sin(ba) * br, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha /= glow;
      }
    }
  },

  orbit(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'ORBITAL');
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 10;
    const rx = rect.w * 0.32, ry = rect.h * 0.26;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha *= 0.6;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0.4, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx * 0.55, ry * 0.55, -0.3, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha /= 0.6;
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(cx, cy, 7, 0, Math.PI * 2);
    ctx.fill();
    for (const [rr, sp, ph, rot] of [[1, 0.9, 0, 0.4], [0.55, -1.4, 2.1, -0.3]]) {
      const a = t * sp + ph + seed;
      const px2 = cx + Math.cos(a) * rx * rr * Math.cos(rot) - Math.sin(a) * ry * rr * Math.sin(rot);
      const py2 = cy + Math.cos(a) * rx * rr * Math.sin(rot) + Math.sin(a) * ry * rr * Math.cos(rot);
      ctx.fillStyle = theme.bright;
      ctx.beginPath();
      ctx.arc(px2, py2, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  },

  starmap(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'STARMAP');
    const pts = [];
    const n = 12;
    for (let i = 0; i < n; i++) {
      pts.push([
        rect.x + 16 + hash(i * 3 + seed) * (rect.w - 32),
        rect.y + 40 + hash(i * 7 + seed + 1) * (rect.h - 56),
      ]);
    }
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1;
    ctx.globalAlpha *= 0.45;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const a = pts[Math.floor(hash(i * 13 + seed) * n)];
      const bp = pts[Math.floor(hash(i * 17 + seed + 2) * n)];
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(bp[0], bp[1]);
    }
    ctx.stroke();
    ctx.globalAlpha /= 0.45;
    pts.forEach(([x, y], i) => {
      const tw = 0.5 + 0.5 * Math.sin(t * 2 + i * 1.7);
      ctx.globalAlpha *= 0.4 + 0.6 * tw;
      ctx.fillStyle = i % 4 === 0 ? theme.bright : theme.accent;
      ctx.beginPath();
      ctx.arc(x, y, i % 4 === 0 ? 3 : 1.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha /= 0.4 + 0.6 * tw;
    });
  },

  targets(env, rect, p, seed) {
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'CONTACTS');
    const n = Math.min(4, Math.floor((rect.h - 42) / 30));
    ctx.font = `16px "${mono}"`;
    for (let i = 0; i < n; i++) {
      const y = rect.y + 52 + i * 30;
      const dist = (hash(seed + i * 3) * 900 + 100 + Math.sin(t * 0.5 + i) * 20).toFixed(0);
      ctx.textAlign = 'left';
      ctx.fillStyle = theme.bright;
      ctx.fillText(`TGT-${String.fromCharCode(65 + i)}`, rect.x + 14, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = theme.accent;
      ctx.fillText(`${dist}m`, rect.x + rect.w - 14, y);
      const lock = hash(seed + i * 9) > 0.5;
      ctx.fillStyle = lock ? theme.accent : theme.bright;
      ctx.beginPath();
      if (lock) {
        ctx.rect(rect.x + rect.w * 0.52, y - 10, 10, 10);
      } else {
        ctx.arc(rect.x + rect.w * 0.52 + 5, y - 5, 5, 0, Math.PI * 2);
      }
      ctx.fill();
    }
  },

  glyphs(env, rect, p, seed) {
    // alien terminal feed in Standard Galactic Alphabet (SGA2 font)
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'XENO FEED');
    const rows = Math.floor((rect.h - 44) / 24);
    ctx.textAlign = 'left';
    for (let i = 0; i < rows; i++) {
      const rowIdx = Math.floor(t * 3) + i + seed;
      const word = sgaWord(rowIdx, 3 + Math.floor(hash(rowIdx * 3) * 4));
      const num = Math.floor(hash(rowIdx * 7) * 999);
      ctx.font = `18px "SGA2"`;
      ctx.fillStyle = theme.accent;
      ctx.globalAlpha *= 0.35 + 0.55 * hash(rowIdx);
      ctx.fillText(word, rect.x + 12, rect.y + 46 + i * 24);
      ctx.font = `14px "${mono}"`;
      ctx.fillStyle = theme.bright;
      ctx.fillText(String(num).padStart(3, '0'), rect.x + rect.w - 44, rect.y + 46 + i * 24);
      ctx.globalAlpha /= 0.35 + 0.55 * hash(rowIdx);
    }
  },

  dna(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'SEQUENCER');
    const cx = rect.x + rect.w / 2;
    const y0 = rect.y + 36, y1 = rect.y + rect.h - 14;
    const amp = rect.w * 0.22;
    ctx.lineWidth = 2;
    for (let y = y0; y <= y1; y += 5) {
      const ph = y * 0.06 - t * 2.2 + seed;
      const x1 = cx + Math.sin(ph) * amp;
      const x2 = cx + Math.sin(ph + Math.PI) * amp;
      const front1 = Math.cos(ph) > 0;
      if (Math.round(y - y0) % 20 < 5) {
        ctx.strokeStyle = theme.accent;
        ctx.globalAlpha *= 0.4;
        ctx.beginPath(); ctx.moveTo(x1, y); ctx.lineTo(x2, y); ctx.stroke();
        ctx.globalAlpha /= 0.4;
      }
      for (const [x, front] of [[x1, front1], [x2, !front1]]) {
        ctx.fillStyle = front ? theme.bright : theme.accent;
        ctx.globalAlpha *= front ? 0.95 : 0.45;
        ctx.fillRect(x - 2, y - 2, 4, 4);
        ctx.globalAlpha /= front ? 0.95 : 0.45;
      }
    }
  },

  heatmap(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'THERMAL MAP');
    const cols = Math.max(6, Math.floor((rect.w - 28) / 22));
    const rows = Math.max(4, Math.floor((rect.h - 48) / 22));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const v = 0.5 + 0.5 * Math.sin(c * 0.9 + r * 1.1 + t * 1.3 + seed)
                * Math.sin(c * 0.4 - r * 0.7 - t * 0.8);
        ctx.fillStyle = v > 0.75 ? theme.bright : theme.accent;
        ctx.globalAlpha *= 0.12 + 0.75 * v;
        ctx.fillRect(rect.x + 14 + c * 22, rect.y + 38 + r * 22, 18, 18);
        ctx.globalAlpha /= 0.12 + 0.75 * v;
      }
    }
  },

  network(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'NET TOPOLOGY');
    const nodes = [];
    for (let i = 0; i < 7; i++) {
      nodes.push([
        rect.x + 24 + hash(i * 5 + seed) * (rect.w - 48),
        rect.y + 44 + hash(i * 9 + seed + 3) * (rect.h - 64),
      ]);
    }
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    const edges = [[0, 1], [0, 2], [1, 3], [2, 4], [3, 5], [4, 6], [1, 4]];
    edges.forEach(([a, bIdx], ei) => {
      ctx.globalAlpha *= 0.4;
      ctx.beginPath();
      ctx.moveTo(nodes[a][0], nodes[a][1]);
      ctx.lineTo(nodes[bIdx][0], nodes[bIdx][1]);
      ctx.stroke();
      ctx.globalAlpha /= 0.4;
      const ph = (t * (0.4 + hash(ei + seed) * 0.5) + hash(ei * 3)) % 1;
      const px2 = lerp(nodes[a][0], nodes[bIdx][0], ph);
      const py2 = lerp(nodes[a][1], nodes[bIdx][1], ph);
      ctx.fillStyle = theme.bright;
      ctx.beginPath(); ctx.arc(px2, py2, 2.5, 0, Math.PI * 2); ctx.fill();
    });
    nodes.forEach(([x, y], i) => {
      ctx.fillStyle = i === 0 ? theme.bright : theme.accent;
      ctx.beginPath(); ctx.arc(x, y, i === 0 ? 5 : 3.5, 0, Math.PI * 2); ctx.fill();
    });
  },

  globe(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'GEO PROJECTION');
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 8;
    const r = Math.min(rect.w, rect.h) * 0.33;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    ctx.globalAlpha *= 0.8;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    for (let i = 0; i < 4; i++) {
      const ph = t * 0.5 + (i / 4) * Math.PI;
      const rx = Math.cos(ph) * r;
      if (Math.abs(rx) < 4) continue;
      ctx.globalAlpha *= 0.45;
      ctx.beginPath(); ctx.ellipse(cx, cy, Math.abs(rx), r, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha /= 0.45;
    }
    for (const f of [-0.5, 0, 0.5]) {
      ctx.globalAlpha *= 0.45;
      ctx.beginPath();
      ctx.ellipse(cx, cy + f * r, Math.sqrt(1 - f * f) * r, Math.sqrt(1 - f * f) * r * 0.2, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha /= 0.45;
    }
    const ba = t * 0.5 + seed;
    ctx.fillStyle = theme.bright;
    ctx.globalAlpha *= 0.6 + 0.4 * Math.sin(t * 5);
    ctx.beginPath();
    ctx.arc(cx + Math.cos(ba) * r * 0.7, cy - r * 0.3, 4, 0, Math.PI * 2);
    ctx.fill();
  },

  energycore(env, rect, p, seed) {
    const { ctx, theme, t, chroma } = env;
    widgetFrame(env, rect, 'CORE');
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 8;
    const r = Math.min(rect.w, rect.h) * 0.3;
    const pulse = 0.7 + 0.3 * Math.sin(t * 2.6 + seed);
    ctx.fillStyle = theme.bright;
    if (!chroma) { ctx.shadowColor = theme.accent; ctx.shadowBlur = 24 * pulse; }
    ctx.beginPath(); ctx.arc(cx, cy, r * 0.28 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = theme.accent;
    for (let i = 0; i < 3; i++) {
      const rr = r * (0.5 + i * 0.25) * (1 + 0.05 * Math.sin(t * 2.6 + i));
      ctx.globalAlpha *= 0.7 - i * 0.18;
      ctx.lineWidth = 2.5 - i * 0.6;
      const a0 = t * (i % 2 ? -0.7 : 0.9) + i;
      ctx.beginPath(); ctx.arc(cx, cy, rr, a0, a0 + Math.PI * 1.5); ctx.stroke();
      ctx.globalAlpha /= 0.7 - i * 0.18;
    }
  },

  plasma(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'PLASMA FIELD');
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    for (let ln = 0; ln < 5; ln++) {
      ctx.globalAlpha *= 0.25 + 0.5 * hash(ln + seed);
      ctx.beginPath();
      for (let x = 0; x <= rect.w - 28; x += 4) {
        const y = rect.y + rect.h * 0.58
          + Math.sin(x * 0.05 + t * (1.1 + ln * 0.35) + ln * 2 + seed) * (rect.h * 0.16)
          + Math.sin(x * 0.013 - t * 0.7 + ln) * (rect.h * 0.1);
        x === 0 ? ctx.moveTo(rect.x + 14 + x, y) : ctx.lineTo(rect.x + 14 + x, y);
      }
      ctx.stroke();
      ctx.globalAlpha /= 0.25 + 0.5 * hash(ln + seed);
    }
  },

  pulsewave(env, rect, p, seed) {
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'VITALS');
    const my = rect.y + rect.h * 0.58;
    const period = 1.4;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    for (let x = 0; x <= rect.w - 28; x += 2) {
      const ph = ((x / (rect.w - 28)) * 2 - t / period + 10) % 1;
      let y = my;
      if (ph > 0.4 && ph < 0.5) {
        const k = (ph - 0.4) / 0.1;
        y = my - Math.sin(k * Math.PI) * (k < 0.5 ? rect.h * 0.24 : -rect.h * 0.1);
      } else {
        y = my + Math.sin(ph * Math.PI * 2) * 3;
      }
      x === 0 ? ctx.moveTo(rect.x + 14 + x, y) : ctx.lineTo(rect.x + 14 + x, y);
    }
    ctx.stroke();
    ctx.font = `18px "${mono}"`;
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.bright;
    const bpm = Math.round(64 + Math.sin(t * 0.4 + seed) * 4);
    ctx.fillText(`${bpm} BPM`, rect.x + rect.w - 14, rect.y + rect.h - 16);
  },

  barcode(env, rect, p, seed) {
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'DATA BLOCK');
    const gen = Math.floor(t * 1.5);
    let x = rect.x + 14;
    const y0 = rect.y + 40, bh = rect.h - 76;
    let i = 0;
    while (x < rect.x + rect.w - 16) {
      const bw = 2 + Math.floor(hash(gen * 61 + i + seed) * 6);
      if (hash(gen * 31 + i * 7 + seed) > 0.4) {
        ctx.fillStyle = theme.accent;
        ctx.fillRect(x, y0, bw, bh);
      }
      x += bw + 2;
      i++;
    }
    ctx.font = `13px "${mono}"`;
    ctx.textAlign = 'left';
    ctx.fillStyle = theme.accent;
    let s = '';
    for (let j = 0; j < 4; j++) s += Math.floor(hash(gen * 13 + j) * 0xffff).toString(16).padStart(4, '0').toUpperCase() + ' ';
    ctx.fillText(s, rect.x + 14, rect.y + rect.h - 16);
  },

  hexgrid(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'SECTOR GRID');
    const s = 14;
    const hx = s * 1.75, hy = s * 1.52;
    const cols = Math.floor((rect.w - 30) / hx);
    const rows = Math.floor((rect.h - 50) / hy);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const cx = rect.x + 24 + c * hx + (r % 2 ? hx / 2 : 0);
        const cy = rect.y + 48 + r * hy;
        const on = hash(r * 19 + c * 7 + seed + Math.floor(t * 1.2)) > 0.55;
        ctx.strokeStyle = theme.accent;
        ctx.fillStyle = theme.accent;
        ctx.globalAlpha *= on ? 0.85 : 0.25;
        ctx.beginPath();
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2 + Math.PI / 6;
          const px2 = cx + Math.cos(a) * s * 0.82, py2 = cy + Math.sin(a) * s * 0.82;
          k === 0 ? ctx.moveTo(px2, py2) : ctx.lineTo(px2, py2);
        }
        ctx.closePath();
        on ? ctx.fill() : ctx.stroke();
        ctx.globalAlpha /= on ? 0.85 : 0.25;
      }
    }
  },

  keypad(env, rect, p, seed) {
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'AUTH PAD');
    const cols = 3, rows = Math.min(4, Math.floor((rect.h - 50) / 34));
    const kw = (rect.w - 28 - (cols - 1) * 6) / cols;
    const pressed = Math.floor(hash(Math.floor(t * 1.6) + seed) * (cols * rows));
    ctx.font = `15px "${mono}"`;
    ctx.textAlign = 'center';
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const i = r * cols + c;
        const x = rect.x + 14 + c * (kw + 6), y = rect.y + 38 + r * 34;
        const hot = i === pressed;
        ctx.strokeStyle = theme.accent;
        ctx.fillStyle = hot ? theme.accent : 'transparent';
        ctx.globalAlpha *= hot ? 0.9 : 0.5;
        ctx.lineWidth = 1.5;
        if (hot) ctx.fillRect(x, y, kw, 28);
        ctx.strokeRect(x, y, kw, 28);
        ctx.fillStyle = hot ? theme.bg : theme.accent;
        ctx.fillText(sgaWord(i + seed, 1), x + kw / 2, y + 19);
        ctx.globalAlpha /= hot ? 0.9 : 0.5;
      }
    }
  },

  schematic(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'SCHEMATIC');
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 6; i++) {
      const y = rect.y + 44 + hash(i * 3 + seed) * (rect.h - 66);
      const midX = rect.x + 30 + hash(i * 7 + seed) * (rect.w - 70);
      const y2 = rect.y + 44 + hash(i * 11 + seed + 1) * (rect.h - 66);
      ctx.globalAlpha *= 0.55;
      ctx.beginPath();
      ctx.moveTo(rect.x + 14, y);
      ctx.lineTo(midX, y);
      ctx.lineTo(midX, y2);
      ctx.lineTo(rect.x + rect.w - 14, y2);
      ctx.stroke();
      ctx.globalAlpha /= 0.55;
      ctx.fillStyle = theme.accent;
      ctx.fillRect(midX - 3, y2 - 3, 6, 6);
      const ph = (t * 0.5 + hash(i * 13)) % 1;
      const dot = ph < 0.5
        ? [lerp(rect.x + 14, midX, ph * 2), y]
        : [midX + (rect.x + rect.w - 14 - midX) * ((ph - 0.5) * 2), y2];
      ctx.fillStyle = theme.bright;
      ctx.beginPath(); ctx.arc(dot[0], ph < 0.5 ? y : y2, 2.5, 0, Math.PI * 2); ctx.fill();
    }
  },

  commslog(env, rect, p, seed) {
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'COMMS LOG');
    const rows = Math.floor((rect.h - 44) / 22);
    ctx.font = `13px "${mono}"`;
    ctx.textAlign = 'left';
    const tags = ['CMD', 'NAV', 'ENG', 'TAC', 'OPS'];
    for (let i = 0; i < rows; i++) {
      const rowIdx = Math.floor(t * 1.6) + i + seed;
      const mm = String(Math.floor(rowIdx / 3) % 60).padStart(2, '0');
      const ss = String((rowIdx * 7) % 60).padStart(2, '0');
      const tag = tags[Math.floor(hash(rowIdx * 3) * tags.length)];
      ctx.globalAlpha *= 0.35 + 0.55 * hash(rowIdx);
      ctx.fillStyle = theme.accent;
      ctx.fillText(`${mm}:${ss}`, rect.x + 12, rect.y + 44 + i * 22);
      ctx.fillStyle = theme.bright;
      ctx.fillText(`[${tag}]`, rect.x + 62, rect.y + 44 + i * 22);
      ctx.font = `13px "SGA2"`;
      ctx.fillStyle = theme.accent;
      ctx.fillText(sgaWord(rowIdx, 6), rect.x + 112, rect.y + 44 + i * 22);
      ctx.font = `13px "${mono}"`;
      ctx.globalAlpha /= 0.35 + 0.55 * hash(rowIdx);
    }
  },

  encrypted(env, rect, p, seed) {
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'ENCRYPTED');
    const rows = Math.floor((rect.h - 44) / 22);
    const CH = '█▓▒░#$%&@!?<>=+';
    ctx.font = `14px "${mono}"`;
    ctx.textAlign = 'left';
    for (let i = 0; i < rows; i++) {
      let s = '';
      const n = Math.floor((rect.w - 28) / 9);
      for (let j = 0; j < n; j++) {
        s += CH[Math.floor(hash(i * 97 + j * 13 + seed + Math.floor(t * 9) * 7) * CH.length)];
      }
      ctx.fillStyle = i % 3 === 0 ? theme.bright : theme.accent;
      ctx.globalAlpha *= i % 3 === 0 ? 0.8 : 0.45;
      ctx.fillText(s, rect.x + 14, rect.y + 44 + i * 22);
      ctx.globalAlpha /= i % 3 === 0 ? 0.8 : 0.45;
    }
  },

  quantumfoam(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'Q-FOAM');
    const pts = [];
    const n = 16;
    for (let i = 0; i < n; i++) {
      pts.push([
        rect.x + 16 + ((hash(i * 3 + seed) + Math.sin(t * (0.3 + hash(i) * 0.4) + i) * 0.12 + 1) % 1) * (rect.w - 32),
        rect.y + 40 + ((hash(i * 7 + seed) + Math.cos(t * (0.25 + hash(i + 4) * 0.4) + i) * 0.12 + 1) % 1) * (rect.h - 56),
      ]);
    }
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1;
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        const dx = pts[i][0] - pts[j][0], dy = pts[i][1] - pts[j][1];
        const d = Math.hypot(dx, dy);
        if (d < 52) {
          ctx.globalAlpha *= (1 - d / 52) * 0.55;
          ctx.beginPath(); ctx.moveTo(pts[i][0], pts[i][1]); ctx.lineTo(pts[j][0], pts[j][1]); ctx.stroke();
          ctx.globalAlpha /= (1 - d / 52) * 0.55;
        }
      }
    }
    ctx.fillStyle = theme.bright;
    for (const [x, y] of pts) { ctx.beginPath(); ctx.arc(x, y, 1.8, 0, Math.PI * 2); ctx.fill(); }
  },

  collision(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'COLLIDER');
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 8;
    const cycle = 1.8;
    const ph = ((t + seed) % cycle) / cycle;
    const rMax = Math.min(rect.w, rect.h) * 0.36;
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha *= 0.4;
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.arc(cx, cy, rMax, 0, Math.PI * 2); ctx.stroke();
    ctx.globalAlpha /= 0.4;
    if (ph < 0.6) {
      const k = 1 - ph / 0.6;
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + seed;
        ctx.fillStyle = theme.bright;
        ctx.beginPath();
        ctx.arc(cx + Math.cos(a) * rMax * k, cy + Math.sin(a) * rMax * k, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      const k = (ph - 0.6) / 0.4;
      ctx.strokeStyle = theme.bright;
      ctx.globalAlpha *= (1 - k);
      ctx.lineWidth = 3 * (1 - k);
      ctx.beginPath(); ctx.arc(cx, cy, rMax * k, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha /= (1 - k);
    }
  },

  biorhythm(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'BIO-RHYTHM');
    const colors = [theme.accent, theme.accent2, theme.bright];
    colors.forEach((col, ln) => {
      ctx.strokeStyle = col;
      ctx.lineWidth = 1.8;
      ctx.globalAlpha *= 0.75;
      ctx.beginPath();
      for (let x = 0; x <= rect.w - 28; x += 3) {
        const y = rect.y + rect.h * 0.58
          + Math.sin(x * (0.025 + ln * 0.012) + t * (0.8 + ln * 0.5) + seed + ln * 2) * (rect.h * 0.2);
        x === 0 ? ctx.moveTo(rect.x + 14 + x, y) : ctx.lineTo(rect.x + 14 + x, y);
      }
      ctx.stroke();
      ctx.globalAlpha /= 0.75;
    });
  },

  systemtree(env, rect, p, seed) {
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'SYS TREE');
    const rootX = rect.x + 24, rootY = rect.y + rect.h / 2 + 6;
    ctx.strokeStyle = theme.accent;
    ctx.fillStyle = theme.accent;
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(rootX, rootY, 5, 0, Math.PI * 2); ctx.fill();
    const l1 = 3;
    for (let i = 0; i < l1; i++) {
      const y1 = rect.y + 46 + (i / (l1 - 1)) * (rect.h - 72);
      const x1 = rect.x + rect.w * 0.45;
      ctx.globalAlpha *= 0.55;
      ctx.beginPath(); ctx.moveTo(rootX, rootY); ctx.lineTo(x1 - 6, y1); ctx.stroke();
      ctx.globalAlpha /= 0.55;
      const on1 = hash(i * 3 + seed + Math.floor(t)) > 0.2;
      ctx.globalAlpha *= on1 ? 1 : 0.35;
      ctx.beginPath(); ctx.arc(x1, y1, 4, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha /= on1 ? 1 : 0.35;
      for (let j = 0; j < 2; j++) {
        const y2 = y1 + (j ? 14 : -14);
        const x2 = rect.x + rect.w - 34;
        ctx.globalAlpha *= 0.45;
        ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2 - 5, y2); ctx.stroke();
        ctx.globalAlpha /= 0.45;
        const blink = hash(i * 7 + j * 13 + seed + Math.floor(t * 2)) > 0.3;
        ctx.fillStyle = blink ? theme.bright : theme.accent;
        ctx.globalAlpha *= blink ? 0.95 : 0.3;
        ctx.fillRect(x2 - 3, y2 - 3, 6, 6);
        ctx.globalAlpha /= blink ? 0.95 : 0.3;
        ctx.fillStyle = theme.accent;
      }
    }
  },

  dataflow(env, rect, p, seed) {
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'DATA FLOW');
    const n = 4;
    const y = rect.y + rect.h / 2 + 6;
    const xs = [];
    for (let i = 0; i < n; i++) xs.push(rect.x + 24 + (i / (n - 1)) * (rect.w - 48));
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < n - 1; i++) {
      ctx.globalAlpha *= 0.5;
      ctx.beginPath(); ctx.moveTo(xs[i] + 9, y); ctx.lineTo(xs[i + 1] - 9, y); ctx.stroke();
      ctx.globalAlpha /= 0.5;
      const ph = (t * 0.9 + i * 0.3 + seed) % 1;
      ctx.fillStyle = theme.bright;
      ctx.beginPath(); ctx.arc(lerp(xs[i] + 9, xs[i + 1] - 9, ph), y, 2.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = `12px "${mono}"`;
    ctx.textAlign = 'center';
    xs.forEach((x, i) => {
      ctx.strokeStyle = theme.accent;
      ctx.strokeRect(x - 9, y - 9, 18, 18);
      const load = Math.round(40 + 55 * Math.abs(Math.sin(t * 0.7 + i * 1.4 + seed)));
      ctx.fillStyle = theme.accent;
      ctx.fillText(`${load}%`, x, y + 30);
    });
  },

  spiral(env, rect, p, seed) {
    // logarithmic spiral, slowly rotating, tracer dot at the growing end
    const { ctx, theme, t } = env;
    widgetFrame(env, rect, 'LOG SPIRAL');
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2 + 8;
    const rMax = Math.min(rect.w, rect.h) * 0.38;
    const bGrow = 0.16;
    const thMax = Math.log(rMax / 2.5) / bGrow;
    const rot = t * 0.5 + seed;
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    for (let th = 0; th <= thMax; th += 0.12) {
      const r = 2.5 * Math.exp(bGrow * th);
      const x = cx + Math.cos(th + rot) * r;
      const y = cy + Math.sin(th + rot) * r;
      th === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    // tracer sweeps along the arm
    const tp = (t * 0.35 + hash(seed)) % 1;
    const thDot = tp * thMax;
    const rDot = 2.5 * Math.exp(bGrow * thDot);
    ctx.fillStyle = theme.bright;
    ctx.beginPath();
    ctx.arc(cx + Math.cos(thDot + rot) * rDot, cy + Math.sin(thDot + rot) * rDot, 3.5, 0, Math.PI * 2);
    ctx.fill();
  },

  entangle(env, rect, p, seed) {
    // two particles orbiting in anti-phase, joined by an oscillating link
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'ENTANGLE');
    const cy = rect.y + rect.h * 0.52;
    const x1 = rect.x + rect.w * 0.28, x2 = rect.x + rect.w * 0.72;
    const orbR = Math.min(rect.w * 0.12, rect.h * 0.16);
    const a = t * 2.2 + seed;
    const p1 = [x1 + Math.cos(a) * orbR, cy + Math.sin(a) * orbR * 0.6];
    const p2 = [x2 + Math.cos(a + Math.PI) * orbR, cy + Math.sin(a + Math.PI) * orbR * 0.6];
    ctx.strokeStyle = theme.accent;
    ctx.lineWidth = 1;
    ctx.globalAlpha *= 0.4;
    for (const x of [x1, x2]) {
      ctx.beginPath(); ctx.ellipse(x, cy, orbR, orbR * 0.6, 0, 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha /= 0.4;
    // wavy link
    ctx.lineWidth = 1.5;
    ctx.globalAlpha *= 0.7;
    ctx.beginPath();
    for (let i = 0; i <= 24; i++) {
      const k = i / 24;
      const x = lerp(p1[0], p2[0], k);
      const y = lerp(p1[1], p2[1], k) + Math.sin(k * Math.PI * 4 + t * 9) * 5 * Math.sin(k * Math.PI);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.stroke();
    ctx.globalAlpha /= 0.7;
    for (const [x, y] of [p1, p2]) {
      ctx.fillStyle = theme.bright;
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
    ctx.font = `15px "${mono}"`;
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.accent;
    const sync = (98.4 + Math.sin(t * 0.9 + seed) * 1.2).toFixed(1);
    ctx.fillText(`SYNC ${sync}%`, rect.x + rect.w / 2, rect.y + rect.h - 14);
  },

  anomaly(env, rect, p, seed) {
    // drifting distortion rings pinging at hashed positions
    const { ctx, theme, t, mono } = env;
    widgetFrame(env, rect, 'ANOMALIES');
    for (let i = 0; i < 4; i++) {
      const cycle = 2.2 + hash(i + seed) * 1.4;
      const ph = ((t + hash(i * 5 + seed) * cycle * 2) % cycle) / cycle;
      const cx = rect.x + 20 + hash(i * 3 + seed + Math.floor(t / cycle)) * (rect.w - 40);
      const cy = rect.y + 44 + hash(i * 7 + seed + Math.floor(t / cycle)) * (rect.h - 66);
      const r = ph * Math.min(rect.w, rect.h) * 0.22;
      ctx.strokeStyle = theme.accent;
      ctx.globalAlpha *= (1 - ph) * 0.8;
      ctx.lineWidth = 2 * (1 - ph) + 0.5;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha /= (1 - ph) * 0.8;
      if (ph < 0.25) {
        ctx.fillStyle = theme.bright;
        ctx.globalAlpha *= 1 - ph * 4;
        ctx.beginPath(); ctx.arc(cx, cy, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha /= 1 - ph * 4;
      }
    }
    ctx.font = `13px "${mono}"`;
    ctx.textAlign = 'right';
    ctx.fillStyle = theme.accent;
    const sig = (0.4 + Math.abs(Math.sin(t * 0.6 + seed)) * 4.2).toFixed(2);
    ctx.fillText(`σ ${sig}`, rect.x + rect.w - 12, rect.y + rect.h - 14);
  },
};
