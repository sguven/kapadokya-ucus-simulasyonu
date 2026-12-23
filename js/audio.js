// Engine, wind, stall horn and touchdown sounds, all synthesised.
export class Sound {
  constructor() { this.on = true; }
  start() {
    if (this.ctx) { this.ctx.resume(); return; }
    const A = window.AudioContext || window.webkitAudioContext; if (!A) return;
    const c = this.ctx = new A(); this.out = c.createGain(); this.out.gain.value = 0; this.out.connect(c.destination);
    const osc = (type, vol, to) => { const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = vol; o.connect(g).connect(to); o.start(); return o; };
    this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.eng = c.createGain(); this.lp.connect(this.eng).connect(this.out);
    this.o = [osc('sawtooth', .5, this.lp), osc('square', .25, this.lp), osc('sine', .6, this.lp)];
    const b = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.noise = b; const n = c.createBufferSource(); n.buffer = b; n.loop = true;
    this.bp = c.createBiquadFilter(); this.bp.type = 'bandpass'; this.bp.Q.value = .5; this.wind = c.createGain(); n.connect(this.bp).connect(this.wind).connect(this.out); n.start();
    this.horn = c.createGain(); this.horn.gain.value = 0; this.horn.connect(this.out); osc('square', .12, this.horn).frequency.value = 780;
  }
  update(ac, active) {
    if (!this.ctx) return; const t = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, .08);
    set(this.out.gain, this.on && active ? .5 : 0);
    const f = 32 + ac.engine * 52 + ac.speed * .12; set(this.o[0].frequency, f); set(this.o[1].frequency, f * 1.505); set(this.o[2].frequency, f * .5);
    set(this.lp.frequency, 220 + ac.engine * 900); set(this.eng.gain, ac.crashed ? 0 : .12 + ac.engine * .22);
    set(this.bp.frequency, 250 + ac.speed * 12); set(this.wind.gain, Math.min(.35, (ac.speed / 70) ** 2 * .22)); set(this.horn.gain, ac.stalled && !ac.crashed ? 1 : 0);
  }
  burst(freq, vol, len) {
    if (!this.ctx || !this.on) return; const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = freq; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + len); s.connect(f).connect(g).connect(this.out); s.start(); s.stop(c.currentTime + len);
  }
  chirp() { this.burst(1900, .7, .25); }
  boom() { this.burst(110, 2.5, 1.2); }
  chime() { if (!this.ctx || !this.on) return; const c = this.ctx; [660, 990].forEach((f, i) => { const o = c.createOscillator(), g = c.createGain(), t = c.currentTime + i * .09; o.frequency.value = f; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.3, t + .02); g.gain.exponentialRampToValueAtTime(.001, t + .45); o.connect(g).connect(this.out); o.start(t); o.stop(t + .5); }); }
}
