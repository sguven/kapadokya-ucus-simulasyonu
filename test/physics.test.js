import test from 'node:test';
import assert from 'node:assert/strict';
import { Aircraft } from '../js/physics.js';
import { height, onRunway } from '../js/terrain.js';
import { makeGates, passed } from '../js/course.js';

const KT = 1.94384, DEG = 180 / Math.PI, dt = 1 / 120;
const flat = { height: () => 0, onRunway: () => true };
const run = (ac, s, f = () => {}) => { for (let t = 0; t < s && !ac.crashed; t += dt) { f(ac, t); ac.step(dt); } };

test('sits still on its wheels', () => {
  const ac = new Aircraft(flat); run(ac, 10);
  assert.equal(ac.crashed, null); assert.equal(ac.wheels, 3);
  assert.ok(ac.speed < 0.05 && Math.hypot(ac.pos.x, ac.pos.z) < 0.5, `v=${ac.speed}`);
});

for (const assist of [true, false]) test(`takes off within the runway, assist=${assist}`, () => {
  const ac = new Aircraft({ height, onRunway }); ac.assist = assist;
  ac.reset({ x: 0, z: 700 }); let lift = null;
  run(ac, 40, a => {
    a.input.throttle = 1;
    a.input.pitch = a.wheels ? (a.speed * KT > 55 ? 0.5 : 0) : (assist ? (a.pitch * DEG < 7 ? 0.3 : 0) : (7 / DEG - a.pitch) * 2 - a.rate.x);
    if (!a.wheels && lift === null) lift = 700 - a.pos.z;
  });
  assert.equal(ac.crashed, null); assert.ok(lift > 150 && lift < 700, `roll=${lift}`);
  assert.ok(ac.agl > 40, `agl=${ac.agl}`);
});

for (const assist of [true, false]) test(`full back stick at rotation is survivable, assist=${assist}`, () => {
  const ac = new Aircraft({ height, onRunway }); ac.assist = assist; ac.reset({ x: 0, z: 690 });
  let top = 0;
  run(ac, 24, a => { a.input.throttle = 1; a.input.pitch = a.speed * KT > 55 && (assist || a.agl < 3) ? 1 : 0; top = Math.max(top, a.agl); });
  assert.equal(ac.crashed, null); assert.ok(top > 5, `top=${top}`);
});

test('cruise speed is near a real C172 (110-140 kt)', () => {
  const ac = new Aircraft(flat); ac.reset({ x: 0, z: 0, altitude: 600, speed: 55, throttle: 1 });
  run(ac, 120, a => { a.input.pitch = Math.max(-1, Math.min(1, ((600 - a.pos.y) * .004 - a.vel.y * .03))); });
  assert.ok(ac.speed * KT > 110 && ac.speed * KT < 140, `${ac.speed * KT}`);
});

test('assist holds a banked turn without spiralling', () => {
  const ac = new Aircraft(flat); ac.reset({ x: 0, z: 0, altitude: 800, speed: 55, throttle: .8 });
  run(ac, 60, (a, t) => { a.input.roll = t < 0.7 ? 1 : 0; });
  assert.ok(ac.bank * DEG > 15 && ac.bank * DEG < 60, `bank=${ac.bank * DEG}`);
  assert.ok(Math.abs(ac.pos.y - 800) < 250, `y=${ac.pos.y}`);
});

test('stalls when unassisted and held nose-high at idle; assist prevents it', () => {
  for (const assist of [false, true]) {
    const ac = new Aircraft(flat); ac.assist = assist; ac.reset({ x: 0, z: 0, altitude: 1500, speed: 45 });
    let st = false; run(ac, 25, a => { a.input.pitch = 1; st ||= a.stalled; });
    assert.equal(st, !assist);
  }
});

test('hard impact crashes', () => {
  const ac = new Aircraft(flat); ac.reset({ x: 0, z: 0, altitude: 60, speed: 45 });
  run(ac, 30, a => { a.input.pitch = -0.6; }); assert.ok(ac.crashed);
});

// Steers by the same stick input a player has.
function steer(a, tx, ty, tz) {
  const dx = tx - a.pos.x, dz = tz - a.pos.z;
  let e = Math.atan2(dx, -dz) - a.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
  const bank = Math.max(-.7, Math.min(.7, e * 1.6));
  a.input.roll = Math.max(-1, Math.min(1, (bank - a.bank) * 2)) || 0;
  const gamma = Math.max(-.12, Math.min(.12, (ty - a.pos.y) / Math.max(150, Math.hypot(dx, dz))));
  a.input.pitch = Math.max(-1, Math.min(1, (gamma - a.vel.y / Math.max(20, a.speed)) * 3));
}

test('landing scenario ends stopped on the runway', () => {
  const ac = new Aircraft({ height, onRunway });
  ac.reset({ x: 0, z: 4200, altitude: 190, speed: 38, throttle: .4, flaps: 1 });
  run(ac, 200, a => {
    if (a.wheels || a.touchdown) { a.input.throttle = 0; a.input.brake = 1; a.input.pitch = 0; a.input.roll = 0; return; }
    const d = a.pos.z - 500;
    a.input.throttle = a.agl < 4 ? 0 : Math.max(0, Math.min(1, .45 + (34 - a.speed) * .1));
    if (a.agl < 9) { a.input.roll = -a.bank; a.input.pitch = Math.max(-.6, Math.min(.8, (-0.7 - a.vel.y) * .4)); }
    else steer(a, 0, Math.max(0, d - 300) * .052, a.pos.z - 400);
  });
  assert.equal(ac.crashed, null); assert.ok(ac.touchdown, 'touched down');
  assert.ok(ac.touchdown.paved && ac.speed < 1, `v=${ac.speed} z=${ac.pos.z}`);
  assert.ok(ac.touchdown.sink < 3, `sink=${ac.touchdown.sink}`);
});

test('balloon tour is flyable gate by gate', () => {
  const ac = new Aircraft({ height, onRunway }), gates = makeGates(); let n = 0;
  ac.reset({ x: 0, z: 700 });
  const prev = ac.pos.clone();
  run(ac, 420, a => {
    if (n < gates.length && passed(gates[n], prev, a.pos)) n++;
    prev.copy(a.pos); if (n === gates.length) return;
    a.input.throttle = 1;
    if (a.wheels) a.input.pitch = a.speed * KT > 58 ? .5 : 0; else steer(a, gates[n].x, gates[n].y, gates[n].z);
  });
  assert.equal(n, gates.length, `gates=${n} crash=${ac.crashed} pos=${ac.pos.toArray().map(Math.round)}`);
});
