// Draws the instrument panel on one canvas.
const INK = '#22303c', IVORY = '#f3ead7', RED = '#c8372d', KT = 1.94384, FT = 3.28084;
const TAU = Math.PI * 2, rad = d => (d - 90) * Math.PI / 180;

export class Panel {
  constructor(canvas) { this.c = canvas; this.x = canvas.getContext('2d'); this.vsi = 0; this.resize(); }
  resize() {
    const W = innerWidth, small = W < 760 || innerHeight < 500; this.small = small;
    const n = small ? 3 : 5; this.n = n;
    const d = this.d = small ? (W < innerHeight ? Math.min(112, W / 3 - 14) : Math.min(96, (W - 300) / 3 - 8, innerHeight * .23)) : Math.min(148, W / 8, innerHeight * .2), gap = d * .08;
    this.w = n * d + (n + 1) * gap; this.h = d + gap * 2; this.gap = gap;
    const r = Math.min(devicePixelRatio || 1, 2); this.c.width = this.w * r; this.c.height = this.h * r; this.c.style.width = this.w + 'px'; this.c.style.height = this.h + 'px'; this.r = r;
  }
  draw(ac, dt) {
    const x = this.x; x.setTransform(this.r, 0, 0, this.r, 0, 0); x.clearRect(0, 0, this.w, this.h);
    x.fillStyle = '#17384a'; x.beginPath(); x.roundRect(0, 0, this.w, this.h + 40, [this.d * .28, this.d * .28, 0, 0]); x.fill();
    this.vsi += (ac.vel.y * FT * 60 - this.vsi) * Math.min(1, dt * 4);
    const list = this.small ? ['speed', 'attitude', 'alt'] : ['speed', 'attitude', 'alt', 'heading', 'climb'];
    list.forEach((k, i) => { x.save(); x.translate(this.gap + this.d / 2 + i * (this.d + this.gap), this.h / 2); x.scale(this.d / 200, this.d / 200); this[k](x, ac); x.restore(); });
  }
  face(x, label, y = 38) {
    x.fillStyle = IVORY; x.beginPath(); x.arc(0, 0, 98, 0, TAU); x.fill();
    x.fillStyle = INK; x.font = '500 17px Barlow'; x.textAlign = 'center'; x.textBaseline = 'middle'; if (label) x.fillText(label, 0, y);
  }
  tick(x, deg, r0, r1, w = 3) { const a = rad(deg); x.strokeStyle = INK; x.lineWidth = w; x.beginPath(); x.moveTo(Math.cos(a) * r0, Math.sin(a) * r0); x.lineTo(Math.cos(a) * r1, Math.sin(a) * r1); x.stroke(); }
  num(x, t, deg, r, s = 22) { const a = rad(deg); x.fillStyle = INK; x.font = `700 ${s}px B612`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, Math.cos(a) * r, Math.sin(a) * r + 1); }
  hand(x, deg, len, w, col = RED) { x.save(); x.rotate(deg * Math.PI / 180); x.fillStyle = col; x.beginPath(); x.moveTo(-w, 14); x.lineTo(-w * .5, -len); x.lineTo(w * .5, -len); x.lineTo(w, 14); x.fill(); x.fillStyle = INK; x.beginPath(); x.arc(0, 0, 8, 0, TAU); x.fill(); x.restore(); }
  speed(x, ac) {
    const A = k => 30 + Math.max(0, k - 20) / 140 * 300;
    this.face(x, 'hız, knot', -24);
    const arc = (a, b, c, r) => { x.strokeStyle = c; x.lineWidth = 7; x.beginPath(); x.arc(0, 0, r, rad(A(a)), rad(A(b))); x.stroke(); };
    arc(54, 128, '#2f7d5b', 92); arc(128, 158, '#e0a100', 92); arc(42, 85, '#9fb0b5', 84);
    for (let k = 20; k <= 160; k += 10) this.tick(x, A(k), k % 20 ? 78 : 72, 88, k % 20 ? 2 : 4);
    for (let k = 20; k <= 160; k += 20) this.num(x, k, A(k), 55, 19);
    this.hand(x, A(Math.min(165, ac.speed * KT)), 78, 5);
  }
  attitude(x, ac) {
    x.save(); x.beginPath(); x.arc(0, 0, 98, 0, TAU); x.clip(); x.rotate(-ac.bank);
    const y = Math.max(-70, Math.min(70, ac.pitch * 57.3 * 2.4));
    x.fillStyle = '#5b93bd'; x.fillRect(-150, -200, 300, 200 + y); x.fillStyle = '#9a6a46'; x.fillRect(-150, y, 300, 250); x.fillStyle = IVORY; x.fillRect(-150, y - 1.5, 300, 3);
    x.font = '700 14px B612'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const p of [-20, -10, 10, 20]) { const w = Math.abs(p) === 20 ? 32 : 22; x.fillRect(-w, y - p * 2.4 - 1, w * 2, 2); x.fillText(Math.abs(p), w + 13, y - p * 2.4); }
    for (const b of [-60, -30, -20, -10, 0, 10, 20, 30, 60]) { const a = rad(b); x.strokeStyle = IVORY; x.lineWidth = b % 30 ? 2 : 4; x.beginPath(); x.moveTo(Math.cos(a) * 84, Math.sin(a) * 84); x.lineTo(Math.cos(a) * 97, Math.sin(a) * 97); x.stroke(); }
    x.restore();
    x.fillStyle = '#f2b705'; x.beginPath(); x.moveTo(0, -82); x.lineTo(-7, -68); x.lineTo(7, -68); x.fill();
    x.strokeStyle = '#f2b705'; x.lineWidth = 6; x.lineJoin = 'round'; x.beginPath(); x.moveTo(-52, 0); x.lineTo(-20, 0); x.lineTo(-10, 10); x.moveTo(52, 0); x.lineTo(20, 0); x.lineTo(10, 10); x.stroke(); x.fillRect(-3, -3, 6, 6);
  }
  alt(x, ac) {
    const ft = Math.max(0, (ac.pos.y - 1.12) * FT);
    this.face(x, 'irtifa, ft', -30);
    for (let i = 0; i < 50; i++) this.tick(x, i * 7.2, i % 5 ? 88 : 80, 95, i % 5 ? 1.5 : 4);
    for (let i = 0; i < 10; i++) this.num(x, i, i * 36, 66);
    x.fillStyle = INK; x.fillRect(-34, 22, 68, 26); x.fillStyle = IVORY; x.font = '700 18px B612'; x.textAlign = 'center'; x.fillText(Math.round(ft / 10) * 10, 0, 36);
    this.hand(x, ft / 10000 * 360, 44, 8, INK); this.hand(x, (ft % 1000) / 1000 * 360, 78, 4.5);
  }
  heading(x, ac) {
    this.face(x); x.save(); x.rotate(-ac.heading);
    for (let d = 0; d < 360; d += 10) this.tick(x, d, d % 30 ? 86 : 80, 95, d % 30 ? 2 : 4);
    for (let d = 0; d < 360; d += 30) { x.save(); x.rotate(d * Math.PI / 180); x.fillStyle = d % 90 ? INK : RED; x.font = `700 ${d % 90 ? 18 : 24}px B612`; x.textAlign = 'center'; x.fillText({ 0: 'K', 90: 'D', 180: 'G', 270: 'B' }[d] ?? d / 10, 0, -63); x.restore(); }
    x.restore();
    x.fillStyle = RED; x.beginPath(); x.moveTo(0, -40); x.lineTo(6, -18); x.lineTo(30, 2); x.lineTo(30, 9); x.lineTo(5, 3); x.lineTo(4, 24); x.lineTo(12, 32); x.lineTo(-12, 32); x.lineTo(-4, 24); x.lineTo(-5, 3); x.lineTo(-30, 9); x.lineTo(-30, 2); x.lineTo(-6, -18); x.fill();
  }
  climb(x) {
    const A = f => 270 + Math.max(-2000, Math.min(2000, f)) / 2000 * 145;
    this.face(x); x.font = '500 17px Barlow'; x.fillText('tırmanış', 12, -26); x.font = '500 14px Barlow'; x.fillText('×1000 ft/dk', 12, 26);
    for (let f = -2000; f <= 2000; f += 250) this.tick(x, A(f), f % 500 ? 86 : 78, 95, f % 500 ? 2 : 4);
    for (const f of [-2000, -1000, -500, 0, 500, 1000, 2000]) this.num(x, Math.abs(f) === 500 ? '.5' : Math.abs(f / 1000), A(f), 62, 19);
    this.hand(x, A(this.vsi), 78, 5);
  }
}
