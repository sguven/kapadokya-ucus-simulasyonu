// Six-degree-of-freedom flight model based on published Cessna 172 stability derivatives.
// Body axes follow three.js: +x right wing, +y up, -z nose.
import { Vector3, Quaternion } from '../vendor/three.module.min.js';

const G = 9.81, MASS = 1043, S = 16.2, B = 11, C = 1.49;
const IX = 1285, IY = 1825, IZ = 2667; // roll, pitch, yaw
const D2R = Math.PI / 180;
const MAX = { elevator: 0.32, aileron: 0.3, rudder: 0.35 };

const WHEELS = [
  { p: new Vector3(0, -1.2, -1.35), nose: true },
  { p: new Vector3(-1.3, -1.2, 0.55) },
  { p: new Vector3(1.3, -1.2, 0.55) },
  { p: new Vector3(0, -0.3, 4.6), skid: true }, // tail skid: over-rotating scrapes instead of crashing
];
const HULL = [
  { p: new Vector3(-5.5, 0.95, -0.2), part: 'Sol kanat yere çarptı.' },
  { p: new Vector3(5.5, 0.95, -0.2), part: 'Sağ kanat yere çarptı.' },
  { p: new Vector3(0, -0.45, -2.6), part: 'Burun yere çarptı.' },
  { p: new Vector3(0, 0.15, 4.7), part: 'Kuyruk yere çarptı.' },
  { p: new Vector3(0, 1.1, 0), part: 'Uçak ters döndü.' },
];
export const GEAR_HEIGHT = 1.12;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

export class Aircraft {
  // ground: { height(x,z), onRunway(x,z) }
  constructor(ground) {
    this.ground = ground;
    this.pos = new Vector3(); this.vel = new Vector3();
    this.quat = new Quaternion(); this.rate = new Vector3();
    this.input = { pitch: 0, roll: 0, yaw: 0, throttle: 0, flaps: 0, brake: 0 };
    this.assist = true;
    this.turbulence = 0;
    this.reset({ x: 0, z: 0, heading: 0 });
  }

  reset({ x, z, heading = 0, altitude = null, speed = 0, throttle = 0, flaps = 0 }) {
    const g = this.ground.height(x, z);
    this.pos.set(x, altitude === null ? g + GEAR_HEIGHT : altitude, z);
    this.quat.setFromAxisAngle(new Vector3(0, 1, 0), -heading * D2R);
    this.vel.set(0, 0, -speed).applyQuaternion(this.quat);
    this.rate.set(0, 0, 0);
    Object.assign(this.input, { pitch: 0, roll: 0, yaw: 0, throttle, flaps, brake: 0 });
    this.engine = throttle; this.flaps = flaps; this.trim = 0;
    this.surf = { elevator: 0, aileron: 0, rudder: 0 };
    this.integral = 0; this.pitchRef = null; this.bankRef = null;
    this.crashed = null; this.time = 0;
    this.airTime = altitude === null ? 0 : 10;
    this.touchdown = null; this.alpha = 0; this.beta = 0; this.load = 1;
    this.wheels = altitude === null ? 3 : 0;
    this.updateDerived();
  }

  updateDerived() {
    const f = new Vector3(0, 0, -1).applyQuaternion(this.quat);
    const r = new Vector3(1, 0, 0).applyQuaternion(this.quat);
    const u = new Vector3(0, 1, 0).applyQuaternion(this.quat);
    this.pitch = Math.asin(clamp(f.y, -1, 1));
    this.heading = (Math.atan2(f.x, -f.z) + Math.PI * 2) % (Math.PI * 2);
    this.bank = Math.atan2(-r.y, u.y);
    this.speed = this.vel.length();
    this.agl = this.pos.y - this.ground.height(this.pos.x, this.pos.z) - GEAR_HEIGHT;
    this.stalled = this.agl > 1 && Math.abs(this.alpha) > 14.5 * D2R;
  }

