import * as T from '../vendor/three.module.min.js';
import { Aircraft } from './physics.js';
import { height, onRunway } from './terrain.js';
import { makeGates, passed, GATE_RADIUS } from './course.js';
import { World } from './world.js';
import { PlaneModel } from './model.js';
import { Panel } from './hud.js';
import { Sound } from './audio.js';
import { Input } from './input.js';

const $ = id => document.getElementById(id);
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem('kus.' + k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem('kus.' + k, JSON.stringify(v)); } catch { /* private mode */ } } };
const fmt = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const STEP = 1 / 120, KT = 1.94384;

let renderer;
try { renderer = new T.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' }); }
catch { $('nogl').hidden = false; $('menu').hidden = true; throw new Error('WebGL yok'); }
renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
renderer.shadowMap.enabled = true;
await Promise.all([document.fonts.load('700 20px B612'), document.fonts.load('500 20px Barlow', 'ış')]).catch(() => {});

const scene = new T.Scene(), camera = new T.PerspectiveCamera(60, 1, .3, 60000);
const gates = makeGates(), world = new World(scene, gates), plane = new PlaneModel(); scene.add(plane.group);
const ac = new Aircraft({ height, onRunway }), panel = new Panel($('panel')), sound = new Sound();
const rings = gates.map(g => {
  const m = new T.Mesh(new T.TorusGeometry(GATE_RADIUS, 1.5, 10, 56), new T.MeshBasicMaterial({ color: '#f2b705', fog: false, transparent: true }));
  m.position.set(g.x, g.y, g.z); m.rotation.y = Math.atan2(g.dx, g.dz); m.visible = false; scene.add(m); return m;
});

const MISSIONS = {
  serbest: { start: { x: 0, z: 690 }, tip: 'Gazı sonuna kadar aç (R). Hız 55 knot olunca aşağı oku basılı tut.', touch: 'Gazı yukarı it. Hız 55 knot olunca kolu kendine çek.' },
  tur: { start: { x: 0, z: 690 }, tip: 'Kalk ve sarı halkalardan sırayla geç. Süre tekerlek yerden kesilince başlar.' },
  inis: { start: { x: 0, z: 4300, altitude: 200, speed: 38, throttle: .42, flaps: 2 / 3 }, tip: 'Pist tam önünde. Soldaki dört ışıktan ikisi beyaz, ikisi kırmızıysa doğru süzülüştesin.' },
};
let mode = 'menu', mission = 'serbest', paused = false, camMode = 0, gate = 0, tourTime = 0, tourOn = false, ended = false, acc = 0, clock = 0, msgUntil = 0;
const prevPos = new T.Vector3(), prevQuat = new T.Quaternion(), gatePrev = new T.Vector3(), rPos = new T.Vector3(), rQuat = new T.Quaternion(), camPos = new T.Vector3(), camDir = new T.Vector3(0, 0, -1), towerPos = new T.Vector3();

const say = (t, s = 5) => { $('msg').textContent = t; $('msg').hidden = false; msgUntil = clock + s; };
const show = id => { for (const p of ['menu', 'pause', 'result']) $(p).hidden = p !== id; document.body.classList.toggle('flying', id === null); };

function start(name) {
  mission = name; mode = 'fly'; paused = false; ended = false; gate = 0; tourTime = 0; tourOn = false; acc = 0;
  ac.assist = $('assist').checked; ac.turbulence = ac.assist ? .25 : 1;
  ac.reset(MISSIONS[name].start); prevPos.copy(ac.pos); prevQuat.copy(ac.quat); gatePrev.copy(ac.pos);
  camDir.set(0, 0, -1); camPos.copy(ac.pos).add(new T.Vector3(0, 3, 14)); towerPos.set(1e9, 0, 0);
  rings.forEach((r, i) => { r.visible = name === 'tur' && i < 3; }); plane.group.visible = true;
  document.activeElement?.blur(); show(null); sound.start();
  const touch = matchMedia('(pointer: coarse)').matches; say((touch && MISSIONS[name].touch) || MISSIONS[name].tip, 10);
}
function pause(on) { if (mode !== 'fly' || ended) return; paused = on; show(on ? 'pause' : null); if (on) $('resume').focus(); }
function menu() { mode = 'menu'; paused = false; ac.reset({ x: 0, z: 690 }); prevPos.copy(ac.pos); prevQuat.copy(ac.quat); rings.forEach(r => { r.visible = false; }); $('msg').hidden = true; best(); show('menu'); }
function best() {
  const t = store.get('tur'), l = store.get('inis');
  $('best-tur').textContent = t ? `En iyi süren ${fmt(t)}` : ''; $('best-inis').textContent = l ? `En iyi puanın ${l}` : '';
}
function result(title, lines) {
  ended = true; input.touchBrake = false; $('r-title').textContent = title; $('r-body').replaceChildren(...lines.map(t => { const p = document.createElement('p'); p.textContent = t; return p; }));
  show('result'); $('result').focus();
}
function landingScore(t) {
  const fpm = t.sink * 196.85, off = Math.abs(t.x), past = Math.abs(t.z - 470);
  return Math.round(Math.max(0, 100 - Math.max(0, fpm - 120) * .11 - off * 2.5 - Math.max(0, past - 90) * .05));
}
function finish() {
  if (ac.crashed) { sound.boom(); result('Kaza yaptın', [ac.crashed, mission === 'inis' ? 'Yere yaklaşırken burnu hafifçe kaldır, alçalmayı yavaşlat.' : 'Alçakken yatışı küçük tut ve hızı 60 knotun üstünde bırak.']); return; }
  const t = ac.touchdown, s = landingScore(t), title = !t.paved ? 'Pist dışına indin' : s >= 85 ? 'Yumuşacık indin' : s >= 60 ? 'Temiz iniş' : 'İndin, ama sert';
  const lines = [`Tekerlek ${Math.round(t.sink * 196.85)} ft/dk alçalmayla, ${Math.round(t.speed * KT)} knotta değdi.`];
  if (t.paved) { lines.push(`Pist ortasından ${Math.abs(t.x).toFixed(1).replace('.', ',')} m uzaktaydın. Puanın ${s}/100.`); if (mission === 'inis' && s > store.get('inis', 0)) { store.set('inis', s); lines.push('Bu senin en iyi puanın.'); } }
  if (mission === 'tur' && gate >= gates.length) lines.push(`Balon turunu ${fmt(tourTime)} sürede tamamladın.`);
  result(title, lines);
}

function action(a, e) {
  if (a === 'restart') { if (mode === 'fly' && !paused && !(e?.target instanceof HTMLButtonElement)) start(mission); return; }
  if (a === 'mute') { $('sound').checked = !$('sound').checked; settings(); return; }
  if (mode !== 'fly') return;
  if (a === 'pause' || a === 'help') pause(!paused);
  if (paused || ended) return;
  if (a === 'camera') { camMode = (camMode + 1) % 3; camPos.copy(rPos); towerPos.set(1e9, 0, 0); say(['Takip kamerası', 'Kokpit', 'Dış kamera'][camMode], 1.5); }
  if (a === 'flaps' || a === 'flapsUp') { const i = ac.input, n = Math.round(i.flaps * 3), m = a === 'flapsUp' ? Math.max(0, n - 1) : document.body.classList.contains('touch') ? (n + 1) % 4 : Math.min(3, n + 1); i.flaps = m / 3; say(m ? `Flap ${m * 10}°` : 'Flap kapalı', 1.5); }
}
const input = new Input(action);

function settings() {
  sound.on = $('sound').checked; input.invert = $('invert').checked;
  store.set('ayar', { assist: $('assist').checked, sound: sound.on, invert: input.invert });
}
const saved = store.get('ayar', {}); for (const k of ['assist', 'sound', 'invert']) { if (k in saved) $(k).checked = saved[k]; $(k).addEventListener('change', settings); } settings();
document.querySelectorAll('[data-mission]').forEach(b => b.addEventListener('click', () => start(b.dataset.mission)));
document.querySelectorAll('[data-action]').forEach(b => b.addEventListener('click', () => action(b.dataset.action)));
$('resume').addEventListener('click', () => pause(false)); $('again').addEventListener('click', () => start(mission));
document.querySelectorAll('.to-menu').forEach(b => b.addEventListener('click', menu));
addEventListener('pointerdown', e => { if (e.pointerType === 'touch') document.body.classList.add('touch'); });
if (matchMedia('(pointer: coarse)').matches) document.body.classList.add('touch');
document.addEventListener('visibilitychange', () => { if (document.hidden) pause(true); });

function resize() {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2) * quality); renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); panel.resize();
}
let quality = 1, slow = 0; addEventListener('resize', resize); resize();

