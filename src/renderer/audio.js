// Signature-sound engine. Three seed samples from assets/audio become the
// whole soundscape: DRONE is looped/stretched into a rising power-up bed
// under the full video; MAJOR plays straight at power-on and doubled
// (0.5× rate) under the finale stamp; BEEPS covers every other cue at 2×
// rate (0.5× for the closing ready ping). Every cue is gated by its own
// checkbox (see CUE_GATE). One pitch offset (semitones) recolors all
// three. Same schedule() runs live and offline, so what you hear is what
// you export.

const AUDIO_BASE = '../assets/audio/';

// role → {slot, rate multiplier (before global pitch), gain}
const ROLES = {
  powerOn: { slot: 'major', rate: 1.0, gain: 0.8 },
  finale: { slot: 'major', rate: 0.5, gain: 0.85 },
  nameSlam: { slot: 'beeps', rate: 2, gain: 0.3 },
  emblemSweep: { slot: 'beeps', rate: 2, gain: 0.3 },
  introBeep: { slot: 'beeps', rate: 2, gain: 0.3 },
  statusOk: { slot: 'beeps', rate: 2, gain: 0.42 },
  hudNav: { slot: 'beeps', rate: 2, gain: 0.32 },
  hudLeft: { slot: 'beeps', rate: 2, gain: 0.32 },
  hudRight: { slot: 'beeps', rate: 2, gain: 0.32 },
  ready: { slot: 'beeps', rate: 0.5, gain: 0.45 },
};

// cue kind → cfg.soundCues flag that must be true for the cue to play.
const CUE_GATE = {
  powerOn: 'majorP1',
  finale: 'majorP2',
  emblemSweep: 'beepsEmblem',
  nameSlam: 'beepsName',
  introBeep: 'beepsIntro',
  statusOk: 'beepsCheck',
  hudNav: 'beepsHud',
  hudLeft: 'beepsHud',
  hudRight: 'beepsHud',
  ready: 'beepsPing',
};

export class AudioEngine {
  constructor() {
    this.ctx = null;
    this.cache = new Map(); // filename -> {buffer, norm}
    this.liveNodes = [];
    this.master = null;
    this.previewNode = null;
  }

  init() {
    this.ctx = new AudioContext({ sampleRate: 48000 });
  }