  // Turns stick position into control-surface deflection (-1..1).
  controls(dt) {
    const i = this.input, s = this.surf;
    let e = i.pitch + this.trim, a = i.roll, r = i.yaw;
    if (this.assist && this.wheels === 0) {
      const q = this.rate.x, p = -this.rate.z, V = Math.max(this.speed, 15);
      const turn = clamp(G * Math.tan(clamp(this.bank, -1.1, 1.1)) * Math.sin(this.bank) / V, 0, 0.35);
      let qT;
      if (Math.abs(i.pitch) > 0.03) { qT = i.pitch * 0.4 + turn; this.pitchRef = null; }
      else {
        if (this.pitchRef === null) this.pitchRef = this.pitch + q * 0.15;
        qT = clamp((this.pitchRef - this.pitch) * 1.6, -0.3, 0.3) + turn;
      }
      qT = Math.min(qT, (10.5 * D2R - this.alpha) * 3, (35 * D2R - this.pitch) * 2);
      if (this.agl < 5) qT = Math.min(qT, (10 * D2R - this.pitch) * 3);
      qT = Math.max(qT, (-35 * D2R - this.pitch) * 2);
      this.integral = clamp(this.integral + (qT - q) * 1.6 * dt, -0.9, 0.9);
      e = (qT - q) * 1.4 + this.integral;

      const lim = 60 * D2R;
      let pT;
      if (Math.abs(i.roll) > 0.03) {
        pT = i.roll * 1.1; this.bankRef = null;
        pT = clamp(pT, (-lim - this.bank) * 2.5, (lim - this.bank) * 2.5);
      } else {
        if (this.bankRef === null) {
          this.bankRef = clamp(this.bank + p * 0.2, -lim, lim);
          if (Math.abs(this.bankRef) < 9 * D2R) this.bankRef = 0;
        }
        pT = clamp((this.bankRef - this.bank) * 2, -0.8, 0.8);
      }
      a = (pT - p) * 1.1;
      r = i.yaw * 0.7 + this.beta * 3;
    } else {
      if (this.assist) e = Math.min(e, (9 * D2R - this.pitch) * 8 - this.rate.x * 2);
      this.integral = 0; this.pitchRef = this.bankRef = null; }
    const k = 1 - Math.exp(-dt * 18);
    s.elevator += (clamp(e, -1, 1) - s.elevator) * k;
    s.aileron += (clamp(a, -1, 1) - s.aileron) * k;
    s.rudder += (clamp(r, -1, 1) - s.rudder) * k;
  }