function simulate(dt) {
  input.update(dt, ac.input); acc += dt;
  while (acc >= STEP) {
    acc -= STEP; prevPos.copy(ac.pos); prevQuat.copy(ac.quat); const air = ac.wheels === 0, flown = ac.airTime;
    ac.step(STEP);
    if (air && ac.wheels && flown > .4) sound.chirp();
    if (ac.crashed) break;
  }
  const hit = !ac.crashed && world.collide(ac.pos); if (hit) ac.crash(hit);
  if (mission === 'tur') {
    if (!tourOn && ac.wheels === 0) tourOn = true;
    if (tourOn && gate < gates.length) tourTime += dt;
    if (gate < gates.length && passed(gates[gate], gatePrev, ac.pos)) {
      sound.chime(); rings[gate].visible = false; gate++; rings.forEach((r, i) => { r.visible = i >= gate && i < gate + 3; });
      if (gate === gates.length) { const b = store.get('tur'); const rec = !b || tourTime < b; if (rec) store.set('tur', tourTime); say(`Tur bitti: ${fmt(tourTime)}${rec ? ', yeni rekor' : ''}. Şimdi piste in.`, 9); }
    }
  }
  gatePrev.copy(ac.pos);
  if (ac.crashed || (ac.touchdown && ac.wheels && ac.speed < 1.5)) finish();
}

