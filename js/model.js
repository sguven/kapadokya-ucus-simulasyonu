import * as T from '../vendor/three.module.min.js';

const lam = (c, o = {}) => new T.MeshLambertMaterial({ color: c, ...o });

// High-wing four-seater built from simple solids. Nose points to -z.
export class PlaneModel {
  constructor() {
    const g = this.group = new T.Group();
    const white = lam('#f4ecdc'), red = lam('#c8372d'), dark = lam('#26343c'), glass = lam('#6f9bb0', { transparent: true, opacity: .55 }), metal = lam('#a9adb0');
    const add = (geo, mat, x = 0, y = 0, z = 0, parent = g) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = true; parent.add(m); return m; };
    // Fuselage: rounded sections skinned nose to tail. [z, halfWidth, bottom, top]
    const sec = [[-2.45, .3, -.3, .22], [-2.35, .44, -.42, .3], [-1.3, .54, -.5, .38], [-.95, .56, -.52, .42], [.9, .56, -.5, .46], [1.7, .4, -.34, .42], [4.4, .1, .06, .36], [4.75, .03, .16, .32]];
    const pos = [], idx = [], K = 16;
    for (const [z, w, b, t] of sec) for (let k = 0; k < K; k++) {
      const a = k / K * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), sq = v => Math.sign(v) * Math.abs(v) ** .62;
      pos.push(sq(c) * w, (b + t) / 2 + sq(s) * (t - b) / 2, z);
    }
    for (let i = 0; i < sec.length - 1; i++) for (let k = 0; k < K; k++) { const a = i * K + k, b = i * K + (k + 1) % K; idx.push(a, b, a + K, b, b + K, a + K); }
    for (const [o, flip] of [[0, 0], [(sec.length - 1) * K, 1]]) for (let k = 1; k < K - 1; k++) idx.push(o, o + (flip ? k : k + 1), o + (flip ? k + 1 : k));
    const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); fg.setIndex(idx); fg.computeVertexNormals();
    this.body = add(fg, lam('#f4ecdc', { side: T.DoubleSide }));
    for (const s of [-1, 1]) { const st = add(new T.BoxGeometry(.02, .13, 3.1), red, s * .555, .02, -.05); st.castShadow = false; }
    // Cabin
    const cab = this.cabin = new T.Group(); g.add(cab);
    const cg = new T.CylinderGeometry(.66, .8, .56, 4, 1).rotateY(Math.PI / 4); cg.scale(1, 1, 1.5);
    add(cg, glass, 0, .7, .05, cab);
    for (const [x, z] of [[-.5, -.78], [.5, -.78], [-.5, .1], [.5, .1], [-.48, .84], [.48, .84]]) add(new T.BoxGeometry(.05, .6, .05), white, x, .7, z, cab);
    // Wing with separate ailerons and flaps
    const w = this.wing = new T.Group(); w.position.set(0, 1.02, -.1); g.add(w);
    const foil = (span, chord, th, z) => { const b = new T.CylinderGeometry(1, 1, span, 12).rotateZ(Math.PI / 2); b.scale(1, th / 2, chord / 2); b.translate(0, 0, z); return b; };
    add(foil(11, 1.3, .17, 0), white, 0, 0, 0, w);
    for (const s of [-1, 1]) { add(foil(.9, 1.34, .19, 0), red, s * 5.08, 0, 0, w); }
    const hinge = (geo, mat, x, y, z, parent) => { const h = new T.Group(); h.position.set(x, y, z); parent.add(h); add(geo, mat, 0, 0, geo.boundingBox?.max.z ?? 0, h); return h; };
    const flat = (a, b, c) => { const q = new T.BoxGeometry(a, b, c); q.translate(0, 0, c / 2); return q; };
    this.ailerons = [-1, 1].map(s => hinge(flat(2.4, .05, .36), white, s * 3.9, 0, .52, w));
    this.flaps = [-1, 1].map(s => hinge(flat(2, .05, .4), white, s * 1.65, 0, .52, w));
    for (const s of [-1, 1]) {
      const a = new T.Vector3(s * .5, -.4, -.1), b = new T.Vector3(s * 2.7, .96, -.15), d = b.clone().sub(a);
      const m = add(new T.CylinderGeometry(.045, .045, d.length(), 6), white, ...a.clone().add(b).multiplyScalar(.5).toArray()); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize());
    }
    // Tail
    add(foil(3.4, .8, .08, 0), white, 0, .28, 4.25); this.elevator = hinge(flat(3.3, .04, .4), red, 0, .28, 4.6, g);
    const fin = new T.Shape(); fin.moveTo(-3.3, .3); fin.lineTo(-4.1, 1.75); fin.lineTo(-4.55, 1.75); fin.lineTo(-4.6, .2);
    add(new T.ExtrudeGeometry(fin, { depth: .07, bevelEnabled: false }).rotateY(Math.PI / 2), red, -.035, 0, 0);
    this.rudder = new T.Group(); this.rudder.position.set(0, 0, 4.58); g.add(this.rudder); add(new T.BoxGeometry(.05, 1.45, .36), white, 0, 1.02, .18, this.rudder);
    // Gear
    const wheel = (x, y, z, r) => { add(new T.CylinderGeometry(r, r, .15, 14).rotateZ(Math.PI / 2), dark, x, y, z); add(new T.CylinderGeometry(r * .45, r * .45, .17, 10).rotateZ(Math.PI / 2), metal, x, y, z); };
    wheel(-1.3, -.98, .55, .22); wheel(1.3, -.98, .55, .22); wheel(0, -1, -1.35, .2);
    for (const s of [-1, 1]) { const m = add(new T.BoxGeometry(1.05, .06, .16), white, s * .86, -.68, .5); m.rotation.z = -s * .62; }
    add(new T.CylinderGeometry(.04, .04, .7, 6), metal, 0, -.72, -1.35);
    // Propeller
    add(new T.ConeGeometry(.2, .42, 14).rotateX(-Math.PI / 2), red, 0, -.04, -2.62);
    this.prop = new T.Group(); this.prop.position.set(0, -.04, -2.6); g.add(this.prop); add(new T.BoxGeometry(1.9, .13, .04), dark, 0, 0, 0, this.prop);
    this.disc = new T.Mesh(new T.CircleGeometry(.95, 32), new T.MeshBasicMaterial({ color: '#33383a', transparent: true, opacity: .16, side: T.DoubleSide, depthWrite: false })); this.disc.position.copy(this.prop.position); g.add(this.disc);
  }
  update(ac, dt) {
    const s = ac.surf;
    this.ailerons[0].rotation.x = s.aileron * .38; this.ailerons[1].rotation.x = -s.aileron * .38;
    this.elevator.rotation.x = -s.elevator * .42; this.rudder.rotation.y = s.rudder * .42;
    for (const f of this.flaps) f.rotation.x = ac.flaps * .6;
    const on = !ac.crashed; this.prop.rotation.z += on ? (12 + ac.engine * 45) * dt : 0;
    this.prop.children[0].visible = !on || ac.engine < .35; this.disc.visible = on;
  }
  cockpit(on) { this.cabin.visible = !on; }
}