  step(dt) {
    if (this.crashed) return;
    this.time += dt;
    const i = this.input;
    this.engine += (i.throttle - this.engine) * (1 - Math.exp(-dt * 1.8));
    this.flaps += clamp(i.flaps - this.flaps, -dt * 0.25, dt * 0.25);
    this.controls(dt);

    const inv = this.quat.clone().invert();
    const air = this.vel.clone();
    if (this.turbulence && this.wheels === 0) {
      const t = this.time, k = this.turbulence;
      air.x += k * (Math.sin(t * 1.3) + Math.sin(t * 2.9 + 1)) * 0.5;
      air.y += k * (Math.sin(t * 1.7 + 2) + Math.sin(t * 3.7)) * 0.6;
    }
    const vb = air.applyQuaternion(inv);
    const u = -vb.z, V = Math.max(vb.length(), 0.01);
    const alpha = this.alpha = V > 3 ? Math.atan2(-vb.y, u) : 0;
    const beta = this.beta = V > 3 ? Math.asin(clamp(vb.x / V, -1, 1)) : 0;
    const rho = 1.11 * Math.exp(-this.pos.y / 9000);
    const qS = 0.5 * rho * V * V * S;
    const fl = this.flaps;

    // Lift: linear range blended into flat-plate behaviour past the stall.
    const st = smooth(14.5 * D2R, 20 * D2R, Math.abs(alpha));
    const cl = (0.31 + 5.1 * alpha + 0.65 * fl) * (1 - st) + 1.1 * Math.sin(2 * alpha) * st;
    const span = clamp(this.agl / B, 0.05, 1);
    const ge = 1 - 0.5 * Math.exp(-3 * span);
    const cd = 0.031 + 0.055 * cl * cl * ge + 0.055 * fl + 1.3 * Math.sin(alpha) ** 2 * st + 0.4 * beta * beta;
    const L = qS * cl, D = qS * cd;
    const thrust = Math.min(2900 * this.engine, 96000 * this.engine / V);
    this.load = L / (MASS * G);

    const F = new Vector3(
      qS * -0.31 * beta,
      L * Math.cos(alpha) + D * Math.sin(alpha),
      -(thrust + L * Math.sin(alpha) - D * Math.cos(alpha)),
    );

    const p = -this.rate.z, q = this.rate.x, r = -this.rate.y;
    const h = 1 / (2 * Math.max(V, 12));
    const sf = this.surf;
    const cRoll = -0.089 * beta - 0.47 * p * B * h + 0.096 * r * B * h + 0.178 * sf.aileron * MAX.aileron;
    const cPitch = 0.026 - 0.89 * alpha - 12.4 * q * C * h + 1.28 * sf.elevator * MAX.elevator - 0.03 * fl;
    const cYaw = 0.065 * beta - 0.03 * p * B * h - 0.099 * r * B * h
      + 0.0657 * sf.rudder * MAX.rudder * 1.6 - 0.02 * sf.aileron * MAX.aileron;
    const T = new Vector3(qS * C * cPitch, -qS * B * cYaw, -qS * B * cRoll);

    this.gear(F, T, inv);

    // Integrate (semi-implicit Euler).
    const acc = F.applyQuaternion(this.quat).multiplyScalar(1 / MASS);
    acc.y -= G;
    this.vel.addScaledVector(acc, dt);
    this.pos.addScaledVector(this.vel, dt);

    const w = this.rate, Iw = new Vector3(IY * w.x, IZ * w.y, IX * w.z);
    T.sub(w.clone().cross(Iw));
    w.x += T.x / IY * dt; w.y += T.y / IZ * dt; w.z += T.z / IX * dt;
    const a = w.length();
    if (a > 1e-7) this.quat.multiply(new Quaternion().setFromAxisAngle(w.clone().multiplyScalar(1 / a), a * dt)).normalize();

    this.updateDerived();
    if (this.wheels === 0) this.airTime += dt;
    for (const { p: hp, part } of HULL) {
      const wp = hp.clone().applyQuaternion(this.quat).add(this.pos);
      if (wp.y < this.ground.height(wp.x, wp.z)) { this.crash(part); break; }
    }
  }

  gear(F, T, inv) {
    let touching = 0;
    const down = new Vector3(0, 1, 0).applyQuaternion(inv);
    for (const { p, nose, skid } of WHEELS) {
      const arm = p.clone().applyQuaternion(this.quat);
      const wx = arm.x + this.pos.x, wz = arm.z + this.pos.z;
      const depth = this.ground.height(wx, wz) - (arm.y + this.pos.y);
      if (depth <= 0) continue;
      if (!skid) touching++;
      const vw = this.rate.clone().cross(p).applyQuaternion(this.quat).add(this.vel);
      const paved = this.ground.onRunway(wx, wz);
      if (this.wheels === 0 && this.airTime > 2) {
        this.touchdown = { sink: -this.vel.y, x: this.pos.x, z: this.pos.z, paved, speed: this.speed, bank: this.bank };
        this.airTime = 0;
        if (this.touchdown.sink > 5) { this.crash('Çok sert indin, iniş takımı kırıldı.'); return; }
      }
      const N = clamp(depth * 45000 - vw.y * 6000, 0, 60000);
      const steer = nose ? this.input.yaw * 0.45 / (1 + this.speed * 0.12) : 0;
      const yaw = this.heading + steer;
      const fx = Math.sin(yaw), fz = -Math.cos(yaw);
      const vf = vw.x * fx + vw.z * fz, vs = vw.x * -fz + vw.z * fx;
      const mu = (paved ? 0.02 : 0.06) + (skid ? 0.3 : nose ? 0 : 0.45 * this.input.brake);
      const ff = clamp(-vf * 3000, -mu * N, mu * N), fs = clamp(-vs * 3000, -0.8 * N, 0.8 * N);
      const f = new Vector3(ff * fx - fs * fz, N, ff * fz + fs * fx).applyQuaternion(inv);
      F.add(f); T.add(p.clone().cross(f));
    }
    if (touching) this.airTime = 0;
    this.wheels = touching;
  }

  crash(reason) { if (!this.crashed) this.crashed = reason; }
}
