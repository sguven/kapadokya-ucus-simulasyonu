// Keyboard, touch and gamepad merged into one set of pilot inputs.
const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export class Input {
  constructor(onAction) {
    this.keys = new Set(); this.stick = { x: 0, y: 0 }; this.invert = false; this.touchBrake = false; this.touchThrottle = null; this.pad = {};
    const act = { KeyC: 'camera', KeyP: 'pause', Escape: 'pause', Enter: 'restart', KeyM: 'mute', KeyG: 'flaps', KeyV: 'flapsUp', KeyH: 'help' };
    addEventListener('keydown', e => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (/^(Arrow|Space|Page)/.test(e.code) && !(e.target instanceof HTMLButtonElement) && !(e.target instanceof HTMLInputElement)) e.preventDefault();
      if (!e.repeat && act[e.code]) onAction(act[e.code], e);
      this.keys.add(e.code);
    });
    addEventListener('keyup', e => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    this.onAction = onAction; this.touch();
  }
  touch() {
    const pad = document.getElementById('stick'), knob = pad.firstElementChild, thr = document.getElementById('throttle');
    const move = e => { const r = pad.getBoundingClientRect(), R = r.width / 2; let x = (e.clientX - r.left - R) / R, y = (e.clientY - r.top - R) / R; const l = Math.max(1, Math.hypot(x, y)); this.stick.x = x / l; this.stick.y = y / l; knob.style.transform = `translate(${this.stick.x * R * .6}px,${this.stick.y * R * .6}px)`; };
    pad.addEventListener('pointerdown', e => { pad.setPointerCapture(e.pointerId); move(e); });
    pad.addEventListener('pointermove', e => { if (pad.hasPointerCapture(e.pointerId)) move(e); });
    const end = () => { this.stick.x = this.stick.y = 0; knob.style.transform = ''; };
    pad.addEventListener('pointerup', end); pad.addEventListener('pointercancel', end);
    thr.addEventListener('input', () => { this.touchThrottle = +thr.value / 100; });
    const br = document.getElementById('brake');
    br.addEventListener('pointerdown', () => { this.touchBrake = true; });
    for (const t of ['pointerup', 'pointercancel', 'pointerleave']) br.addEventListener(t, () => { this.touchBrake = false; });
  }
  update(dt, i) {
    const k = c => this.keys.has(c) ? 1 : 0;
    let roll = (k('ArrowRight') || k('KeyD')) - (k('ArrowLeft') || k('KeyA'));
    let pitch = (k('ArrowDown') || k('KeyS')) - (k('ArrowUp') || k('KeyW'));
    let yaw = k('KeyE') - k('KeyQ'), brake = k('Space') || (this.touchBrake ? 1 : 0), thr = (k('KeyR') || k('PageUp')) - (k('KeyF') || k('PageDown'));
    let direct = false;
    if (this.stick.x || this.stick.y) { roll = this.stick.x * Math.abs(this.stick.x) ** .5; pitch = this.stick.y * Math.abs(this.stick.y) ** .5; direct = true; }
    const gp = [...(navigator.getGamepads?.() || [])].find(g => g && g.mapping === 'standard');
    if (gp) {
      const dz = v => Math.abs(v) < .12 ? 0 : v; const x = dz(gp.axes[0]), y = dz(gp.axes[1]);
      if (x || y) { roll = x; pitch = y; direct = true; }
      yaw = yaw || dz(gp.axes[2]); thr = thr || gp.buttons[7].value - gp.buttons[6].value; brake = brake || +gp.buttons[0].pressed;
      for (const [b, a] of [[3, 'camera'], [2, 'flaps'], [9, 'pause']]) { const d = gp.buttons[b].pressed; if (d && !this.pad[b]) this.onAction(a); this.pad[b] = d; }
    }
    if (this.invert) pitch = -pitch;
    const rate = direct ? 14 : 4.5, ease = (c, t) => { const n = c + (t - c) * (1 - Math.exp(-dt * (t === 0 ? 9 : rate))); return Math.abs(n) < .004 && t === 0 ? 0 : n; };
    i.roll = ease(i.roll, roll); i.pitch = ease(i.pitch, pitch); i.yaw = ease(i.yaw, yaw); i.brake = brake;
    if (this.touchThrottle !== null) { i.throttle = this.touchThrottle; this.touchThrottle = null; }
    i.throttle = clamp(i.throttle + thr * dt * .55, 0, 1);
  }
}
