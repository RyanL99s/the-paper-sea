"use strict";
/* The Paper Sea — synthesized sound. No audio files: a koto-ish pluck
   for steps, a chime for cranes, a low gong for the gate, filtered
   noise for waves. Everything is made in the browser, offline. */

window.PaperSea = window.PaperSea || {};

(function (PS) {
  let ctx = null;
  let master = null;
  let enabled = true;
  let stepCount = 0;

  /* A pentatonic ladder so drifting always sounds like music. */
  const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99];

  function ensure() {
    if (ctx) { if (ctx.state === "suspended") ctx.resume(); return true; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    startWaves();
    return true;
  }

  function tone(freq, when, dur, type, gain, slideTo) {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, when);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(gain, when + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    osc.connect(g).connect(master);
    osc.start(when);
    osc.stop(when + dur + 0.05);
  }

  function startWaves() {
    const len = ctx.sampleRate * 3;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 420;
    const g = ctx.createGain();
    g.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.09;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.028;
    lfo.connect(lfoGain).connect(g.gain);
    src.connect(filter).connect(g).connect(master);
    src.start();
    lfo.start();
  }

  const api = {
    unlock() { if (enabled) ensure(); },
    setEnabled(on) {
      enabled = on;
      if (master) master.gain.value = on ? 0.5 : 0;
      if (on) ensure();
    },
    isEnabled() { return enabled; },

    step() {
      if (!enabled || !ensure()) return;
      stepCount++;
      const note = SCALE[(stepCount * 2 + Math.floor(stepCount / 7)) % SCALE.length];
      tone(note, ctx.currentTime, 0.34, "triangle", 0.10);
      tone(note * 2, ctx.currentTime, 0.16, "sine", 0.03);
    },
    bump() {
      if (!enabled || !ensure()) return;
      tone(140, ctx.currentTime, 0.14, "sine", 0.12, 90);
    },
    dash() {
      if (!enabled || !ensure()) return;
      tone(520, ctx.currentTime, 0.3, "sine", 0.08, 980);
    },
    crane() {
      if (!enabled || !ensure()) return;
      const t = ctx.currentTime;
      [659.25, 783.99, 1046.5].forEach((f, i) => tone(f, t + i * 0.09, 0.55, "sine", 0.13));
    },
    gateOpen() {
      if (!enabled || !ensure()) return;
      const t = ctx.currentTime;
      tone(196, t, 1.6, "sine", 0.22);
      tone(294, t + 0.02, 1.3, "sine", 0.12);
      tone(392, t + 0.05, 1.0, "triangle", 0.08);
    },
    whirlpool() {
      if (!enabled || !ensure()) return;
      tone(880, ctx.currentTime, 0.5, "sine", 0.09, 220);
    },
    caught() {
      if (!enabled || !ensure()) return;
      const t = ctx.currentTime;
      tone(330, t, 0.4, "triangle", 0.14, 165);
      tone(220, t + 0.16, 0.5, "triangle", 0.12, 110);
    },
    win() {
      if (!enabled || !ensure()) return;
      const t = ctx.currentTime;
      [523.25, 587.33, 659.25, 783.99, 1046.5].forEach((f, i) =>
        tone(f, t + i * 0.13, 0.8, "triangle", 0.13));
      tone(196, t, 2.0, "sine", 0.16);
    },
  };

  PS.audio = api;
})(window.PaperSea);
