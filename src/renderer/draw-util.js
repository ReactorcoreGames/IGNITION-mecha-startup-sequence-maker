// Shared drawing helpers for the sequence renderer modules.
// Everything here is pure math/text utility — no beat logic.

export const W = 1920;
export const H = 1080;

export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const seg = (t, t0, dur) => clamp((t - t0) / dur, 0, 1);
export const lerp = (a, b, p) => a + (b - a) * p;

export const easeOutExpo = (p) => (p >= 1 ? 1 : 1 - Math.pow(2, -10 * p));
export const easeOutCubic = (p) => 1 - Math.pow(1 - p, 3);
export const easeInCubic = (p) => p * p * p;
export const easeOutBack = (p) => { const c = 1.70158 * 1.2; return 1 + (c + 1) * Math.pow(p - 1, 3) + c * Math.pow(p - 1, 2); };

// deterministic pseudo-random from integers (stable per frame — exports must
// be identical no matter when/where a frame is rendered)
export function hash(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

// flicker-in alpha: brief on/off stutter when an element arrives
export function flickerIn(t, t0, salt = 0) {
  const dt = t - t0;
  if (dt < 0) return 0;
  if (dt > 0.22) return 1;
  const fi = Math.floor(dt * 60);
  return hash(fi + salt * 91) < 0.45 ? 0.25 : 1;
}

export function typeCount(text, t, t0, cps = 38) {
  return clamp(Math.floor((t - t0) * cps), 0, text.length);
}

export function fitFont(ctx, text, family, px, maxWidth) {
  ctx.font = `${px}px "${family}"`;
  while (px > 10 && ctx.measureText(text).width > maxWidth) {
    px -= 2;
    ctx.font = `${px}px "${family}"`;
  }
  return px;
}

const SGA_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export function sgaWord(seed, len) {
  let s = '';
  for (let i = 0; i < len; i++) s += SGA_CHARS[Math.floor(hash(seed * 31 + i) * 26)];
  return s;
}