const HOME = new T.Vector3(0, 2, 600);
const V = new T.Vector3(), W = new T.Vector3(), UP = new T.Vector3(0, 1, 0);
function moveCamera(dt) {
  if (mode === 'menu') {
    const a = 2.5 + (matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : Math.sin(clock * .05) * .22);
    camera.fov = 48; camera.near = 1; camera.updateProjectionMatrix();
    camera.position.set(rPos.x + Math.sin(a) * -12, 1.7, rPos.z + Math.cos(a) * -12); camera.up.copy(UP);
    const wide = innerWidth > 900; V.copy(rPos).sub(camera.position).normalize().cross(UP).multiplyScalar(wide ? -4.2 : 0);
    camera.lookAt(rPos.x + V.x, rPos.y + (wide ? 1.7 : -2), rPos.z + V.z); plane.cockpit(false); return;
  }
  const fov = camMode === 1 ? 72 : camMode === 2 ? T.MathUtils.clamp(2400 / camera.position.distanceTo(rPos), 9, 55) : 60, near = camMode === 1 ? .35 : 1.5; if (camera.fov !== fov || camera.near !== near) { camera.fov = fov; camera.near = near; camera.updateProjectionMatrix(); }
  plane.cockpit(camMode === 1);
  if (camMode === 1) { camera.position.set(-.2, .84, -.6).applyQuaternion(rQuat).add(rPos); camera.quaternion.copy(rQuat); camera.rotateX(-.07); return; }
  if (camMode === 2) {
    if (towerPos.distanceTo(rPos) > 420) { V.copy(ac.vel).setY(0); if (V.length() < 5) V.set(0, 0, -1).applyQuaternion(rQuat); V.normalize(); W.crossVectors(V, UP); towerPos.copy(rPos).addScaledVector(V, Math.min(260, 30 + ac.speed * 5)).addScaledVector(W, 28); towerPos.y = Math.max(rPos.y + 5, height(towerPos.x, towerPos.z) + 3); }
    camera.position.copy(towerPos); camera.up.copy(UP); camera.lookAt(rPos); return;
  }
  V.set(0, 0, -1).applyQuaternion(rQuat); if (ac.speed > 15) V.lerp(W.copy(ac.vel).normalize(), .5);
  camDir.lerp(V, 1 - Math.exp(-dt * 3.2)).normalize();
  camPos.copy(rPos).addScaledVector(camDir, -13.5); camPos.y += 3.4; camPos.y = Math.max(camPos.y, height(camPos.x, camPos.z) + 1.5);
  camera.position.copy(camPos); W.set(0, 1, 0).applyQuaternion(rQuat); camera.up.copy(UP).lerp(W, .22).normalize();
  camera.lookAt(V.copy(rPos).addScaledVector(camDir, 14).add(W.set(0, .6, 0)));
}