  async loadSeed(file) {
    if (!file) return null;
    if (this.cache.has(file)) return this.cache.get(file);
    try {
      const res = await fetch(AUDIO_BASE + encodeURIComponent(file));
      const ab = await res.arrayBuffer();
      const buffer = await this.ctx.decodeAudioData(ab);
      // Loudness-normalize per seed: source files come from many packs with
      // wildly different perceived loudness. Peak alone doesn't capture that,
      // so measure the loudest ~46ms RMS window and aim it at a fixed target,
      // with a peak ceiling so nothing clips after the gain.
      const win = 2048;
      let peak = 0.001;
      let maxRms = 0.0001;
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const d = buffer.getChannelData(c);
        for (let w = 0; w + win <= d.length; w += win >> 1) {
          let sum = 0;
          for (let i = w; i < w + win; i += 2) {
            const v = d[i];
            sum += v * v;
            const av = Math.abs(v);
            if (av > peak) peak = av;
          }
          const rms = Math.sqrt(sum / (win / 2));
          if (rms > maxRms) maxRms = rms;
        }
        // short buffers (< one window)
        for (let i = 0; i < Math.min(d.length, win); i++) {
          const av = Math.abs(d[i]);
          if (av > peak) peak = av;
        }
      }
      const TARGET_RMS = 0.3;
      const norm = Math.min(Math.max(TARGET_RMS / maxRms, 0.2), 6, 0.95 / peak);
      const entry = { buffer, norm };
      this.cache.set(file, entry);
      return entry;
    } catch (e) {
      console.warn('seed load failed', file, e);
      return null;
    }
  }

  async loadSlots(cfg) {
    const s = cfg.sounds || {};
    const [drone, major, beeps] = await Promise.all([
      s.drone?.on !== false ? this.loadSeed(s.drone?.file) : null,
      s.major?.on !== false ? this.loadSeed(s.major?.file) : null,
      s.beeps?.on !== false ? this.loadSeed(s.beeps?.file) : null,
    ]);
    return {
      drone: { seed: drone, vol: s.drone?.vol ?? 1 },
      major: { seed: major, vol: s.major?.vol ?? 1 },
      beeps: { seed: beeps, vol: s.beeps?.vol ?? 1 },
    };
  }

  // sched: {cues (scaled), duration}; offset: scaled time at audio time at0
  schedule(actx, dest, sched, slots, pitch, at0, offset, soundCues) {
    const nodes = [];
    const base = Math.pow(2, (pitch || 0) / 12);

    const playSlot = (slotName, when, rate, gain, dur = null) => {
      const slot = slots[slotName];
      if (!slot || !slot.seed || when < at0 - 0.01) return;
      const src = actx.createBufferSource();
      src.buffer = slot.seed.buffer;
      src.playbackRate.value = rate;
      const g = actx.createGain();
      g.gain.value = gain * slot.seed.norm * slot.vol;
      src.connect(g).connect(dest);
      src.start(Math.max(when, at0));
      if (dur) src.stop(Math.max(when, at0) + dur);
      nodes.push(src);
    };

    for (const cue of sched.cues) {
      const when = at0 + (cue.t - offset);
      if (when < at0 - 0.05) continue;
      const role = ROLES[cue.kind];
      if (!role) continue;
      const gate = CUE_GATE[cue.kind];
      if (gate && soundCues?.[gate] === false) continue;
      const jitter = cue.kind === 'statusOk'
        ? 1 + (((cue.idx ?? 0) * 37) % 9 - 4) * 0.02
        : 1 + ((Math.floor(cue.t * 13) % 7) - 3) * 0.013;
      playSlot(role.slot, when, base * role.rate * jitter, role.gain, role.rate >= 2 ? 1.2 : null);
    }

    // the elongated power-up drone: seed looped, pitch climbing all video
    const droneSlot = slots.drone;
    if (droneSlot && droneSlot.seed) {
      const start = Math.max(at0, at0 - offset); // scaled t=0
      const end = at0 + (sched.duration - offset);
      if (end > at0 + 0.5) {
        const src = actx.createBufferSource();
        src.buffer = droneSlot.seed.buffer;
        src.loop = true;
        src.playbackRate.setValueAtTime(base * 0.45, start);
        src.playbackRate.linearRampToValueAtTime(base * 1.35, end);
        const filt = actx.createBiquadFilter();
        filt.type = 'lowpass';
        filt.frequency.setValueAtTime(500, start);
        filt.frequency.linearRampToValueAtTime(1600, end);
        const g = actx.createGain();
        const t0 = Math.max(start, at0);
        const lvl = 0.13 * droneSlot.seed.norm * droneSlot.vol;
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.exponentialRampToValueAtTime(Math.max(lvl, 0.001), t0 + 1.5);
        g.gain.setValueAtTime(Math.max(lvl, 0.001), Math.max(end - 1.2, t0 + 0.1));
        g.gain.linearRampToValueAtTime(0.0001, end);
        src.connect(filt).connect(g).connect(dest);
        src.start(t0);
        src.stop(end);
        nodes.push(src);
      }
    }
    return nodes;
  }

  async play(cfg, sched, offset = 0) {
    this.stop();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const slots = await this.loadSlots(cfg);
    this.master = this.ctx.createGain();
    this.master.gain.value = 1.0;
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 6;
    this.master.connect(comp).connect(this.ctx.destination);
    this.liveNodes = this.schedule(this.ctx, this.master, sched, slots, cfg.soundPitch, this.ctx.currentTime + 0.03, offset, cfg.soundCues);
  }

  stop() {
    if (this.master) {
      try { this.master.disconnect(); } catch {}
      this.master = null;
    }
    for (const n of this.liveNodes) { try { n.stop(); } catch {} }
    this.liveNodes = [];
  }

  async previewSeed(file) {
    if (this.ctx.state === 'suspended') this.ctx.resume();
    if (this.previewNode) { try { this.previewNode.stop(); } catch {} }
    const seed = await this.loadSeed(file);
    if (!seed) return;
    const src = this.ctx.createBufferSource();
    src.buffer = seed.buffer;
    const g = this.ctx.createGain();
    g.gain.value = 0.7 * seed.norm;
    src.connect(g).connect(this.ctx.destination);
    src.start();
    this.previewNode = src;
  }

  async renderWav(cfg, sched) {
    const sr = 48000;
    const len = Math.ceil(sched.duration * sr);
    const octx = new OfflineAudioContext(2, len, sr);
    const slots = await this.loadSlots(cfg);
    const master = octx.createGain();
    master.gain.value = 1.0;
    const comp = octx.createDynamicsCompressor();
    comp.threshold.value = -10;
    comp.ratio.value = 6;
    master.connect(comp).connect(octx.destination);
    this.schedule(octx, master, sched, slots, cfg.soundPitch, 0, 0, cfg.soundCues);
    const buf = await octx.startRendering();
    return encodeWav(buf);
  }
}

function encodeWav(abuf) {
  const nCh = abuf.numberOfChannels;
  const sr = abuf.sampleRate;
  const len = abuf.length;
  const bytes = 44 + len * nCh * 2;
  const out = new ArrayBuffer(bytes);
  const dv = new DataView(out);
  const wstr = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  wstr(0, 'RIFF'); dv.setUint32(4, bytes - 8, true); wstr(8, 'WAVE');
  wstr(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true);
  dv.setUint16(22, nCh, true); dv.setUint32(24, sr, true);
  dv.setUint32(28, sr * nCh * 2, true); dv.setUint16(32, nCh * 2, true); dv.setUint16(34, 16, true);
  wstr(36, 'data'); dv.setUint32(40, len * nCh * 2, true);
  const chans = [];
  for (let c = 0; c < nCh; c++) chans.push(abuf.getChannelData(c));
  let o = 44;
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < nCh; c++) {
      const v = Math.max(-1, Math.min(1, chans[c][i]));
      dv.setInt16(o, v * 0x7fff, true);
      o += 2;
    }
  }
  return out;
}