function hud(dt) {
  panel.draw(ac, dt);
  $('thr').textContent = `%${Math.round(ac.input.throttle * 100)}`; $('thr-bar').style.transform = `scaleX(${ac.input.throttle})`;
  $('flap').textContent = `${Math.round(ac.input.flaps * 30)}°`; if (document.activeElement !== $('throttle')) $('throttle').value = ac.input.throttle * 100; else if (!document.body.classList.contains('touch')) $('throttle').blur();
  $('warn').hidden = !ac.stalled && Math.max(Math.abs(ac.pos.x), Math.abs(ac.pos.z)) < 11000;
  $('warn').textContent = ac.stalled ? 'Tutunma kaybı: burnu indir, gaz ver' : 'Haritanın kenarındasın, geri dön';
  if (clock > msgUntil) $('msg').hidden = true;
  const touring = mission === 'tur' && gate < gates.length, home = mission !== 'serbest' && !touring && rPos.distanceTo(HOME) > 1100;
  $('goal').hidden = !touring; $('pointer').hidden = !touring && !home;
  if (touring) $('goal').textContent = `Halka ${gate + 1}/${gates.length}   ${fmt(tourTime)}`;
  if (touring || home) {
    const g = touring ? gates[gate] : HOME;
    V.set(g.x, g.y, g.z); const d = V.distanceTo(rPos); W.copy(V).applyMatrix4(camera.matrixWorldInverse); const behind = W.z > 0; V.project(camera);
    let x = V.x, y = V.y; if (behind) { x = -x; y = -y; }
    const out = behind || Math.abs(x) > .88 || y > .8 || y < -.4; if (out) { const k = Math.max(Math.abs(x) / .88, y / .8, -y / .4, 1e-6); x /= k; y /= k; }
    const p = $('pointer'); p.style.transform = `translate(${(x + 1) / 2 * innerWidth}px,${(1 - y) / 2 * innerHeight}px)`; p.classList.toggle('out', out);
    p.firstElementChild.style.transform = `rotate(${Math.atan2(x * innerWidth, y * innerHeight)}rad)`; p.lastElementChild.textContent = (touring ? '' : 'Pist ') + (d > 950 ? `${(d / 1000).toFixed(1).replace('.', ',')} km` : `${Math.round(d / 10) * 10} m`);
  }
}

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const real = (now - last) / 1000, dt = Math.min(.05, Math.max(0, real)); last = now;
  // Drop render resolution if the machine cannot keep up.
  if (!document.hidden && real < .5) { slow = slow * .97 + real * .03; if (slow > .03 && quality > .55 && clock > 3) { quality = Math.max(.55, quality - .15); slow = .016; resize(); } }
  const run = mode === 'fly' && !paused && !ended;
  if (!paused) clock += dt;
  if (run) simulate(dt);
  const k = run ? acc / STEP : 1; rPos.copy(prevPos).lerp(ac.pos, k); rQuat.copy(prevQuat).slerp(ac.quat, k);
  plane.group.position.copy(rPos); plane.group.quaternion.copy(rQuat); if (!paused) plane.update(ac, dt);
  moveCamera(dt); camera.updateMatrixWorld(); world.update(clock, rPos, camera);
  rings.forEach((r, i) => { r.material.opacity = i === gate ? 1 : .35; r.scale.setScalar(i === gate ? 1 + Math.sin(clock * 4) * .02 : 1); });
  if (mode === 'fly') hud(dt);
  sound.update(ac, run); renderer.render(scene, camera);
}
menu(); $('loading').remove(); requestAnimationFrame(frame);
window.__sim = { ac, start, gates, get gate() { return gate; }, get ended() { return ended; }, setCam(n) { camMode = n; } };
